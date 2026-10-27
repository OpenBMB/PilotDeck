import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
const root = process.env.W6_ARTIFACT_ROOT, candidate = process.env.W6_TCP_CANDIDATE;
const listener = net.createServer(); await new Promise(done => listener.listen(0, '127.0.0.1', done));
const port = listener.address().port; await new Promise(done => listener.close(done));
const config = path.join(root, 'pilotdeck.yaml');
fs.writeFileSync(config, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test' }, model: { providers: { test: { protocol: 'openai',
  url: 'http://127.0.0.1:1/v1', apiKey: 'fixture', models: { test: {} } } } }, memory: { enabled: false }, telemetry: { enabled: false },
  cron: { enabled: false }, alwaysOn: { enabled: false }, extension: { builtinPluginsEnabled: { funasr: false } },
  router: { enabled: false, stats: { enabled: false } }, gateway: { port, bindAddress: '127.0.0.1' }, adapters: {} }));
const argv = [path.join(candidate, 'dist/src/cli/pilotdeck.js'), 'server'];
const child = spawn(process.execPath, argv, { cwd: root, env: { ...process.env, PILOTDECK_CONFIG_PATH: config, PILOTDECK_GATEWAY_PORT: String(port), PILOTDECK_GATEWAY_HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let stdout = '', stderr = '', socket, fallback = false, outcome, failure, stoppedAt;
child.stdout.on('data', chunk => stdout += chunk); child.stderr.on('data', chunk => stderr += chunk);
const ended = new Promise((done, reject) => { child.once('error', reject); child.once('exit', (code, signal) => done({ code, signal })); });
async function bounded(promise, ms) { let timer; try { return await Promise.race([promise, new Promise((_, reject) => timer = setTimeout(() => reject(new Error('Original 30000ms CLI shutdown bound exceeded')), ms))]); } finally { clearTimeout(timer); } }
try {
  let healthy = false;
  for (let i = 0; i < 500; i++) {
    assert.equal(child.exitCode, null, stderr);
    try { healthy = (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(300) })).status === 200; } catch {}
    if (healthy) break; await delay(20);
  }
  assert.equal(healthy, true);
  socket = net.createConnection({ host: '127.0.0.1', port });
  socket.on('error', () => {}); await new Promise((done, reject) => { socket.once('connect', done); socket.once('error', reject); });
  socket.resume(); const closed = new Promise(done => socket.once('close', done));
  stoppedAt = performance.now(); child.kill('SIGINT');
  outcome = await bounded(ended, 30000); assert.deepEqual(outcome, { code: 0, signal: null });
  await bounded(closed, 2000);
  assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
  const rebound = net.createServer(); await new Promise((done, reject) => { rebound.once('error', reject); rebound.listen(port, '127.0.0.1', done); });
  await new Promise(done => rebound.close(done));
} catch (error) { failure = error.stack; process.exitCode = 1; }
finally {
  if (child.exitCode === null && child.signalCode === null) { fallback = true; child.kill('SIGKILL'); await ended; }
  socket?.destroy(); child.stdout.destroy(); child.stderr.destroy();
  fs.writeFileSync(path.join(root, 'cli.stdout.log'), stdout); fs.writeFileSync(path.join(root, 'cli.stderr.log'), stderr);
  const receipt = { pid: child.pid, argv, port, health: 200, socketSentHttpBytes: 0, signalSent: 'SIGINT', originalBoundMs: 30000,
    outcome, fallback, failure: failure ?? null, elapsedStopMs: stoppedAt && performance.now() - stoppedAt, naturalExit: !fallback && !failure,
    socketClosed: !failure, portRebound: !failure, installed: false, explicitlySupplementedPrivateCompilation: true };
  fs.writeFileSync(path.join(root, 'cli.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
}
