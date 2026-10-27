import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { stopProcessTree } from '../../ui/server/utils/processTree.js';

const candidate = process.env.W6_UNION_CANDIDATE;
const root = process.env.W6_DESKTOP_RECEIPT;
const manifest = JSON.parse(fs.readFileSync(process.env.W6_UNION_MANIFEST));
assert.equal(candidate, manifest.candidate);
const appRoot = path.join(candidate, 'apps/desktop');
const derivative = path.join(root, 'desktop-transpile-derivative');
fs.mkdirSync(path.join(derivative, 'dist'), { recursive: true });
fs.mkdirSync(path.join(derivative, 'node_modules'));
const bindings = [];
for (const name of ['typescript', 'electron', 'electron-updater']) {
  const target = manifest.desktopDependencies[name];
  fs.symlinkSync(target, path.join(derivative, 'node_modules', name)); bindings.push({ name, target });
}
const require = createRequire(path.join(derivative, 'package.json'));
const ts = require('typescript');
const outputs = [];
assert.equal(fs.existsSync(path.join(appRoot, 'dist')), false);
fs.mkdirSync(path.join(appRoot, 'dist'));
for (const name of fs.readdirSync(path.join(appRoot, 'src')).filter(name => name.endsWith('.ts'))) {
  const source = path.join(appRoot, 'src', name), output = path.join(appRoot, 'dist', name.replace(/\.ts$/, '.js'));
  fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(source, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText); outputs.push({ source, output });
}
fs.copyFileSync(path.join(candidate, 'tests/nonfrontend-conformance/W8-desktop-real-backend-observer.cjs'), path.join(derivative, 'observer.cjs'));
fs.copyFileSync(path.join(derivative, 'observer.cjs'), path.join(appRoot, 'observer.cjs'));
fs.writeFileSync(path.join(derivative, 'package.json'), JSON.stringify({ name: 'w6-c-desktop-derivative', version: '1.0.0', main: 'observer.cjs' }));
const links = [];
for (const name of ['package.json', 'node_modules']) {
  const link = path.join(appRoot, name); assert.equal(fs.existsSync(link), false);
  const target = path.join(derivative, name); fs.symlinkSync(target, link); links.push({ link, target });
}
let modelRequests = 0;
const trap = http.createServer((_req, res) => { modelRequests++; res.writeHead(503); res.end(); });
await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' },
  model: { providers: { ollama: { protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: { 'w8-no-call': {} } } } },
  memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false }, adapters: {} };
for (const name of ['home', 'tmp', 'profile']) fs.mkdirSync(path.join(root, name), { recursive: true });
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { ...process.env, PILOTDECK_CONFIG_PATH: path.join(root, 'home/config.json'),
  PILOTDECK_DESKTOP_NODE: node, PILOTDECK_KM_MANAGED_EXTERNALLY: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W8_RECEIPT_ROOT: root, W8_SOURCE_ROOT: candidate, W8_DESKTOP_SCENARIO: 'gateway-retry' };
fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
const executable = require('electron');
fs.writeFileSync(path.join(root, 'derivative-manifest.json'), JSON.stringify({ candidate, appRoot, derivative, outputs, bindings, links,
  executable, argv: [appRoot], env, sourceReplacement: false, secondProductionTree: false }, null, 2));
let stdout = '', stderr = '', failure, outcome;
const cleanup = [];
const child = spawn(executable, [appRoot], { cwd: appRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
const watchdog = setTimeout(() => child.kill('SIGKILL'), 150000);
try {
  outcome = await new Promise(resolve => { child.once('error', error => resolve({ error: error.message })); child.once('exit', (code, signal) => resolve({ code, signal })); });
  assert.equal(outcome.code, 0);
  const ports = JSON.parse(fs.readFileSync(path.join(root, 'ports.json')));
  for (const url of Object.values(ports)) await assert.rejects(fetch(url + '/health', { signal: AbortSignal.timeout(1000) }));
  assert.equal(modelRequests, 0);
} catch (error) { failure = error.stack; process.exitCode = 1; }
finally {
  clearTimeout(watchdog);
  const scopes = path.join(root, 'scopes.json');
  for (const item of fs.existsSync(scopes) ? JSON.parse(fs.readFileSync(scopes)).reverse() : []) {
    if (!fs.existsSync(item.scope.directory)) { cleanup.push({ pid: item.pid, alreadyRemoved: true }); continue; }
    try { await stopProcessTree({}, { scope: item.scope }); cleanup.push({ pid: item.pid, stopped: true }); }
    catch (error) { failure ??= error.stack; process.exitCode = 1; cleanup.push({ pid: item.pid, failure: error.message }); }
  }
  await new Promise(resolve => trap.close(resolve));
  fs.writeFileSync(path.join(root, 'desktop.stdout.log'), stdout); fs.writeFileSync(path.join(root, 'desktop.stderr.log'), stderr);
  const receipt = { candidate, outcome, failure: failure ?? null, modelRequests, cleanup, wholeClausePass: false };
  fs.writeFileSync(path.join(root, 'desktop-result.json'), JSON.stringify(receipt, null, 2)); console.log(JSON.stringify(receipt));
}
