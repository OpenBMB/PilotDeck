import { RemoteInstructionDiscovery } from '../../src/runtime/workspace/RemoteInstructionDiscovery.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import childProcess from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { PassThrough } from 'node:stream';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConnectionInUseError, connectionProjects, connectionTransportKey, deleteConnection, readConnection, registerRemoteProject, saveConnection, unregisterRemoteProject, validateConnection, withConnectionMutation } from '../../src/runtime/workspace/registry.js';
import { changedRemoteProjects, connectionFor, disposeConnections, reconnectProject, remoteWorkspaceFor, SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';

test('connection identity survives rename, edits apply to future owners, and references prevent deletion', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-connections-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const original = await saveConnection(home, { name: 'Development', host: 'dev.example.test' });
  const { projectKey } = await registerRemoteProject(home, original.id, '/srv/app', 'SSH application');
  const running = remoteWorkspaceFor(projectKey, home)!;
  const release = running.connection.retain();
  const disconnect = t.mock.method(running.connection, 'disconnect');
  await saveConnection(home, { ...original, name: 'Renamed' });
  assert.equal(connectionFor(home, original.id), running.connection, 'rename does not reconnect');
  assert.deepEqual(changedRemoteProjects(home), []);
  await assert.rejects(deleteConnection(home, original.id), error => {
    assert.ok(error instanceof ConnectionInUseError);
    assert.deepEqual(error.projects, [{ name: 'SSH application', rootPath: '/srv/app' }]);
    return true;
  });
  await saveConnection(home, { ...original, port: 2222, identityFile: resolve('synthetic-key') });
  assert.deepEqual(changedRemoteProjects(home, () => false), [], 'background writers defer session refresh');
  assert.deepEqual(changedRemoteProjects(home), [projectKey]);
  assert.deepEqual(changedRemoteProjects(home), []);
  assert.notEqual(connectionFor(home, original.id), running.connection);
  assert.equal(running.connection.profile.port, undefined, 'active owners keep their original transport');
  assert.equal(disconnect.mock.callCount(), 0);
  release();
  assert.equal(disconnect.mock.callCount(), 1, 'obsolete stream closes after its final owner releases');
  assert.throws(() => running.connection.retain(), /disposed/);
  await unregisterRemoteProject(projectKey, home);
  assert.deepEqual(await connectionProjects(home, original.id), []);
  await deleteConnection(home, original.id);
  assert.throws(() => readConnection(home, original.id));
  assert.throws(() => remoteWorkspaceFor(projectKey, home), /refusing local fallback/);
});

test('reconnect validates a replacement before handing off future sessions and keeps existing owners alive', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-reconnect-'));
  const profile = await saveConnection(home, { name: 'Fixture', host: 'fixture.example.test' });
  t.after(async () => { disposeConnections(home, profile.id); await rm(home, { recursive: true, force: true }); });
  const { projectKey } = await registerRemoteProject(home, profile.id, '/srv/one');
  const sibling = await registerRemoteProject(home, profile.id, '/srv/two');
  const first = remoteWorkspaceFor(projectKey, home)!.connection;
  assert.equal(remoteWorkspaceFor(sibling.projectKey, home)!.connection, first);
  const release = first.retain();
  const closed = t.mock.method(first, 'disconnect');
  let valid = false;
  let candidate: SshConnection | undefined;
  t.mock.method(SshWorkspace.prototype, 'stat', async function(this: SshWorkspace, path: string, signal?: AbortSignal) {
    assert.equal(path, '.');
    assert.equal(this.location.rootPath, '/srv/one');
    assert.ok(signal);
    candidate = this.connection;
    assert.notEqual(candidate, first);
    assert.equal(connectionFor(home, profile.id), first);
    if (!valid) throw new Error('SSH unreachable');
    return { type: 'directory' };
  });
  await assert.rejects(reconnectProject(home, profile.id, '/srv/one'), /SSH unreachable/);
  assert.throws(() => candidate!.retain(), /disposed/);
  assert.equal(connectionFor(home, profile.id), first);
  assert.deepEqual(readConnection(home, profile.id), profile);
  assert.deepEqual(changedRemoteProjects(home), []);
  valid = true;
  await reconnectProject(home, profile.id, '/srv/one');
  assert.equal(connectionFor(home, profile.id), candidate);
  const saved = readConnection(home, profile.id);
  assert.ok(saved.sessionRevision);
  assert.equal(connectionTransportKey(saved), connectionTransportKey(profile), 'port forwards keep their identity');
  assert.deepEqual(changedRemoteProjects(home, key => key !== sibling.projectKey), [projectKey]);
  assert.deepEqual(changedRemoteProjects(home), [sibling.projectKey]);
  assert.deepEqual(changedRemoteProjects(home), []);
  assert.equal(closed.mock.callCount(), 0);
  release();
  assert.equal(closed.mock.callCount(), 1);
});

