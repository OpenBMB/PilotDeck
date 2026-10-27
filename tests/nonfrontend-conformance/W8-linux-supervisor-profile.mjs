import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import net from 'node:net';
import identities from '../../ui/server/utils/processIdentity.cjs';
import { stopProcessTree } from '../../ui/server/utils/processTree.js';

const root = process.argv[3];
assert.ok(root && path.isAbsolute(root));
const candidate = path.join(root, 'PilotDeck');
if (process.argv[2] === 'prepare') {
  const source = fileURLToPath(new URL('../..', import.meta.url));
  const run = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W8-linux-web-profile.mjs', 'prepare', root], { cwd: source, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const input = JSON.parse(fs.readFileSync(path.join(root, 'source-inputs.json')));
  for (const name of ['W8-supervisor-observer.mjs', 'W8-linux-supervisor-profile.mjs']) {
    const file = `tests/nonfrontend-conformance/${name}`;
    fs.copyFileSync(path.join(source, file), path.join(candidate, file));
    input.files.push(file);
  }
  if (process.argv[4] === 'build-sdk') {
    input.excludedGeneratedFiles = input.files.filter(file => /^packages\/sdk\/(dist|generated)\//.test(file));
    input.files = input.files.filter(file => !input.excludedGeneratedFiles.includes(file));
    for (const dir of ['dist', 'generated']) fs.rmSync(path.join(candidate, 'packages/sdk', dir), { recursive: true, force: true });
    input.buildSdk = true;
  }
  fs.writeFileSync(path.join(root, 'source-inputs.json'), JSON.stringify(input, null, 2));
  console.log(JSON.stringify({ root, files: input.files.length }));
} else {
  assert.equal(process.argv[2], 'run');
  assert.equal(process.platform, 'linux');
  const scenario = process.argv[4] ?? 'gateway-retry';
  assert.ok(['gateway-retry', 'critical-web-exit'].includes(scenario));
  const prior = '/data2/liyishan/w8-nonfrontend-linux-web-20261025-0640-r3';
  const binding = JSON.parse(fs.readFileSync(path.join(prior, 'inputs.json'))).bindings;
  assert.equal(binding.node_modules['@pilotdeck'], undefined);
  const sourceInputs = JSON.parse(fs.readFileSync(path.join(root, 'source-inputs.json')));
  if (!sourceInputs.buildSdk) assert.ok(fs.existsSync(path.join(candidate, 'packages/sdk/dist/index.js')));
  binding['node_modules/@pilotdeck'] = { sdk: path.join(candidate, 'packages/sdk') };
  for (const [dir, names] of Object.entries(binding)) {
    fs.mkdirSync(path.join(candidate, dir));
    for (const [name, target] of Object.entries(names)) fs.symlinkSync(target, path.join(candidate, dir, name));
  }
  if (sourceInputs.buildSdk) {
    const builds = [];
    for (const args of [
      ['packages/sdk/scripts/generate-tool-protocol.mjs'],
      [path.join(candidate, 'node_modules/typescript/bin/tsc'), '-p', 'packages/sdk/tsconfig.json'],
    ]) {
      const startedAt = new Date().toISOString();
      const build = spawnSync(process.execPath, args, { cwd: candidate,
        env: { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`, TSX_DISABLE_CACHE: '1' }, encoding: 'utf8' });
      builds.push({ executable: process.execPath, args, cwd: candidate, startedAt, endedAt: new Date().toISOString(),
        status: build.status, signal: build.signal, error: build.error?.message ?? null, stdout: build.stdout, stderr: build.stderr });
      fs.writeFileSync(path.join(root, 'sdk-build.json'), JSON.stringify(builds, null, 2));
      assert.equal(build.status, 0, build.stdout + build.stderr);
    }
    const generated = [];
    function collect(dir) {
      for (const name of fs.readdirSync(path.join(candidate, dir))) {
        const file = path.join(dir, name);
        if (fs.statSync(path.join(candidate, file)).isDirectory()) collect(file);
        else generated.push({ file, base64: fs.readFileSync(path.join(candidate, file)).toString('base64') });
      }
    }
    for (const dir of ['packages/sdk/dist', 'packages/sdk/generated']) collect(dir);
    fs.writeFileSync(path.join(root, 'sdk-generated-files.json'), JSON.stringify(generated));
  }
  for (const dir of ['home', 'tmp']) fs.mkdirSync(path.join(root, dir));
  const freePort = () => new Promise(resolve => { const server = net.createServer(); server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)); }); });
  const webPort = await freePort(), gatewayPort = await freePort();
  let modelRequests = 0;
  const trap = http.createServer((_req, res) => { modelRequests++; res.writeHead(503); res.end(); });
  await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
  const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' }, model: { providers: { ollama: {
    protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: { 'w8-no-call': {} },
  } } }, memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false },
    gateway: { port: gatewayPort, bindAddress: '127.0.0.1' }, adapters: {} };
  const executable = process.execPath;
  const argv = ['--import', 'tsx', '../tests/nonfrontend-conformance/W8-supervisor-observer.mjs'];
  const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
    PILOT_HOME: path.join(root, 'home/.pilotdeck'), PILOTDECK_CONFIG_PATH: path.join(root, 'home/config.json'),
    DATABASE_PATH: path.join(root, 'home/auth.db'), SERVER_PORT: String(webPort), HOST: '127.0.0.1',
    PILOTDECK_GATEWAY_PORT: String(gatewayPort), PILOTDECK_GATEWAY_HOST: '127.0.0.1',
    PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', TZ: 'UTC' };
  fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ scenario, candidate, executable, argv, cwd: path.join(candidate, 'ui'), env, config, binding, prior }, null, 2));
  let stdout = '', stderr = '', outcome, failure;
  const events = [], observations = [], cleanup = [];
  const startedAt = new Date().toISOString();
  const child = spawn(executable, argv, { cwd: path.join(candidate, 'ui'), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  child.stdout.on('data', data => { stdout += data; });child.stderr.on('data', data => { stderr += data; });
  child.on('message', event => events.push({ at: new Date().toISOString(), ...event }));
  const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  const web = `http://127.0.0.1:${webPort}`, gateway = `http://127.0.0.1:${gatewayPort}`;
  async function until(callback, label) {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      assert.ok(child.exitCode === null && child.signalCode === null, `Supervisor exited during ${label}`);
      try { const result = await callback(); if (result) { observations.push({ at: new Date().toISOString(), label, result }); return result; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error(`Timed out: ${label}`);
  }
  const status = async () => (await fetch(web + '/api/user/runtime-status', { signal: AbortSignal.timeout(1000) })).json();
  const gateways = () => events.filter(e => e.type === 'child' && e.argv?.at(-1) === 'server');
  try {
    await until(async () => { const value = await status(); return value.gateway?.state === 'ready' && value.configuration?.state === 'ready' && value; }, 'actual Linux Web and Gateway ready');
    assert.equal((await fetch(gateway + '/health')).status, 200);
    const first = scenario === 'critical-web-exit'
      ? events.find(e => e.type === 'child' && e.argv?.at(-1).endsWith('/server/index.js'))
      : gateways()[0];
    assert.ok(first?.pid);
    const registration = JSON.parse(fs.readFileSync(first.scope.file));
    const rows = identities.listProcesses();
    assert.ok(identities.sameProcess(registration.identity, rows.find(row => row.pid === first.pid)));
    const workers = rows.filter(row => row.parent === first.pid && row.group === first.pid && !row.zombie);
    assert.equal(workers.length, 1);
    const worker = workers[0];
    const command = execFileSync('ps', ['-p', String(worker.pid), '-o', 'args='], { encoding: 'utf8' }).trim();
    assert.equal(command, [executable, ...first.argv].join(' '));
    assert.ok(identities.sameProcess(worker, identities.getProcessIdentity(worker.pid)));
    observations.push({ label: `verified owned ${scenario === 'critical-web-exit' ? 'Web' : 'Gateway'} worker SIGTERM`, worker, command, guardian: first.pid });
    process.kill(worker.pid, 'SIGTERM');
    if (scenario === 'critical-web-exit') {
      let timer;
      try {
        outcome = await Promise.race([ended, new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('Supervisor did not exit after critical Web exit')), 35000);
        })]);
      } finally { clearTimeout(timer); }
      assert.deepEqual(outcome, { code: 0, signal: null });
      assert.equal(events.filter(e => e.type === 'child').length, 2);
      assert.equal(gateways().length, 1);
      assert.equal(identities.getProcessIdentity(worker.pid), undefined);
      observations.push({ at: new Date().toISOString(), label: 'critical Web exit stopped supervisor without external shutdown', outcome });
    } else {
    await until(async () => { const value = await status(); return value.gateway?.state === 'error' && value; }, 'Web reports Gateway worker exit');
    assert.equal((await fetch(web + '/api/user/runtime/gateway/retry', { method: 'POST' })).status, 202);
    await until(async () => { const value = await status(); return gateways().length >= 2 && value.gateway?.state === 'ready' && value; }, 'one replacement Gateway ready');
    assert.equal(gateways().length, 2);assert.equal(events.filter(e => e.type === 'child').length, 3);
    assert.equal(identities.getProcessIdentity(worker.pid), undefined);assert.equal(identities.getProcessIdentity(first.pid), undefined);
    assert.equal(fs.existsSync(first.scope.directory), false);
    assert.equal((await fetch(gateway + '/health')).status, 200);
    assert.equal(modelRequests, 0);
    }
  } catch (error) { failure = error.stack; process.exitCode = 1; }
  finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGINT');const timeout = setTimeout(() => child.kill('SIGKILL'), 40000);
      try { outcome = await ended; } finally { clearTimeout(timeout); }
    } else outcome = await ended;
    for (const event of events.filter(e => e.type === 'child' && e.scope)) {
      if (!fs.existsSync(event.scope.directory)) cleanup.push({ pid: event.pid, alreadyRemoved: true });
      else try { await stopProcessTree({}, { scope: event.scope });cleanup.push({ pid: event.pid, fallbackStopped: true }); }
      catch (error) { cleanup.push({ pid: event.pid, failure: error.message });failure ??= error.stack; }
    }
    try {
      assert.equal(outcome.code, 0);assert.equal(outcome.signal, null);
      if (!failure) { assert.equal(cleanup.length, scenario === 'critical-web-exit' ? 2 : 3);assert.ok(cleanup.every(e => e.alreadyRemoved)); }
      for (const event of events.filter(e => e.type === 'child')) assert.equal(identities.getProcessIdentity(event.pid), undefined);
      for (const url of [web, gateway]) await assert.rejects(fetch(url + '/health', { signal: AbortSignal.timeout(1000) }));
      for (const port of [webPort, gatewayPort]) await new Promise((resolve, reject) => { const server = net.createServer();server.once('error', reject);server.listen(port, '127.0.0.1', () => server.close(resolve)); });
      assert.equal(modelRequests, 0);
    } catch (error) { failure ??= error.stack; }
    await new Promise(resolve => trap.close(resolve));
    child.stdout.destroy();child.stderr.destroy();if (child.connected) child.disconnect();
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout);fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    const result = { scenario, startedAt, endedAt: new Date().toISOString(), outcome, failure: failure ?? null, modelRequests, events, observations, cleanup };
    fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));console.log(JSON.stringify(result));
    if (failure) process.exitCode = 1;
  }
}
