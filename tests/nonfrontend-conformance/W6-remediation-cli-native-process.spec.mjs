import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

async function until(predicate, message) {
  const deadline = Date.now() + 10000;
  while (!await predicate()) { assert.ok(Date.now() < deadline, message); await delay(10); }
}
const gone = pid => { try { process.kill(pid, 0); return false; } catch (error) { return error.code === 'ESRCH'; } };
for (const scene of ['cancel', 'gateway', 'automation-cancel', 'automation-error', 'adapters-cancel']) {
  test(`native CLI ${scene} drains original child and refuses cancelled server startup`, { timeout: 18000 }, async t => {
    const root = resolve('.w6-cli-native-process'); await mkdir(root, { recursive: true });
    const directory = await mkdtemp(join(root, 'owned-'));
    const release = join(directory, 'release'); const stageRelease = join(directory, 'stage-release');
    const started = join(directory, 'started'); const terminated = join(directory, 'terminated');
    let host; let pid; let closed;
    t.after(async () => {
      await writeFile(stageRelease, 'release'); await writeFile(release, 'release');
      if (host && host.exitCode === null && host.signalCode === null) host.kill('SIGTERM');
      if (closed) await closed;
      if (pid) await until(() => gone(pid), 'owned KM child exits');
      await rm(directory, { recursive: true, force: true });
      await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
    });
    const probe = createServer(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
    const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
    const python = join(directory, 'python.mjs');
    await writeFile(python, `#!${process.execPath}
import { createServer } from 'node:http';
import { access, writeFile } from 'node:fs/promises';
const server = createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (${JSON.stringify(scene)} === 'cancel') { res.statusCode = 503; res.end('{}'); return; }
  res.end(JSON.stringify(req.url === '/api/km/config' ? { api_protocol: 'knowledge-core/v1' } : { status: 'ready' }));
});
let stopping = false;
process.on('SIGTERM', async () => {
  if (stopping) return; stopping = true;
  await writeFile(${JSON.stringify(terminated)}, 'TERM');
  const timer = setInterval(async () => {
    try { await access(${JSON.stringify(release)}); } catch { return; }
    clearInterval(timer); server.close();
  }, 10);
});
server.listen(Number(process.argv[process.argv.indexOf('--port') + 1]), '127.0.0.1', async () => {
  await writeFile(${JSON.stringify(started)}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2) }));
});
`, { mode: 0o755 });
    host = spawn(process.execPath, ['tests/nonfrontend-conformance/W6-remediation-cli-native-entry.mjs', JSON.stringify({ directory, python, port, scene })], {
      cwd: process.cwd(), env: { PATH: process.env.PATH, PILOTDECK_TELEMETRY_ENABLED: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = ''; host.stdout.on('data', bytes => { output += bytes; }); host.stderr.on('data', bytes => { output += bytes; });
    closed = new Promise((resolve, reject) => { host.once('error', reject); host.once('close', (code, signal) => resolve({ code, signal })); });
    await until(async () => { try { pid = JSON.parse(await readFile(started, 'utf8')).pid; return true; } catch { return false; } }, 'native CLI starts KM child');
    assert.deepEqual(JSON.parse(await readFile(started, 'utf8')).args.slice(0, 2), ['-m', 'knowledge_core.cli']);
    if (scene.startsWith('automation-') || scene === 'adapters-cancel') await until(async () => {
      try { return (await readFile(join(directory, 'events'), 'utf8')).includes('held-stage'); } catch { return false; }
    }, 'original CLI reaches held automation startup');
    if (scene !== 'gateway') { host.kill('SIGTERM'); host.kill('SIGINT'); }
    if (scene.startsWith('automation-') || scene === 'adapters-cancel') { await delay(30); await writeFile(stageRelease, 'release'); }
    await until(async () => { try { await access(terminated); return true; } catch { return false; } }, 'KM child receives TERM');
    assert.equal(host.exitCode, null); assert.equal(host.signalCode, null);
    assert.equal(gone(host.pid), false); assert.equal(gone(pid), false);
    await access(join(directory, '.runtime-lock', 'owner.json'));
    await writeFile(release, 'release');
    const outcome = await closed;
    assert.deepEqual(outcome, { code: 1, signal: null }, output);
    assert.equal(gone(pid), true);
    await assert.rejects(access(join(directory, '.runtime-lock')), error => error.code === 'ENOENT');
    const events = (await readFile(join(directory, 'events'), 'utf8')).trim().split('\n');
    assert.equal(events.filter(x => x === 'automation-stop').length, 1);
    assert.equal(events.filter(x => x === 'gateway').length, 1);
    assert.equal(events.filter(x => x === 'telemetry').length, 1);
    assert.ok(!events.includes('server-start'), events.join(','));
    if (scene === 'cancel' || scene.endsWith('-cancel')) assert.ok(events.some(x => x.startsWith('failure:AbortError:')), events.join(','));
    else assert.ok(events.includes('failure:Error:native original CLI startup'), events.join(','));
    if (scene !== 'cancel') assert.ok(events.indexOf('knowledge-stopped') < events.indexOf('telemetry'));
  });
}