test('deletion and project registration serialize on the connection identity', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-connection-race-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const profile = await saveConnection(home, { name: 'Fixture', host: 'example.test' });
  let release!: () => void;
  const held = withConnectionMutation(home, profile.id, () => new Promise<void>(resolve => { release = resolve; }));
  await Promise.resolve(); await Promise.resolve();
  const deletion = deleteConnection(home, profile.id);
  const registration = registerRemoteProject(home, profile.id, '/srv/app');
  const rejected = assert.rejects(registration, /ENOENT/);
  release(); await held; await deletion; await rejected;
  assert.deepEqual(await connectionProjects(home, profile.id), []);
});

test('identity paths use the executing platform and reject relative paths and control characters', () => {
  const profile = { id: 'fixture', name: 'Fixture', host: 'example.test' };
  assert.equal(validateConnection({ ...profile, identityFile: resolve('key without extension') }).identityFile, resolve('key without extension'));
  for (const identityFile of ['relative/key', '~/key', resolve('key') + '\n', resolve('key') + '\0']) assert.throws(() => validateConnection({ ...profile, identityFile }), /absolute local path/);
  if (process.platform === 'win32') assert.equal(validateConnection({ ...profile, identityFile: 'C:\\Users\\test\\.ssh\\id_ed25519' }).identityFile, 'C:\\Users\\test\\.ssh\\id_ed25519');
});

test('late data and write errors from a disconnected SSH transport cannot interrupt its replacement', async t => {
  const hello = { protocol: 1, platform: 'linux', epoch: 'fixture' };
  function transport() {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true,
      stdin: Object.assign(new EventEmitter(), {
        write(line: string, done: (err?: Error) => void) {
          const { id, method } = JSON.parse(line);
          if (method === 'hello') {
            queueMicrotask(() => { child.stdout.write(JSON.stringify({ id, result: hello }) + '\n'); done(); });
          } else {
            child.emit('request', id, done);
          }
        },
      }),
    });
    return child;
  }
  const old = transport(), files = transport(), next = transport();
  const transports = [old, files, next];
  const spawn = t.mock.method(childProcess, 'spawn', () => transports.shift()!);
  syncBuiltinESMExports();
  t.after(() => { spawn.mock.restore(); syncBuiltinESMExports(); });
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  Object.assign(connection, { install: async () => 'synthetic worker' });
  t.after(() => connection.dispose());

  connection.preconnect();
  connection.preconnect();
  const oldRequest = once(old, 'request');
  const interrupted = assert.rejects(connection.call('process.list', {}), /SSH disconnected/);
  const [, lateWriteError] = await oldRequest;
  assert.equal(spawn.mock.callCount(), 2, "selection and the first operation share one control and one file stream");
  connection.disconnect();
  await interrupted;

  connection.preconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(spawn.mock.callCount(), 2, "only a foreground operation may reconnect an established worker");
  const nextRequest = once(next, 'request');
  const resumed = connection.call('process.list', {});
  const [id, acknowledge] = await nextRequest;
  old.stderr.write('old transport diagnostic');
  lateWriteError(new Error('old pipe closed'));
  old.stdout.write('old partial line');
  next.stdout.write(JSON.stringify({ id, result: { processes: [] } }) + '\n');
  acknowledge();
  assert.deepEqual(await resumed, { processes: [] });
  assert.equal(connection.getStatus().state, 'connected');
  next.emit('close');
  assert.equal(connection.getStatus().error, 'SSH disconnected');
});

function mockStreams(t: import('node:test').TestContext, epochs: string[] = [], holdFiles = false) {
  const streams: Array<ReturnType<typeof stream>> = [];
  function stream(index: number) {
    const requests: { id: string; method: string }[] = [];
    let finishHello: () => void;
    const child = Object.assign(new EventEmitter(), {
      finishHello: () => finishHello(),
      requests, stdout: new PassThrough(), stderr: new PassThrough(), kill: t.mock.fn(() => true),
      stdin: Object.assign(new EventEmitter(), {
        write(line: string, done: () => void) {
          const { id, method } = JSON.parse(line);
          if (method === 'hello') {
            finishHello = () => child.stdout.write(JSON.stringify({
              id, result: { protocol: 1, platform: 'linux', epoch: epochs[index] ?? 'same' },
            }) + '\n');
            if (!holdFiles || index !== 1) queueMicrotask(finishHello);
          } else { requests.push({ id, method }); child.emit('request', id, method); }
          done();
        },
      }),
    });
    return child;
  }
  const spawn = t.mock.method(childProcess, 'spawn', () => {
    const child = stream(streams.length);
    streams.push(child);
    return child;
  });
  syncBuiltinESMExports();
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  Object.assign(connection, { install: async () => 'synthetic worker' });
  t.after(() => { connection.dispose(); spawn.mock.restore(); syncBuiltinESMExports(); });
  return { connection, streams };
}

