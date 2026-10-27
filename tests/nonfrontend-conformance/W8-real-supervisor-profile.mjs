import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import net from 'node:net';
import identities from '../../ui/server/utils/processIdentity.cjs';
import { stopProcessTree } from '../../ui/server/utils/processTree.js';

const source = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const retained = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-supervisor-20261025-r2';
if (existsSync(root)) throw new Error('Receipt directory already exists');
const candidate = join(root, 'PilotDeck');
cpSync(join(retained, 'PilotDeck'), candidate, { recursive: true, verbatimSymlinks: true,
  filter: entry => !/\.(?:db(?:-wal|-shm)?|sqlite(?:-wal|-shm)?|log)$/.test(entry) && !entry.endsWith('/.vite') });
mkdirSync(join(candidate, 'tests/nonfrontend-conformance'), { recursive: true });
for (const file of ['W8-supervisor-observer.mjs', 'W8-real-supervisor-profile.mjs']) cpSync(join(source, 'tests/nonfrontend-conformance', file), join(candidate, 'tests/nonfrontend-conformance', file));
const compared = [];
function compare(directory) {
  for (const entry of readdirSync(join(candidate, directory), { withFileTypes: true })) {
    const relative = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) compare(relative);
    else {
      assert.ok(readFileSync(join(source, relative)).equals(readFileSync(join(candidate, relative))), `Source mismatch: ${relative}`);
      compared.push(relative);
    }
  }
}
for (const directory of ['ui/server', 'ui/shared', 'src', 'packages', 'scripts']) compare(directory);
writeFileSync(join(root, 'source-comparison.json'), JSON.stringify({ compared, allEqual: true, symlinksExcluded: true }, null, 2));
mkdirSync(join(root, 'home'));
mkdirSync(join(root, 'tmp'));
const freePort = () => new Promise((resolvePort, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolvePort(port)); });
});
const webPort = await freePort(), gatewayPort = await freePort();
let modelRequests = 0;
const modelTrap = http.createServer((_req, res) => { modelRequests++; res.writeHead(503); res.end('No model calls permitted in this fixture'); });
await new Promise(resolveListen => modelTrap.listen(0, '127.0.0.1', resolveListen));
const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' }, model: { providers: { ollama: {
  protocol: 'openai', url: `http://127.0.0.1:${modelTrap.address().port}/v1`, models: { 'w8-no-call': {} },
} } }, memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false },
gateway: { port: gatewayPort, bindAddress: '127.0.0.1' }, adapters: {} };
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'),
  PILOT_HOME: join(root, 'home/.pilotdeck'), PILOTDECK_CONFIG_PATH: join(root, 'home/pilotdeck.yaml'),
  SERVER_PORT: String(webPort), HOST: '127.0.0.1', PILOTDECK_GATEWAY_PORT: String(gatewayPort), PILOTDECK_GATEWAY_HOST: '127.0.0.1',
  PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', TZ: 'UTC' };
writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config, null, 2));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', '../tests/nonfrontend-conformance/W8-supervisor-observer.mjs'];
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, retained, candidate, executable, argv, cwd: join(candidate, 'ui'), env, config,
  dependencyBinding: JSON.parse(readFileSync(join(retained, 'inputs.json'), 'utf8')).bindings }, null, 2));
