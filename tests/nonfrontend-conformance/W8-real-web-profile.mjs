import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statfsSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3';
if (existsSync(root)) throw new Error('Receipt directory already exists');
const disk = statfsSync(source);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3) throw new Error('Less than10GiB free');
const candidate = join(root, 'PilotDeck');
mkdirSync(candidate, { recursive: true });
for (const dir of ['ui/server', 'ui/shared', 'src', 'packages', 'scripts']) cpSync(join(source, dir), join(candidate, dir), { recursive: true,
  filter: entry => !['node_modules', '.git', 'logs'].includes(entry.split('/').at(-1)) && !/\.(?:db(?:-wal|-shm)?|sqlite(?:-wal|-shm)?|log)$/.test(entry) });
cpSync(join(source, 'package.json'), join(candidate, 'package.json'));
cpSync(join(source, 'ui/package.json'), join(candidate, 'ui/package.json'));
cpSync(join(source, 'tsconfig.json'), join(candidate, 'tsconfig.json'));
cpSync(fileURLToPath(import.meta.url), join(root, 'runner.mjs'));
assert.equal(existsSync(join(candidate, 'ui/server/database/auth.db')), false);
const bindings = {};
for (const relative of ['node_modules', 'ui/node_modules']) {
  const target = join(candidate, relative);
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(join(source, relative))) {
    if (entry === 'better-sqlite3') continue;
    const original = join(source, relative, entry);
    if (!existsSync(original)) continue;
    symlinkSync(realpathSync(original), join(target, entry));
  }
  const sqlite = '/Applications/PilotDeck.app/Contents/Resources/runtime/node_modules/better-sqlite3';
  symlinkSync(sqlite, join(target, 'better-sqlite3'));
  bindings[relative] = { original: join(source, relative), sqlite, version: JSON.parse(readFileSync(join(sqlite, 'package.json'), 'utf8')).version };
}
mkdirSync(join(root, 'home'));
mkdirSync(join(root, 'tmp'));
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['--import', 'tsx', 'server/index.js'];
const port = await new Promise((resolvePort, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const value = server.address().port; server.close(() => resolvePort(value)); });
});
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'),
  PILOT_HOME: join(root, 'home', '.pilotdeck'), PILOTDECK_CONFIG_PATH: join(root, 'home', 'pilotdeck.yaml'),
  DATABASE_PATH: join(root, 'home', 'auth.db'), HOST: '127.0.0.1', SERVER_PORT: String(port),
  PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, candidate, bindings, executable, argv, cwd: join(candidate, 'ui'), env,
  limits: 'Current copied Web backend, external existing dependency links, alternate existing SQLite12.11.1; no Gateway or provider startup requested' }, null, 2));
const results = [];
let active;
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise(resolveExit => child.once('exit', (code, signal) => resolveExit({ code, signal })));
  child.kill('SIGTERM');
  const watchdog = setTimeout(() => child.kill('SIGKILL'), 10000);
  try { const outcome = await exited; assert.equal(outcome.code, 0, 'graceful Web exit'); }
  finally { clearTimeout(watchdog); }
}
const base = `http://127.0.0.1:${port}`;
try {
  let saved, previousInstance;
  for (const phase of ['write', 'read']) {
    let stdout = '', stderr = '';
    const startedAt = new Date().toISOString();
    const child = spawn(executable, argv, { cwd: join(candidate, 'ui'), env, stdio: ['ignore', 'pipe', 'pipe'] });
    active = child;
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const exited = new Promise(resolveExit => child.once('exit', (code, signal) => resolveExit({ code, signal })));
    try {
      const deadline = Date.now() + 25000;
      let health;
      while (Date.now() < deadline) {
        if (child.exitCode !== null || child.signalCode !== null) throw new Error('Web exited before health');
        try { const response = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }); health = await response.json(); if (health.status === 'ok') break; } catch {}
        await new Promise(resolveWait => setTimeout(resolveWait, 100));
      }
      assert.equal(health?.status, 'ok');
      assert.equal(health.pid, child.pid);
      if (previousInstance) assert.notEqual(health.instanceId, previousInstance);
      previousInstance = health.instanceId;
      if (phase === 'write') {
        const invalid = await fetch(base + '/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: '[' }) });
        assert.equal(invalid.status, 400);
      }
      if (phase === 'write') {
        const response = await fetch(base + '/api/settings/permissions', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ allowedTools: ['Read', 'Read'], askTools: ['Bash(echo *)'], disallowedTools: [], skipPermissions: false }) });
        assert.equal(response.status, 200);
        const payload = await response.json();
        assert.equal(payload.success, true);
        saved = payload.permissions;
        assert.deepEqual(saved.allowedTools, ['read_file']);
        assert.deepEqual(saved.askTools, ['bash:echo *']);
        assert.equal(saved.skipPermissions, false);
      }
      const response = await fetch(base + '/api/settings/permissions');
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).permissions, saved);
      await stop(child);
      await assert.rejects(fetch(base + '/health', { signal: AbortSignal.timeout(1000) }), 'listener released after stop');
      const outcome = await exited;
      results.push({ phase, startedAt, endedAt: new Date().toISOString(), pid: child.pid, health, ...outcome, persisted: true });
      console.log(JSON.stringify(results.at(-1)));
    } finally {
      await stop(child);
      writeFileSync(join(root, `${phase}.stdout.log`), stdout);
      writeFileSync(join(root, `${phase}.stderr.log`), stderr);
    }
    active = undefined;
  }
} catch (error) {
  results.push({ failure: error.stack });
  console.error(error);
  process.exitCode = 1;
} finally {
  if (active) await stop(active).catch(error => { results.push({ cleanupFailure: error.message }); process.exitCode = 1; });
  writeFileSync(join(root, 'results.json'), JSON.stringify(results, null, 2));
}
