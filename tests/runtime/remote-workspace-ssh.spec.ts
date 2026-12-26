import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { RemoteInstructionDiscovery } from '../../src/runtime/workspace/RemoteInstructionDiscovery.js';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { PortForwards } from '../../src/runtime/workspace/PortForwards.js';
import { setTimeout as delay } from 'node:timers/promises';

const host = process.env.PILOTDECK_TEST_SSH_HOST;
test('Linux external file changes stream and loopback HTTP forwarding recovers on the same local port', { skip: !host, timeout: 120_000 }, async () => {
  const ssh = (command: string) => execFileSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', host!, command], { encoding: 'utf8', timeout: 30_000 }).trim();
  const root = ssh('mktemp -d /tmp/pilotdeck-experience-test.XXXXXXXX');
  assert.match(root, /^\/tmp\/pilotdeck-experience-test\.[A-Za-z0-9]+$/);
  const profile = { id: randomUUID(), name: 'Forward fixture', host: host! };
  const connection = new SshConnection(profile, undefined, `${root}/worker`), manager = new PortForwards();
  const workspace = new SshWorkspace(connection, root), owner = randomUUID();
  let workerPid: number | undefined, processId: string | undefined;
  try {
    workerPid = (await connection.connect() as any).pid;
    const watched = await workspace.call('fs.watch', { waitMs: 0 });
    const changed = workspace.call('fs.watch', { cursor: watched.cursor, waitMs: 10000 });
    ssh(`mkdir ${root}/external; printf fixture > ${root}/external/file.txt`);
    assert.notEqual((await changed).cursor, watched.cursor);
    const again = await workspace.call('fs.watch', { waitMs: 0 });
    await delay(300);
    ssh(`mv ${root}/external/file.txt ${root}/external/renamed.txt`);
    assert.notEqual((await workspace.call('fs.watch', { cursor: again.cursor, waitMs: 5000 })).cursor, again.cursor);
    const code = 'import http.server\ns=http.server.HTTPServer(("127.0.0.1",0),http.server.SimpleHTTPRequestHandler)\nprint("PORT:"+str(s.server_port),flush=True)\ns.serve_forever()';
    processId = (await workspace.spawn(owner, `python3 -u -c '${code}'`)).processId;
    let remotePort = 0;
    const until = Date.now() + 10000;
    while (!remotePort) {
      assert.ok(Date.now() < until, 'remote fixture starts');
      const output = await workspace.observe(owner, processId, 0, 0, 1000);
      remotePort = Number(/PORT:(\d+)/.exec(Buffer.from(output.stdout.data, 'base64').toString())?.[1]);
    }
    const forward = await manager.add(profile, remotePort);
    const ready = async () => {
      const deadline = Date.now() + 40000;
      while (manager.list(profile)[0]?.state !== 'connected') { assert.ok(Date.now() < deadline, JSON.stringify(manager.list(profile))); await delay(100); }
    };
    await ready();
    const url = `http://127.0.0.1:${forward.localPort}/external/renamed.txt`;
    assert.equal(await (await fetch(url, { signal: AbortSignal.timeout(5000) })).text(), 'fixture');
    const child = (manager as any).entries.get(forward.id).child;
    child.kill(); await new Promise<void>(resolve => child.once('close', () => resolve()));
    assert.equal(manager.list(profile)[0].state, 'reconnecting');
    await ready();
    assert.equal(manager.list(profile)[0].localPort, forward.localPort);
    assert.equal(await (await fetch(url, { signal: AbortSignal.timeout(5000) })).text(), 'fixture');
    manager.remove(profile.id, forward.id);
    await delay(200);
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(1500) }));
  } finally {
    manager.dispose();
    if (processId) await workspace.close(owner, processId).catch(() => {});
    connection.dispose();
    if (workerPid) ssh(`kill ${workerPid} 2>/dev/null || true`);
    ssh(`rm -rf ${root}`);
  }
});
test('Linux SSH install, files and PTY state survive loss of the local connection', { skip: !host, timeout: 120_000 }, async t => {
  const profile = { id: randomUUID(), name: 'Isolated SSH test', host: host! };
  const ssh = (command: string) => execFileSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', host!, command], { encoding: 'utf8', timeout: 30_000 }).trim();
  const root = ssh('mktemp -d /tmp/pilotdeck-remote-test.XXXXXXXX');
  assert.match(root, /^\/tmp\/pilotdeck-remote-test\.[A-Za-z0-9]+$/);
  const server = `${root}/worker`;
  const connection = new SshConnection(profile, undefined, server);
  let second: SshConnection | undefined, workerPid: number | undefined, terminalId: string | undefined;
  const owner = randomUUID();
  try {
    connection.preconnect();
    const hello = await connection.connectProject(); workerPid = (hello as any).pid;
    const fileStream = (connection as any).bulk.child;
    assert.ok(fileStream, 'project selection opens the file stream before any file operation');
    assert.equal(hello.platform, 'linux');
    const workspace = new SshWorkspace(connection, root);
    const filesystem = new SshWorkspace(connection, '/');
    for (const path of ['/', '/.']) assert.equal((await filesystem.call('fs.realpath', { path })).path, '/');
    assert.equal((await workspace.call('fs.realpath', { path: '.' })).path, root);
    const manifest = JSON.parse(await readFile(resolve(process.env.PILOTDECK_WORKER_DIR || 'resources/remote-worker', 'manifest.json'), 'utf8'));
    const generation = manifest[`linux-${hello.arch === 'x86_64' ? 'x64' : 'arm64'}`].sha256;
    assert.equal((await workspace.stat(`worker/bin/${generation}/pilotdeck-worker`)).type, 'file');
    assert.equal((await workspace.stat(`worker/run/${generation.slice(0, 20)}/worker.sock`)).type, 'other');
    assert.equal((await workspace.stat(`worker/run/${generation.slice(0, 20)}/worker.lock`)).type, 'file');
    assert.equal((await workspace.stat(`worker/logs/${generation.slice(0, 20)}/worker.log`)).mode & 0o777, 0o600);
    assert.equal(ssh(`readlink /proc/${workerPid}/exe`), `${server}/bin/${generation}/pilotdeck-worker`);
    const version = await workspace.write('hello.txt', Buffer.from('hello'), null);
    assert.equal((await workspace.read('hello.txt')).bytes.toString(), 'hello');
    assert.equal((connection as any).bulk.child, fileStream, 'the first file operations reuse the warm stream');
    await assert.rejects(workspace.write('hello.txt', Buffer.from('overwrite'), null), /CONFLICT/);
    await workspace.write('hello.txt', Buffer.from('updated'), version.version);
    terminalId = (await workspace.spawn(owner, 'bash --noprofile --norc -i', true)).processId;
    await workspace.call('process.resize', { owner, processId: terminalId, rows: 41, cols: 99 });
    await workspace.call('process.input', { owner, processId: terminalId, data: Buffer.from("stty -echo\nexport PD_TEST=retained\ncd /tmp\nprintf '\\nFIRST:%s:%s:%s\\n' \"$$\" \"$PD_TEST\" \"$PWD\"\n").toString('base64') });
    let output = '', offset = 0;
    while (!/FIRST:\d+:retained:\/tmp/.test(output)) { const result = await workspace.observe(owner, terminalId, offset, 0, 1000); offset = result.stdout.nextOffset; output += Buffer.from(result.stdout.data, 'base64').toString(); }
    const pid = /FIRST:(\d+):retained/.exec(output)![1];
    const task = await workspace.spawn(owner, 'exit 17', false, undefined, undefined, 'test-project');
    const taskExit = await workspace.observe(owner, task.processId, 0, 0, 3000);
    assert.equal(taskExit.exitCode, 17);
    const modelRoot = root + '/synthetic-model';
    ssh(`mkdir ${modelRoot}; cd ${modelRoot}; for n in $(seq 1 48); do truncate -s 1G part-$n; done; truncate -s 8M download.log; printf test > settings.txt`);
    const snapshot = await new SshWorkspace(connection, modelRoot).call('fs.checkpoint');
    assert.equal(snapshot.entries.length, 50);
    assert.deepEqual(snapshot.entries.filter((e: any) => e.data).map((e: any) => e.path), ['settings.txt']);
    assert.ok(Buffer.byteLength(JSON.stringify(snapshot)) < 16000);
    // Exercise the picker and watch limits independently of model file size.
    const flat = new SshWorkspace(connection, root + '/flat');
    ssh(`mkdir ${root}/flat && cd ${root}/flat && python3 -c 'import os; open("seed","w").close(); [os.link("seed",str(i)) for i in range(10000)]'`);
    const names = new Set<string>();
    let pageOffset = 0;
    for (let i = 0; i < 21; i++) {
      const result = await flat.call('fs.list', { limit: 500, offset: pageOffset });
      for (const entry of result.entries) names.add(entry.name);
      if (i < 20) assert.equal(result.nextOffset, pageOffset + 500);
      else assert.equal(result.nextOffset, undefined);
      pageOffset = result.nextOffset;
    }
    assert.equal(names.size, 10001);
    const deep = 'd/'.repeat(66);
    ssh(`mkdir -p ${root}/oversized/${deep} ${root}/filtered/.cache/${deep}`);
    const oversized = new SshWorkspace(connection, root + '/oversized');
    assert.equal((await oversized.call('fs.watch', { waitMs: 0 })).manual, true);
    assert.deepEqual(await oversized.call('fs.checkpoint'), { limited: true });
    assert.equal((await oversized.run(owner, 'pwd')).exitCode, 0);
    assert.equal((await connection.connect()).epoch, hello.epoch);
    assert.ok((await new SshWorkspace(connection, root + '/filtered').call('fs.watch', { waitMs: 0 })).cursor);
    const home = await mkdtemp(join(tmpdir(), 'pilotdeck-ssh-rules-'));
    const instructions = new RemoteInstructionDiscovery(join(home, 'project'), home, new SshWorkspace(connection, modelRoot));
    t.after(() => rm(home, { recursive: true, force: true }));
    const remoteRules = async () => (await instructions.discover()).filter(l => l.path.startsWith(modelRoot + '/')).map(l => l.content);
    assert.deepEqual(await remoteRules(), []);
    ssh(`printf first > ${modelRoot}/PILOTDECK.md`);
    assert.deepEqual(await remoteRules(), ['first']);
    assert.deepEqual(await remoteRules(), ['first']);
    ssh(`printf other > ${modelRoot}/PILOTDECK.md`);
    // A blocked bulk response must not delay a process observation.
    const bulk = (connection as any).bulk.child;
    bulk.stdout.pause();
    const abort = new AbortController();
    const transfer = workspace.read('synthetic-model/download.log', abort.signal);
    try {
      await delay(100);
      assert.deepEqual(await remoteRules(), ['other'], 'rule refresh bypasses a blocked bulk transfer');
      const jobs = await workspace.call('process.list', { owner }, { timeoutMs: 3000 });
      assert.ok(jobs.processes.some((job: any) => job.id === task.processId && job.exitCode === 17));
    } finally {
      abort.abort();
      await assert.rejects(transfer, { name: 'AbortError' });
      bulk.stdout.resume();
    }
    assert.equal((await workspace.read('hello.txt')).bytes.toString(), 'updated');
    const control = (connection as any).child;
    control.stdout.pause();
    try {
      const warnings: string[] = [];
      const start = Date.now();
      const fallback = await instructions.discover(undefined, w => warnings.push(w.code));
      const elapsed = Date.now() - start;
      assert.deepEqual(warnings, ['remote_instructions_timeout']);
      assert.ok(elapsed < 5000, 'instruction timeout is independent of the ordinary RPC timeout');
      assert.ok(fallback.some(l => l.content.includes(modelRoot)));
      assert.ok(!fallback.some(l => l.content === 'other'));
      console.log(JSON.stringify({ instructionTimeoutMs: elapsed }));
    } finally { control.stdout.resume(); }
    assert.deepEqual(await remoteRules(), ['other'], 'late replies cannot replace the next check');
    ssh(`rm ${modelRoot}/PILOTDECK.md`);
    assert.deepEqual(await remoteRules(), []);
    connection.dispose();
    second = new SshConnection(profile, undefined, server);
    assert.equal((await second.connect()).epoch, hello.epoch, 'the server process survives a completely new desktop connection');
    const reattached = new SshWorkspace(second, root);
    const retained = await reattached.call('process.tasks', { project: 'test-project' });
    assert.equal(retained.tasks[0].id, task.processId);
    assert.equal(retained.tasks[0].exitCode, 17);
    await reattached.call('process.input', { owner, processId: terminalId, data: Buffer.from("printf '\\nSECOND:%s:%s:%s\\n' \"$$\" \"$PD_TEST\" \"$PWD\"\n").toString('base64') });
    output = '';
    while (!output.includes(`SECOND:${pid}:retained:/tmp`)) { const result = await reattached.observe(owner, terminalId, offset, 0, 1000); offset = result.stdout.nextOffset; output += Buffer.from(result.stdout.data, 'base64').toString(); }
    await assert.rejects(reattached.call('process.read', { owner: 'another-session', processId: terminalId }), /belong/);
    const finite = await reattached.run(owner, 'printf stdout; printf stderr >&2; exit 7');
    assert.equal(finite.exitCode, 7); assert.equal(finite.stdout, 'stdout'); assert.equal(finite.stderr, 'stderr');
    // GNU timeout creates another process group. Cancelling only the launcher
    // leaves that group holding stdout/stderr open until its own deadline.
    const groupedCommand = `timeout 12 sh -c 'printf "CHILD:%s\\n" "$$"; exec sleep 30'; printf unexpected`;
    const ready = async (processId: string) => {
      const deadline = Date.now() + 5000;
      for (;;) {
        assert.ok(Date.now() < deadline, 'child process starts');
        const observation = await reattached.observe(owner, processId, 0, 0, 100);
        const child = /CHILD:(\d+)/.exec(Buffer.from(observation.stdout.data, 'base64').toString())?.[1];
        if (child) return child;
      }
    };
    const exited = async (processId: string) => {
      const deadline = Date.now() + 3000;
      for (;;) {
        assert.ok(Date.now() < deadline, 'all command output pipes close promptly after cancellation');
        if ((await reattached.observe(owner, processId, 0, 0, 100)).status === 'exited') return;
      }
    };
    const unrelated = (await reattached.spawn(`${owner}:other-session`, 'sleep 30')).processId;
    const owned: string[] = [];
    const stopTimes: Record<string, number> = {};
    try {
      const closed = (await reattached.spawn(owner, groupedCommand)).processId; owned.push(closed);
      const child = await ready(closed), closeAt = Date.now();
      await reattached.close(owner, closed); await exited(closed);
      stopTimes.closeMs = Date.now() - closeAt;
      assert.ok(!/^[^Z\s]/m.test(ssh(`ps -o stat= -p ${child} || true`)), 'nested child was killed, not just detached');
      const timed = (await reattached.spawn(owner, groupedCommand, false, 600)).processId; owned.push(timed);
      await ready(timed); const timeoutAt = Date.now(); await exited(timed);
      stopTimes.timeoutMs = Date.now() - timeoutAt;
      const controller = new AbortController();
      const run = reattached.run(owner, groupedCommand, { signal: controller.signal, timeoutMs: 15000 });
      let cancelled: string | undefined;
      for (let n = 0; n < 50 && !cancelled; n++) {
        cancelled = (await reattached.call('process.list', { owner })).processes.find((p: any) => p.status === 'running' && ![terminalId, ...owned].includes(p.id))?.id;
        if (!cancelled) await new Promise(r => setTimeout(r, 20));
      }
      assert.ok(cancelled); owned.push(cancelled); await ready(cancelled);
      const abortAt = Date.now(); controller.abort();
      await exited(cancelled); await run;
      stopTimes.abortMs = Date.now() - abortAt;
      const foreground = (await reattached.spawn(owner, 'bash --noprofile --norc -i', true)).processId; owned.push(foreground);
      await reattached.call('process.input', { owner, processId: foreground, data: Buffer.from(`sh -c 'trap "" HUP TERM; printf "\\nCHILD:%s\\n" "$$"; exec sleep 30'\n`).toString('base64') });
      const foregroundPid = await ready(foreground), foregroundAt = Date.now();
      await reattached.close(owner, foreground); await exited(foreground);
      stopTimes.foregroundMs = Date.now() - foregroundAt;
      assert.ok(!/^[^Z\s]/m.test(ssh(`ps -o stat= -p ${foregroundPid} || true`)), 'foreground job cannot survive terminal close by ignoring SIGHUP');
      assert.equal((await reattached.observe(`${owner}:other-session`, unrelated, 0, 0, 0)).status, 'running', 'cancellation cannot stop another session');
    } finally {
      await Promise.all(owned.map(id => reattached.close(owner, id).catch(() => {})));
      await reattached.close(`${owner}:other-session`, unrelated);
    }
    console.log(JSON.stringify({ stopTimes }));
    second.disconnect();
    const reads = await Promise.all([reattached.read('hello.txt'), reattached.read('hello.txt'), reattached.stat('hello.txt')]);
    assert.equal(reads[0].bytes.toString(), 'updated', 'concurrent requests await the reconnect handshake');
    console.log(JSON.stringify({ workerPid, workerRssKiB: workerPid ? Number(ssh(`ps -o rss= -p ${workerPid}`)) : null, retainedShellPid: pid, sameEpoch: true }));
  } finally {
    if (terminalId) await (second ?? connection).call('process.close', { root, owner, processId: terminalId }).catch(() => {});
    second?.dispose(); connection.dispose();
    if (workerPid && Number.isSafeInteger(workerPid)) ssh(`kill ${workerPid}; rm -rf '${root}'`);
    else ssh(`rm -rf '${root}'`);
  }
});
