import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { startLocalKnowledgeRuntime } from '../../src/composition/localKnowledgeRuntime.mjs';

const transpile = path => ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace(/^#![^\n]*\n/, '').replace(/^import .*?;\n/gms, '');
const mainSource = transpile('src/cli/pilotdeck.ts').replace('await installGlobalProxy();', '')
  .replace(/main\(\)\.catch\([\s\S]*$/, '');
const bootstrapSource = transpile('src/cli/PilotDeckServerBootstrapBundle.ts').replace('export class ', 'class ');

async function until(predicate, label) {
  const deadline = Date.now() + 5000;
  while (!await predicate()) {
    assert.ok(Date.now() < deadline, label);
    await delay(10);
  }
}

async function fixture(t, scene) {
  const root = resolve('.w6-knowledge-process-host');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, 'owned-'));
  const started = join(directory, 'started.json');
  const terminated = join(directory, 'terminated');
  const release = join(directory, 'release');
  let pid;
  t.after(async () => {
    await writeFile(release, 'release');
    if (pid) await until(() => {
      try { process.kill(pid, 0); return false; } catch (error) { return error.code === 'ESRCH'; }
    }, 'owned child exits before fixture deletion');
    await rm(directory, { recursive: true, force: true });
    await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
  });
  const probe = createServer();
  await new Promise(resolveListen => probe.listen(0, '127.0.0.1', resolveListen));
  const port = probe.address().port;
  await new Promise(resolveClose => probe.close(resolveClose));
  const python = join(directory, 'python.mjs');
  await writeFile(python, `#!${process.execPath}
import { createServer } from 'node:http';
import { access, writeFile } from 'node:fs/promises';
const server = createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (${JSON.stringify(scene)} === 'cancel') { res.statusCode = 503; res.end('{}'); return; }
  res.end(JSON.stringify(req.url === '/api/km/config' ? { api_protocol: 'knowledge-core/v1' } : { status: 'ready' }));
});
process.on('SIGTERM', async () => {
  await writeFile(${JSON.stringify(terminated)}, 'SIGTERM');
  const timer = setInterval(async () => {
    try { await access(${JSON.stringify(release)}); } catch { return; }
    clearInterval(timer); server.close();
  }, 10);
});
server.listen(Number(process.argv[process.argv.indexOf('--port') + 1]), '127.0.0.1', async () => {
  await writeFile(${JSON.stringify(started)}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2) }));
});
`, { mode: 0o755 });
  const events = []; const warnings = [];
  const primary = new Error(`original ${scene} startup`);
  const cleanup = new Error('original Gateway disposal');
  const hostProcess = Object.assign(new EventEmitter(), { argv: [], env: {}, cwd: () => directory });
  const config = { gateway: {}, model: {}, agent: {}, modules: { knowledge: {
    enabled: true, contract: 'knowledge-core/v1', endpoint: `http://127.0.0.1:${port}`,
    localRuntime: { python, dataDirectory: directory, startupTimeoutMs: 4000 },
  } } };
  const context = {
    process: hostProcess, resolve, AbortController,
    console: { log() {}, error() {}, warn(...args) { warnings.push(args); } },
    logCaughtError(_site, _error, _classify, _data, handlers) { handlers?.warn?.(); },
    loadPilotConfig: () => ({ config }), resolvePilotHome: () => directory,
    createTelemetryCollector: () => ({ async shutdown() { events.push('telemetry'); } }),
    RuntimeEntityStore: class {}, RuntimeObservation: class {},
    createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
    createLocalGateway: () => ({ gateway: {}, getPublicApprovals: () => ({}),
      ready: scene === 'gateway' ? Promise.reject(primary) : Promise.resolve(),
      configStore: { subscribe() { events.push('subscribe'); return () => events.push('unsubscribe'); } },
      async dispose() { events.push('gateway'); if (scene === 'automation') throw cleanup; },
    }),
    ProjectAutomationBundle: class {
      getInitialGatewayOptions() { return {}; }
      attach() { events.push('attach'); }
      async start() { events.push('automation-start'); if (scene === 'automation') throw primary; }
      async stop() { events.push('automation-stop'); }
    },
    ChannelAdapterBundle: class { async createStartupAdapters() { return {}; } },
    async startPilotDeckServer() { events.push('server-start'); throw primary; },
    async startLocalKnowledgeRuntime(binding, options) {
      const runtime = await startLocalKnowledgeRuntime(binding, { ...options, log() {}, env: { PATH: process.env.PATH } });
      events.push('knowledge-ready');
      return { ...runtime, async stop() { events.push('knowledge-stop'); await runtime.stop(); events.push('knowledge-stopped'); } };
    },
  };
  const main = runInNewContext(`${bootstrapSource}\n${mainSource}\n;main`, context);
  let settled = false;
  const result = main(['server']).then(value => { settled = true; return { value }; }, error => { settled = true; return { error }; });
  await until(async () => { try { const row = JSON.parse(await readFile(started, 'utf8')); pid = row.pid; return true; } catch { return false; } }, 'native child starts');
  const childArgs = JSON.parse(await readFile(started, 'utf8')).args;
  assert.deepEqual(childArgs.slice(0, 2), ['-m', 'knowledge_core.cli']);
  assert.equal(childArgs[childArgs.indexOf('--port') + 1], String(port));
  if (scene === 'cancel') hostProcess.emit('SIGTERM');
  await until(async () => { try { await access(terminated); return true; } catch { return false; } }, 'native child receives TERM');
  assert.equal(settled, false, 'host remains pending until native child close');
  process.kill(pid, 0);
  await access(join(directory, '.runtime-lock', 'owner.json'));
  assert.ok(!events.includes('telemetry'), 'dependent telemetry teardown waits for physical child close');
  await assert.rejects(startLocalKnowledgeRuntime(config.modules.knowledge, { log() {} }), /already managed/);
  await writeFile(release, 'release');
  const outcome = await result;
  assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  await assert.rejects(access(join(directory, '.runtime-lock')), error => error.code === 'ENOENT');
  await access(join(directory, 'service.log'));
  if (scene === 'cancel') assert.equal(outcome.error?.name, 'AbortError');
  else assert.equal(outcome.error, primary);
  assert.equal(events.filter(event => event === 'automation-stop').length, 1);
  assert.equal(events.filter(event => event === 'gateway').length, 1);
  assert.equal(events.filter(event => event === 'telemetry').length, 1);
  if (scene !== 'cancel') {
    assert.ok(events.indexOf('knowledge-stopped') < events.indexOf('telemetry'));
    assert.equal(events.filter(event => event === 'knowledge-stop').length, 1);
  }
  if (scene === 'automation') assert.ok(warnings.some(args => args.some(value => String(value).includes(cleanup.message))));
  if (scene === 'server') assert.ok(events.indexOf('unsubscribe') < events.indexOf('automation-stop'));
  assert.equal(hostProcess.listenerCount('SIGINT'), 0, 'failed host releases startup SIGINT listener');
  assert.equal(hostProcess.listenerCount('SIGTERM'), 0, 'failed host releases startup SIGTERM listener');
}

for (const scene of ['gateway', 'automation', 'server', 'cancel']) {
  test(`actual CLI knowledge process ${scene} rollback drains native child and startup listeners`, { timeout: 12000 }, async t => fixture(t, scene));
}
