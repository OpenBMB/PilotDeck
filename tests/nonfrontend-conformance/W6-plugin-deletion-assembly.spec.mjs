import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.ts';
import { ProjectRuntimeRegistry } from '../../src/cli/ProjectRuntimeRegistry.ts';
import { InProcessGateway } from '../../src/gateway/client/InProcessGateway.ts';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.ts';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';
import { PluginDeletionBarrier, PluginDeletionTransactions } from '../../src/cli/PluginDeletionBarrier.ts';

const caller = () => ({ scope: {} });
const tick = () => new Promise(done => setImmediate(done));
const gate = () => { let release; const promise = new Promise(done => { release = done; }); return { promise, release }; };
const input = { version: 1, operationId: 'delete-1', pluginName: 'held', pluginPath: '/owned/held' };

test('W6 registry defaults unknown without a verified coverage service', async () => {
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: '/project', pilotHome: '/home', env: {}, now: () => new Date() });
  const result = await registry.beginPluginDeletion(input, caller());
  assert.equal(result.status, 'result_unknown');
});

test('W6 registry binds real W5 owners, retained project generations and verified completion', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-delete-assembly-')));
  const pluginPath = join(root, 'held'); await mkdir(pluginPath);
  const target = { ...input, pluginPath };
  const ownerDrain = gate(); let coverageReleased = 0; let disposed = 0;
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: {}, now: () => new Date(),
    pluginDeletionCoverage: { seal(_target, runtimes) { return { runtimes,
      async drain() { await ownerDrain.promise; }, async reconcile() {}, async release() { coverageReleased++; } }; } } });
  const makeRuntime = async (state) => {
    const pluginRuntime = new PluginRuntime({ projectRoot: root, pilotHome: root,
      builtinPlugins: [{ name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held', version: '1' },
        async dispose() { disposed++; } }] });
    await pluginRuntime.refresh();
    return { projectRoot: root, generationId: state, runtimeState: state, sessionLeases: 0, pluginRuntime,
      backgroundSubagents: { async shutdown() {} }, resourcesBundle: { dispose: () => pluginRuntime.dispose() },
      memoryMaintenanceAbort: new AbortController(), publicModelAbort: new AbortController() };
  };
  const active = await makeRuntime('active'); const retired = await makeRuntime('retired');
  registry.retainedRuntimes.add(active); registry.retainedRuntimes.add(retired); registry.runtimes.set(root, active);
  const session = active.pluginRuntime.acquireSessionContributions();
  const catalog = active.pluginRuntime.acquireCommandCatalog();
  const identity = caller(); let completed = false;
  const begin = registry.beginPluginDeletion(target, identity);
  assert.equal(registry.beginPluginDeletion(target, identity), begin);
  begin.then(() => { completed = true; });
  try {
    await tick();
    assert.throws(() => registry.resolve(root), /fenced/);
    await assert.rejects(registry.reload(root), /fenced/);
    assert.equal((await active.pluginRuntime.refresh()).length, 0);
    ownerDrain.release(); await tick(); assert.equal(completed, false);
    await Promise.all([session.release(), catalog.release()]);
    const permit = await begin; assert.equal(permit.status, 'permitted'); assert.equal(disposed, 2);
    const finish = { version: 1, operationId: target.operationId, permitId: permit.permitId, outcome: 'deleted' };
    assert.equal((await registry.finishPluginDeletion(finish, caller())).status, 'result_unknown');
    await rm(pluginPath, { recursive: true });
    assert.equal((await registry.finishPluginDeletion(finish, identity)).status, 'released');
    assert.equal((await registry.finishPluginDeletion(finish, identity)).status, 'released');
    assert.equal(coverageReleased, 1); assert.equal(registry.pluginDeletionFences.size, 0);
    assert.equal(registry.retainedRuntimes.size, 0);
  } finally {
    ownerDrain.release(); await Promise.allSettled([session.release(), catalog.release()]);
    await Promise.allSettled([active.pluginRuntime.dispose(), retired.pluginRuntime.dispose()]);
    await rm(root, { recursive: true, force: true });
  }
});

