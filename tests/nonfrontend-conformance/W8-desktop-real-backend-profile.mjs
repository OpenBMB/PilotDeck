import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { stopProcessTree } from '../../ui/server/utils/processTree.js';

const source = fileURLToPath(new URL('../..', import.meta.url));
const suffix = process.argv[2] || '';
const scenario = process.argv[3] || 'startup-quit';
assert.ok(['startup-quit', 'gateway-retry', 'configuration-recovery', 'configuration-startup-recovery'].includes(scenario));
assert.ok(/^(-[a-z0-9-]+)?$/.test(suffix));
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-real-backend-20261025${suffix}`;
assert.equal(fs.existsSync(root), false);
assert.ok(fs.statfsSync(source).bavail * fs.statfsSync(source).bsize > 10 * 1024 ** 3);
const candidate = path.join(root, 'PilotDeck');
fs.mkdirSync(candidate, { recursive: true });
const copied = [];
function copyDirectory(relative) {
  for (const entry of fs.readdirSync(path.join(source, relative), { withFileTypes: true })) {
    const file = path.join(relative, entry.name);
    if (entry.isSymbolicLink() || ['node_modules', '.git', 'logs'].includes(entry.name) || /\.(?:db(?:-wal|-shm)?|sqlite(?:-wal|-shm)?|log)$/.test(file)) continue;
    if (entry.isDirectory()) copyDirectory(file);
    else copyFile(file);
  }
}
function copyFile(file) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.copyFileSync(path.join(source, file), path.join(candidate, file)); copied.push(file);
}
for (const directory of ['ui/server', 'ui/shared', 'src', 'packages', 'scripts', 'apps/desktop/src', 'apps/desktop/resources/icons']) copyDirectory(directory);
for (const file of ['package.json', 'ui/package.json', 'tsconfig.json', 'tests/nonfrontend-conformance/W8-desktop-real-backend-observer.cjs', 'tests/nonfrontend-conformance/W8-desktop-real-backend-profile.mjs']) copyFile(file);
const retained = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck';
const dependencies = {};
for (const relative of ['node_modules', 'ui/node_modules']) {
  fs.symlinkSync(path.join(retained, relative), path.join(candidate, relative)); dependencies[relative] = path.join(retained, relative);
}
const require = createRequire(path.join(source, 'apps/desktop/scripts/verify-desktop-lifecycle.cjs'));
const appRoot = path.join(candidate, 'apps/desktop');
fs.mkdirSync(path.join(appRoot, 'node_modules'));
for (const name of ['typescript', 'electron', 'electron-updater']) {
  const target = fs.realpathSync(path.dirname(require.resolve(`${name}/package.json`)));
  fs.symlinkSync(target, path.join(appRoot, 'node_modules', name)); dependencies[name] = target;
}
const ts = require('typescript');
fs.mkdirSync(path.join(appRoot, 'dist'));
for (const name of fs.readdirSync(path.join(appRoot, 'src')).filter(name => name.endsWith('.ts'))) {
  const text = fs.readFileSync(path.join(appRoot, 'src', name), 'utf8');
  const output = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  fs.writeFileSync(path.join(appRoot, 'dist', name.replace(/\.ts$/, '.js')), output);
}
fs.copyFileSync(path.join(candidate, 'tests/nonfrontend-conformance/W8-desktop-real-backend-observer.cjs'), path.join(appRoot, 'observer.cjs'));
fs.writeFileSync(path.join(appRoot, 'package.json'), JSON.stringify({ name: 'w8-real-backend-profile', version: '1.0.0', main: 'observer.cjs' }));
for (const name of ['home', 'tmp', 'profile']) fs.mkdirSync(path.join(root, name));
let modelRequests = 0;
const trap = http.createServer((_req, res) => { modelRequests++; res.writeHead(503); res.end(); });
await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' }, model: { providers: { ollama: { protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: { 'w8-no-call': {} } } } }, memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false }, adapters: {} };
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
  PILOT_HOME: path.join(root, 'home/.pilotdeck'), PILOTDECK_CONFIG_PATH: path.join(root, 'home/config.json'),
  PILOTDECK_DESKTOP_NODE: node, PILOTDECK_KM_MANAGED_EXTERNALLY: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W8_RECEIPT_ROOT: root, W8_SOURCE_ROOT: candidate, W8_DESKTOP_SCENARIO: scenario, TSX_DISABLE_CACHE: '1', NODE_ENV: 'test', TZ: 'UTC' };
fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config, null, 2));
const executable = require('electron');
const argv = [appRoot];
fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ source, candidate, copied, dependencies, executable, argv, cwd: appRoot, env, config,
  limits: 'Actual current transpiled desktop main/preload with actual Node22 Web/Gateway via supported dev loaders. External dependency links and installed alternate SQLite12.11.1; no installed app acceptance.' }, null, 2));
const startedAt = new Date().toISOString();
let stdout = '', stderr = '', outcome, failure;
const cleanup = [];
const child = spawn(executable, argv, { cwd: appRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
const watchdog = setTimeout(() => child.kill('SIGKILL'), 150000);
try {
  outcome = await ended;
  assert.equal(outcome.code, 0);
  const ports = JSON.parse(fs.readFileSync(path.join(root, 'ports.json')));
  for (const url of Object.values(ports)) await assert.rejects(fetch(url + '/health', { signal: AbortSignal.timeout(1000) }));
  assert.equal(modelRequests, 0);
} catch (error) { failure = error.stack; process.exitCode = 1; }
finally {
  clearTimeout(watchdog);
  const file = path.join(root, 'scopes.json');
  for (const item of fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)).reverse() : []) {
    if (!fs.existsSync(item.scope.directory)) { cleanup.push({ pid: item.pid, alreadyRemoved: true }); continue; }
    try { await stopProcessTree({}, { scope: item.scope }); cleanup.push({ pid: item.pid, stopped: true }); }
    catch (error) { cleanup.push({ pid: item.pid, failure: error.message }); failure ??= error.stack; process.exitCode = 1; }
  }
  await new Promise(resolve => trap.close(resolve));
  const copiedFilesStillEqual = copied.every(file => fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(path.join(source, file))));
  if (!copiedFilesStillEqual) { failure ??= 'Source changed during receipt'; process.exitCode = 1; }
  fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
  const results = { startedAt, endedAt: new Date().toISOString(), outcome, failure: failure ?? null, modelRequests, copiedFilesStillEqual, cleanup };
  fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(results, null, 2)); console.log(JSON.stringify(results));
}
