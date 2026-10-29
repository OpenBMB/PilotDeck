import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {stopProcessTree} from '../../ui/server/utils/processTree.js';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation';
const originalRoot = path.join(base, 'desktop-real-backend-20261025-startup-order-retry-regression');
const original = path.join(originalRoot, 'PilotDeck');
const root = path.join(base, 'desktop-active-cleanup-20261028-r1');
assert(!fs.existsSync(root));
const disk = fs.statfsSync(base);
assert(disk.bavail * disk.bsize > 10 * 1024 ** 3);
const lock = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/w6-unified-runner.lock';
const lockFd = fs.openSync(lock, 'wx', 0o600);
fs.writeFileSync(lockFd, JSON.stringify({owner: 'W8-desktop-active-cleanup', pid: process.pid}));
const candidate = path.join(root, 'PilotDeck');
const save = (name, value) => fs.writeFileSync(path.join(root, name), JSON.stringify(value, null, 2) + '\n');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const files = [];
function inventory(directory, relative = '') {
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    const file = path.join(relative, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) inventory(path.join(directory, entry.name), file);
    else files.push(file);
  }
}
let child, timer, result, failure, trap, modelRequests = 0;
const cleanup = [];
try {
  fs.mkdirSync(root);
  inventory(original);
  fs.cpSync(original, candidate, {recursive: true, verbatimSymlinks: true});
  const copiedEqual = files.every(file => fs.readFileSync(path.join(original, file)).equals(fs.readFileSync(path.join(candidate, file))));
  assert(copiedEqual);
  const appRoot = path.join(candidate, 'apps/desktop');
  const observer = 'tests/nonfrontend-conformance/W8-desktop-active-cleanup-20261028.cjs';
  fs.copyFileSync(path.join(repo, observer), path.join(appRoot, 'active-cleanup.cjs'));
  const packagePath = path.join(appRoot, 'package.json');
  const originalPackage = fs.readFileSync(packagePath);
  const metadata = JSON.parse(originalPackage); metadata.main = 'active-cleanup.cjs';
  fs.writeFileSync(packagePath, JSON.stringify(metadata));
  for (const name of ['home', 'tmp', 'profile']) fs.mkdirSync(path.join(root, name));
  const oldInputs = JSON.parse(fs.readFileSync(path.join(originalRoot, 'inputs.json')));
  const env = Object.fromEntries(Object.entries(oldInputs.env).map(([key, value]) => [key, value.replaceAll(originalRoot, root)]));
  env.NODE_OPTIONS = ''; delete env.W8_DESKTOP_SCENARIO;
  env.W8_SOURCE_ROOT = candidate;
  trap = http.createServer((_req, res) => {modelRequests++; res.writeHead(503); res.end();});
  await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
  const config = structuredClone(oldInputs.config);
  config.model.providers.ollama.url = `http://127.0.0.1:${trap.address().port}/v1`;
  fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
  save('inputs.json', {originalRoot, originalCandidate: original, candidate, files, copiedEqual,
    observer, observerCopiedEqual: fs.readFileSync(path.join(repo, observer)).equals(fs.readFileSync(path.join(appRoot, 'active-cleanup.cjs'))),
    privatePackageMainChange: true, originalPackage: originalPackage.toString(), env, config,
    executable: oldInputs.executable, dependencies: oldInputs.dependencies, availableBytes: disk.bavail * disk.bsize,
    limits: 'Exact retained development42 production source and existing compiled files copied without build. Private observer/package entry changed; dependencies external mutable; no installed/native acceptance.'});
  let stdout = '', stderr = '';
  child = spawn(oldInputs.executable, [appRoot], {cwd: appRoot, env, stdio: ['ignore', 'pipe', 'pipe']});
  child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
  const ended = new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
  timer = setTimeout(() => child.kill('SIGKILL'), 120000);
  const deadline = Date.now() + 85000;
  while (!fs.existsSync(path.join(root, 'held.json'))) {
    assert.equal(child.exitCode, null, 'Electron exited before held cleanup');
    assert(Date.now() < deadline, 'cleanup gate admission timeout');
    await pause(50);
  }
  const held = JSON.parse(fs.readFileSync(path.join(root, 'held.json')));
  const {default: identities} = await import('../../ui/server/utils/processIdentity.cjs');
  const mainIdentity = identities.getProcessIdentity(held.mainPid);
  const childIdentity = identities.getProcessIdentity(held.childPid);
  assert(mainIdentity && childIdentity);
  await pause(3500);
  assert.equal(child.exitCode, null);
  assert(identities.sameProcess(mainIdentity, identities.getProcessIdentity(held.mainPid)));
  assert(identities.sameProcess(childIdentity, identities.getProcessIdentity(held.childPid)));
  assert(fs.existsSync(held.scope.scope.directory));
  const ports = JSON.parse(fs.readFileSync(path.join(root, 'ports.json')));
  for (const url of Object.values(ports)) assert.equal((await fetch(url + '/health')).status, 200);
  save('external-held-observation.json', {held, mainIdentity, childIdentity, holdMs: 3500,
    mainAlive: true, childAlive: true, scopeRetained: true, bothHealth200: true, releaseWrittenAfterAssertions: true});
  fs.writeFileSync(path.join(root, 'release'), 'release');
  result = await ended;
  fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
  assert.deepEqual(result, {code: 0, signal: null});
  const observation = JSON.parse(fs.readFileSync(path.join(root, 'observation.json')));
  assert.equal(observation.failure, null);
  assert.equal(observation.timeline.at(-1).type, 'will-quit-after-all-scopes-retired');
  assert.equal(modelRequests, 0);
  for (const url of Object.values(ports)) {
    await assert.rejects(fetch(url + '/health', {signal: AbortSignal.timeout(1000)}));
    const server = net.createServer();
    await new Promise((resolve, reject) => {server.once('error', reject); server.listen(Number(new URL(url).port), '127.0.0.1', resolve);});
    await new Promise(resolve => server.close(resolve));
  }
  assert(files.filter(file => file !== 'apps/desktop/package.json').every(file =>
    fs.readFileSync(path.join(original, file)).equals(fs.readFileSync(path.join(candidate, file)))));
} catch (error) {
  failure = error.stack; process.exitCode = 1;
} finally {
  clearTimeout(timer);
  if (child && child.exitCode === null && child.signalCode === null) {
    fs.writeFileSync(path.join(root, 'release'), 'cleanup-release');
    child.kill('SIGTERM');
    await new Promise(resolve => child.once('close', resolve));
  }
  const observationPath = path.join(root, 'observation.json');
  const scopes = fs.existsSync(observationPath) ? JSON.parse(fs.readFileSync(observationPath)).scopes : [];
  for (const row of [...scopes].reverse()) {
    if (!fs.existsSync(row.scope.directory)) {cleanup.push({pid: row.pid, alreadyRemoved: true}); continue;}
    try {await stopProcessTree({}, {scope: row.scope}); cleanup.push({pid: row.pid, fallbackStopped: true});}
    catch (error) {failure ??= error.stack; process.exitCode = 1; cleanup.push({pid: row.pid, error: error.message});}
  }
  if (trap) await new Promise(resolve => trap.close(resolve));
  if (fs.existsSync(root)) save('receipt.json', {root, candidate, result, failure: failure || null, modelRequests, cleanup,
    newProductionEdits: 0, installedRelease: false, wholeClausePass: false, parentAcceptance: 0});
  fs.closeSync(lockFd); fs.unlinkSync(lock);
  console.log(JSON.stringify({root, result, failure: failure || null, modelRequests, cleanup}));
}