test('W6 connection binding survives JSON forgery, wrong version and disconnect without unseal', async () => {
  let drains = 0; let finishes = 0;
  const transactions = new PluginDeletionTransactions(new PluginDeletionBarrier(() => ({
    bindings: [{ projectKey: '/project', runtime: {}, pluginGeneration: 3 }],
    async drain() { drains++; }, async finish() { finishes++; },
  })));
  const gateway = new InProcessGateway({}, {
    beginPluginDeletion: (value, identity) => transactions.begin(value, identity),
    finishPluginDeletion: (value, identity) => transactions.finish(value, identity),
  });
  gateway.describeServer = async () => ({});
  const connect = async () => {
    let message; let close; const output = [];
    new GatewayWsConnection({ onMessage(fn) { message = fn; }, onClose(fn) { close = fn; },
      sendText(value) { output.push(JSON.parse(value)); }, close() {} }, { gateway, token: 'secret', serverVersion: 'test' });
    message(JSON.stringify({ type: 'hello', token: 'secret', protocolVersion: '1.2', clientName: 'test', clientVersion: 'test' })); await tick();
    return { close, async request(method, params) {
      const id = String(output.length); message(JSON.stringify({ type: 'request', id, method, params }));
      for (let count = 0; count < 30; count++) { await tick(); const response = output.find(item => item.id === id); if (response) return response.result; }
      throw new Error('WS response missing');
    } };
  };
  const first = await connect(); const second = await connect();
  assert.equal((await first.request('begin_plugin_deletion', { ...input, version: 2 })).status, 'result_unknown');
  const permit = await first.request('begin_plugin_deletion', input);
  assert.equal(permit.status, 'permitted');
  assert.deepEqual(await first.request('begin_plugin_deletion', input), permit);
  const finish = { version: 1, permitId: permit.permitId, operationId: input.operationId, outcome: 'deleted', caller: first };
  assert.equal((await second.request('finish_plugin_deletion', finish)).status, 'result_unknown');
  first.close(); await tick(); assert.equal(finishes, 0);
  assert.equal((await second.request('begin_plugin_deletion', input)).status, 'result_unknown');
  assert.equal(drains, 1);
});

test('W6 failed file reconciliation retains its original fence and rejects contradictory finish', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-delete-present-'))); const pluginPath = join(root, 'held');
  await mkdir(pluginPath);
  let released = 0;
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: {}, now: () => new Date(),
    pluginDeletionCoverage: { seal(_target, runtimes) { return { runtimes, async drain() {}, async reconcile() {}, async release() { released++; } }; } } });
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held', version: '1' } }] });
  await runtime.refresh();
  registry.retainedRuntimes.add({ projectRoot: root, runtimeState: 'active', pluginRuntime: runtime });
  const identity = caller();
  try {
    const permit = await registry.beginPluginDeletion({ ...input, pluginPath }, identity);
    assert.equal(permit.status, 'permitted');
    const finish = { version: 1, permitId: permit.permitId, operationId: input.operationId, outcome: 'deleted' };
    assert.equal((await registry.finishPluginDeletion(finish, identity)).status, 'result_unknown');
    await rm(pluginPath, { recursive: true });
    assert.equal((await registry.finishPluginDeletion(finish, identity)).status, 'result_unknown');
    assert.equal((await registry.finishPluginDeletion({ ...finish, outcome: 'cancelled' }, identity)).status, 'result_unknown');
    assert.equal(released, 0); assert.equal(registry.pluginDeletionFences.size, 1);
  } finally { await runtime.dispose(); await rm(root, { recursive: true, force: true }); }
});

test('W6 remote refuses legacy, malformed and lost acknowledgments', async () => {
  for (const response of [null, { status: 'permitted' }, { version: 2, status: 'released' },
    { version: 1, status: 'permitted', permitId: 'foreign', operationId: 'other' }]) {
    const remote = new RemoteGateway({ async request() { return response; } });
    assert.equal((await remote.beginPluginDeletion(input)).status, 'result_unknown');
    assert.equal((await remote.finishPluginDeletion({ version: 1 })).status, 'result_unknown');
  }
  const remote = new RemoteGateway({ async request() { throw new Error('disconnect'); } });
  assert.equal((await remote.beginPluginDeletion(input)).status, 'result_unknown');
});
