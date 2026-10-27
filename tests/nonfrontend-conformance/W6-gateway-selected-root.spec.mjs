import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.ts';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import { FileRunRegistry } from '../../src/gateway/run/RunRegistry.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

const result = promise => promise.then(value => ({ ok: true, value }), error => ({ ok: false, error }));
const contains = (error, target) => error === target || (error instanceof AggregateError && error.errors.some(child => contains(child, target)));
function fixture(name) {
  const root = join(process.env.W6_ARTIFACT_ROOT, name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  return root;
}
function graph(local) {
  const records = local.moduleAssemblyRecords;
  const consumer = records.find(record => record.instanceId === 'gateway:client');
  assert.deepEqual(consumer.requires, [
    { providerId: 'gateway:entity-store', port: 'entity-observation', version: '1', methods: ['query'] },
    { providerId: 'gateway:run-registry', port: 'run-registry', version: '1', methods: ['accept', 'append', 'get', 'events', 'markOrphansInterrupted'] },
  ]);
  const registry = records.find(record => record.instanceId === 'gateway:run-registry');
  assert.equal(registry.implementationId, 'host-selected:RunRegistryPort');
  assert.deepEqual(registry.provides[0].capabilities, []);
  return consumer.requires;
}

for (const refuses of [false, true]) test('W6 actual Gateway root retains selected recovery in shutdown refuses=' + refuses, async () => {
  const root = fixture('selected-root-recovery-' + refuses);
  const actual = new FileRunRegistry(join(root, 'runs/selected.json'));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  const failure = new Error('original selected startup refusal');
  let disposed = 0;
  let recoveryCalls = 0;
  const selected = { accept: actual.accept.bind(actual), append: actual.append.bind(actual),
    get: actual.get.bind(actual), events: actual.events.bind(actual),
    async markOrphansInterrupted() { recoveryCalls++; entered(); await gate; if (refuses) throw failure; await actual.markOrphansInterrupted(); } };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [], runRegistry: selected,
    __testModelInvocationProviderFactory: () => [{ providerId: 'test',
      async *stream() { assert.fail('no provider work'); }, async complete() { assert.fail('no provider work'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ['text'] }),
      getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined, async dispose() { disposed++; } }],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  let closing;
  try {
    const requires = graph(local);
    await started;
    await local.ready;
    let settled = false;
    closing = result(local.dispose());
    void closing.then(() => { settled = true; });
    await nextTurn();
    assert.equal(settled, false);
    assert.equal(disposed, 0);
    release();
    const outcome = await closing;
    assert.equal(outcome.ok, !refuses);
    assert.equal(disposed, refuses ? 0 : 1);
    if (refuses) {
      assert.ok(contains(outcome.error, failure));
      assert.equal((await result(local.dispose())).error, outcome.error);
    } else await local.dispose();
    assert.equal(recoveryCalls, 1);
    const evidence = { refuses, requires, readyResolvedBeforeRecovery: true,
      shutdownPendingBeforeRelease: true, providerDisposalsAfterProductClose: disposed,
      exactStartupError: refuses ? contains(outcome.error, failure) : null, recoveryCalls,
      boundary: 'Actual root startup registration/ready promise and shutdown dependency gate. ready is existing SOP preflight/synchronous root promise,not a certificate that selected registry startup completed. Borrowed Port has no disposer. Refused shutdown retains published providers;fixture cleanup is separate.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_SELECTED_ROOT_RECOVERY ' + JSON.stringify(evidence));
  } finally {
    release(); await closing; await result(local.dispose());
    await local.registry.disposeSessionMcpRuntimes(); await local.registry.disposeProjectRuntimes();
  }
});

test('W6 actual Gateway root invokes five selected registry methods and exact selected entity query', async () => {
  const root = fixture('selected-root-runtime');
  const actual = new FileRunRegistry(join(root, 'runs/selected.json'));
  const calls = [];
  const selected = Object.fromEntries(['accept', 'append', 'get', 'events', 'markOrphansInterrupted'].map(method => [method,
    async function (...args) { assert.equal(this, selected); calls.push(method); return actual[method](...args); }]));
  const store = new RuntimeEntityStore();
  const originalQuery = store.query.bind(store);
  let queries = 0;
  store.query = function (query) { assert.equal(this, store); queries++; return originalQuery(query); };
  let disposed = 0;
  let streams = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [], runRegistry: selected, entityStore: store,
    permissionMode: 'bypassPermissions', sessionTitleProviderFactory: () => ({ providerId: 'test', generate: async () => null }),
    __testModelInvocationProviderFactory: () => [{ providerId: 'test',
      async *stream() { streams++; yield { type: 'request_started', provider: 'test', model: 'test' };
        yield { type: 'message_start', role: 'assistant' }; yield { type: 'text_delta', text: 'selected-root-response' };
        yield { type: 'message_end', finishReason: 'stop' }; },
      async complete() { assert.fail('no auxiliary model'); }, getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
      async dispose() { disposed++; } }], env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    const requires = graph(local);
    await local.ready;
    const ref = { projectKey: root, sessionKey: 'selected-root-session', runId: 'selected-root-run' };
    const events = [];
    for await (const event of local.gateway.submitTurn({ ...ref, channelKey: 'test', message: 'selected-root-input' })) events.push(event);
    assert.equal(events.filter(event => event.type === 'turn_completed' && event.resultType === 'success').length, 1, JSON.stringify(events));
    assert.equal(streams, 1);
    const record = await local.gateway.runGet(ref);
    assert.equal(record.state, 'completed');
    const saved = await local.gateway.runEvents(ref);
    assert.ok(saved.events.length > 0);
    assert.notEqual(saved.gap, true);
    assert.deepEqual(await local.gateway.runReattach(ref), record);
    new RuntimeObservation({ projectId: root, sessionId: ref.sessionKey }, store).record('lifecycle', 'selected.root.probe', {
      entityChange: { entity: { type: 'selected.root.probe', id: 'actual-store', owner: 'fixture', scope: 'session' }, action: 'query', phase: 'confirmed' } });
    const page = await local.gateway.entitiesQueryV2({ projectId: root, sessionId: ref.sessionKey, sourceId: 'runtime-live', entityType: 'selected.root.probe' });
    assert.equal(queries, 1);
    assert.equal(page.records.length, 1);
    assert.equal(page.records[0].name, 'selected.root.probe');
    assert.equal(page.durability, 'memory');
    assert.ok(page.reasons.includes('memory_history_process_local'));
    assert.deepEqual(new Set(calls), new Set(['accept', 'append', 'get', 'events', 'markOrphansInterrupted']));
    await local.dispose(); await local.dispose();
    assert.equal(disposed, 1);
    const evidence = { requires, calls, queries, streams, providerDisposals: disposed,
      registryState: record.state, savedEvents: saved.events.length, queryCompleteness: page.completeness,
      queryReasons: page.reasons, borrowedRegistryDisposedByRoot: false,
      boundary: 'Actual createLocalGateway/native FileRunRegistry selected wrapper/default Session and sidecar,controlled local model stream. Original provider receiver verified. Entity source query uses exact injected RuntimeEntityStore;process-local only. No remote capability/durability authority or full graph/startup acceptance.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_SELECTED_ROOT_RUNTIME ' + JSON.stringify(evidence));
  } finally { await local.dispose(); }
});