test('selection warms one file stream without delaying commands and file callers share its handshake', async t => {
  const { connection, streams } = mockStreams(t, [], true);
  connection.preconnect();
  connection.preconnect();
  await connection.connectProject();
  assert.equal(streams.length, 2);
  const [control, files] = streams;
  const sent = once(control, 'request');
  const command = connection.call('process.list', {});
  const [id] = await sent;
  control.stdout.write(JSON.stringify({ id, result: 'running' }) + '\n');
  assert.equal(await command, 'running');
  const snapshot = connection.call('fs.checkpoint', {});
  const read = connection.call('fs.read', {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(files.requests.length, 0);
  files.finishHello();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(streams.length, 2);
  assert.deepEqual(files.requests.map(r => r.method).sort(), ['fs.checkpoint', 'fs.read']);
  for (const r of files.requests) files.stdout.write(JSON.stringify({ id: r.id, result: r.method }) + '\n');
  assert.deepEqual(await Promise.all([snapshot, read]), ['fs.checkpoint', 'fs.read']);
});

test('only managed starts detach on Stop and retain the original operation identity', { timeout: 3000 }, async t => {
  const { connection, streams } = mockStreams(t);
  await connection.connect();
  const workspace = new SshWorkspace(connection, '/test');
  const signal = new AbortController();
  const sent = once(streams[0], 'request');
  const pending = workspace.run('owner', 'sleep 60', { signal: signal.signal, onCancel: () => assert.fail('no ID yet') });
  const [operationId] = await sent;
  signal.abort();
  await assert.rejects(pending, { operationId, uncertainMethod: 'process.spawn' });
  streams[0].stdout.write(JSON.stringify({ id: operationId, result: { processId: 'late' } }) + '\n');
  assert.equal(streams[0].kill.mock.callCount(), 0);
  assert.deepEqual(streams[0].requests.map(r => r.method), ['process.spawn']);
});

test('a failed background file handshake leaves control usable and retries on the first file request', async t => {
  const { connection, streams } = mockStreams(t, [], true);
  await connection.connect();
  assert.equal(streams.length, 1, 'a host probe only needs control');
  connection.preconnect();
  await new Promise(resolve => setImmediate(resolve));
  streams[1].emit('close');
  await new Promise(resolve => setImmediate(resolve));
  const sent = once(streams[0], 'request');
  const command = connection.call('process.list', {});
  const [id] = await sent;
  streams[0].stdout.write(JSON.stringify({ id, result: 'ok' }) + '\n');
  assert.equal(await command, 'ok');
  assert.equal(streams.length, 2, 'no reconnect loop');
  const read = connection.call('fs.read', {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(streams.length, 3);
  const retry = streams[2];
  retry.stdout.write(JSON.stringify({ id: retry.requests[0].id, result: 'retried' }) + '\n');
  assert.equal(await read, 'retried');
});

test('disconnect retires a pending project file handshake and ignores late replies', async t => {
  const { connection, streams } = mockStreams(t, [], true);
  await connection.connectProject();
  connection.disconnect();
  assert.equal(streams[1].kill.mock.callCount(), 1);
  streams[1].finishHello();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connection.getStatus().state, 'disconnected');
  assert.equal(streams.length, 2);
});

test('a preconnected peer from a different Worker cannot receive a write', async t => {
  const { connection, streams } = mockStreams(t, ['original', 'replacement']);
  await connection.connectProject();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(streams.length, 2);
  await assert.rejects(connection.call('fs.write', {}), /WORKER_RESTARTED/);
  assert.equal(streams.flatMap(s => s.requests).length, 0);
});

test('a stalled file transfer neither blocks process cancellation nor poisons its next transfer', async t => {
  const { connection, streams } = mockStreams(t);
  const stalled = assert.rejects(connection.call('fs.read', {}, { timeoutMs: 150 }), /timed out/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(streams.length, 2);
  const [control, bulk] = streams;
  assert.equal(bulk.requests[0].method, 'fs.read');
  const received = once(control, 'request');
  const close = connection.call('process.close', {});
  const [id] = await received;
  control.stdout.write(JSON.stringify({ id, result: { closed: true } }) + '\n');
  assert.deepEqual(await close, { closed: true });
  await stalled;
  assert.equal(bulk.kill.mock.callCount(), 1);
  assert.equal(control.kill.mock.callCount(), 0);
  const next = connection.call('fs.read', {});
  await new Promise(resolve => setImmediate(resolve));
  const replacement = streams[2];
  const line = Buffer.from(JSON.stringify({ id: replacement.requests[0].id, result: '资料'.repeat(1024) }) + '\n');
  for (let i = 0; i < line.length; i += 7) replacement.stdout.write(line.subarray(i, i + 7));
  assert.equal(await next, '资料'.repeat(1024));
});

test('timeout retires the command stream without replaying a mutation', async t => {
  const { connection, streams } = mockStreams(t);
  await assert.rejects(connection.call('process.spawn', {}, { timeoutMs: 20 }), /timed out/);
  assert.equal(connection.getStatus().state, 'disconnected');
  await connection.connect();
  assert.deepEqual(streams.map(child => child.requests.map(r => r.method)), [['process.spawn'], []]);
});

test('an epoch mismatch blocks the first file mutation on the new stream', async t => {
  const { connection, streams } = mockStreams(t, ['original', 'restarted']);
  await assert.rejects(connection.call('fs.write', {}), /WORKER_RESTARTED/);
  assert.equal(streams.flatMap(s => s.requests).length, 0);
  assert.equal(connection.getStatus().state, 'disconnected');
});

test('a cancelled observation stops waiting before the RPC deadline and never dispatches after abort', async t => {
  const { connection, streams } = mockStreams(t);
  const controller = new AbortController();
  const pending = connection.call('fs.checkpoint', {}, { signal: controller.signal });
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(connection.call('process.spawn', {}, { signal: controller.signal }), { name: 'AbortError' });
  assert.deepEqual(streams.flatMap(s => s.requests.map(r => r.method)), ['fs.checkpoint']);
  assert.equal(connection.getStatus().state, 'connected');
});

test('instruction snapshots validate empty and populated caches, and never apply stale rules on failure', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-instructions-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const { connection } = mockStreams(t);
  const workspace = new SshWorkspace(connection, '/srv/app');
  const discovery = new RemoteInstructionDiscovery(join(home, 'local'), home, workspace);
  const versions: unknown[] = [];
  const responses = [
    { version: 'empty', entries: [] },
    { version: 'empty' },
    { version: 'edited', entries: [{ path: 'PILOTDECK.md', content: 'checked' }] },
    { version: 'edited' },
    undefined,
    { version: 'empty', entries: [] },
  ];
  t.mock.method(workspace, 'call', async (method: string, params: { known?: string }) => {
    assert.equal(method, 'fs.instructions');
    versions.push(params.known);
    const result = responses.shift();
    if (!result) throw new Error('synthetic disconnect');
    return result;
  });
  await writeFile(join(home, 'PILOTDECK.md'), 'desktop');
  const warnings: string[] = [];
  for (const expected of [false, false, true, true, false, false]) {
    const layers = await discovery.discover(undefined, warning => warnings.push(warning.code));
    assert.ok(layers.some(layer => layer.content === 'desktop'));
    assert.ok(layers.some(layer => layer.content.includes('/srv/app')));
    assert.equal(layers.some(layer => layer.content === 'checked'), expected);
  }
  assert.deepEqual(versions, [undefined, 'empty', 'empty', 'edited', 'edited', 'edited']);
  assert.deepEqual(warnings, ['instruction_discovery_failed']);
});

test('cancelling instruction discovery releases the observation without dropping the SSH connection', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-instructions-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const { connection, streams } = mockStreams(t);
  await connection.connect();
  const discovery = new RemoteInstructionDiscovery(join(home, 'local'), home, new SshWorkspace(connection, '/srv/app'));
  const controller = new AbortController();
  const sent = once(streams[0], 'request');
  const result = discovery.discover(controller.signal);
  assert.equal((await sent)[1], 'fs.instructions');
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(connection.getStatus().state, 'connected');
  assert.equal(streams.length, 1);
});

for (const method of ['process.read', 'fs.write']) {
  test(`a watch deadline cannot interrupt a concurrent ${method}`, async t => {
    const { connection, streams } = mockStreams(t);
    await connection.connectProject();
    const [control, files] = streams;
    const watch = assert.rejects(connection.call('fs.watch', {}, { timeoutMs: 50 }), /timed out/);
    const result = Promise.allSettled([connection.call(method, {})]);
    await watch;
    for (const stream of [control, files]) {
      for (const request of stream.requests) {
        stream.stdout.write(JSON.stringify({ id: request.id, result: request.method }) + '\n');
      }
    }
    assert.deepEqual(await result, [{ status: 'fulfilled', value: method }]);
    assert.equal(connection.getStatus().state, 'connected');
  });
}