let stdout = '', stderr = '';
const events = [], observations = [];
const startedAt = new Date().toISOString();
const child = spawn(executable, argv, { cwd: join(candidate, 'ui'), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
child.on('message', event => events.push({ at: new Date().toISOString(), ...event }));
const exited = new Promise(resolveExit => child.once('exit', (code, signal) => resolveExit({ code, signal })));
const web = `http://127.0.0.1:${webPort}`, gateway = `http://127.0.0.1:${gatewayPort}`;
async function until(callback, label) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Supervisor exited during ${label}`);
    try { const result = await callback(); if (result) { observations.push({ at: new Date().toISOString(), label, result }); return result; } } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  throw new Error(`Timed out: ${label}`);
}
async function status() { return (await fetch(web + '/api/user/runtime-status', { signal: AbortSignal.timeout(1000) })).json(); }
let failure, outcome;
const cleanup = [];
try {
  const first = await until(async () => { const value = await status(); return value.configuration?.state === 'ready' && value.gateway?.state === 'ready' && value; }, 'Web configuration and actual Gateway ready');
  assert.equal(first.success, true);
  const gatewayHealth = await fetch(gateway + '/health'); assert.equal(gatewayHealth.status, 200);
  const gatewayChild = events.find(event => event.type === 'child' && event.argv?.at(-1) === 'server');
  assert.ok(gatewayChild?.pid);
  const record = JSON.parse(readFileSync(gatewayChild.scope.file, 'utf8'));
  const rows = identities.listProcesses();
  assert.ok(identities.sameProcess(record.identity, rows.find(row => row.pid === gatewayChild.pid)));
  const workers = rows.filter(row => row.parent === gatewayChild.pid && row.group === gatewayChild.pid && !row.zombie);
  assert.equal(workers.length, 1);
  const worker = workers[0];
  const command = execFileSync('ps', ['-p', String(worker.pid), '-o', 'command='], { encoding: 'utf8' }).trim();
  assert.equal(command, [executable, ...gatewayChild.argv].join(' '));
  assert.ok(identities.sameProcess(worker, identities.getProcessIdentity(worker.pid)));
  observations.push({ at: new Date().toISOString(), label: 'Verified Gateway worker receives SIGTERM', result: { worker, command } });
  process.kill(worker.pid, 'SIGTERM');
  await until(async () => { const value = await status(); return value.gateway?.state === 'error' && value; }, 'Web reports owned Gateway exit');
  const retry = await fetch(web + '/api/user/runtime/gateway/retry', { method: 'POST' }); assert.equal(retry.status, 202);
  await until(async () => { const value = await status(); return value.gateway?.state === 'ready' && events.filter(event => event.type === 'child' && event.argv?.at(-1) === 'server').length === 2 && value; }, 'Actual Gateway retry ready');
  assert.equal(modelRequests, 0);
  child.kill('SIGINT');
  const deadline = setTimeout(() => child.kill('SIGKILL'), 40000);
  try { outcome = await exited; } finally { clearTimeout(deadline); }
  assert.equal(outcome.code, 0);
  for (const address of [web, gateway]) await assert.rejects(fetch(address + '/health', { signal: AbortSignal.timeout(1000) }));
  for (const event of events.filter(event => event.type === 'child')) {
    assert.throws(() => process.kill(event.pid, 0), { code: 'ESRCH' });
  }
} catch (error) { failure = error.stack; console.error(error); process.exitCode = 1; }
finally {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGINT'); const deadline = setTimeout(() => child.kill('SIGKILL'), 40000);
    try { outcome = await exited; } finally { clearTimeout(deadline); }
  }
  for (const event of events.filter(event => event.type === 'child' && event.scope)) {
    if (!existsSync(event.scope.file)) { cleanup.push({ pid: event.pid, alreadyRemoved: true }); continue; }
    try { await stopProcessTree({}, { scope: event.scope }); cleanup.push({ pid: event.pid, stopped: true }); }
    catch (error) { cleanup.push({ pid: event.pid, failure: error.message }); failure ??= error.stack; process.exitCode = 1; }
  }
  child.stdout.destroy(); child.stderr.destroy(); if (child.connected) child.disconnect();
  await new Promise(resolveClose => modelTrap.close(resolveClose));
  writeFileSync(join(root, 'stdout.log'), stdout); writeFileSync(join(root, 'stderr.log'), stderr);
  writeFileSync(join(root, 'results.json'), JSON.stringify({ startedAt, endedAt: new Date().toISOString(), outcome, failure: failure ?? null, modelRequests, events, observations, cleanup }, null, 2));
  console.log(JSON.stringify({ outcome, failure: failure ?? null, modelRequests, events, observations, cleanup }));
}
