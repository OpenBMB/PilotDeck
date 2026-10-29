import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer, request} from 'node:http';
import {assembleModules} from '../../src/composition/moduleAssembly.ts';
import {createEntityQuery} from '../../src/composition/entityQuery.ts';
import {createKnowledgeModulePort} from '../../src/composition/domainPorts.ts';
import {RuntimeEntityStore} from '../../src/agent/runtime/observation/EntityTracking.ts';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {handlePublicHostHttpRequest} from '../../src/composition/publicHostHttpTransport.ts';
import {loadPilotConfig} from '../../src/pilot/config/loadPilotConfig.ts';
import {readSelectedPortAssembly} from '../../src/composition/portAssembly.ts';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';

const tick = () => new Promise(resolve => setImmediate(resolve));
function gate() { let open; const promise = new Promise(resolve => {open = resolve;}); return {promise, open}; }
function record(id, scope = 's') {
  return {moduleId: 'selected', instanceId: id, contract: 'fixture', contractVersion: '1', implementationId: 'fixture',
    scope: {kind: 'session', id: scope}, instancePolicy: 'single', owner: id,
    provides: [{port: 'fixture', version: '1', methods: ['run'], capabilities: []}], requires: [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
    lifecycle: {activate: 'create', ready: 'ready', stopAccepting: 'stop', drain: 'wait', dispose: 'release', rollback: 'reverse'},
    observation: {tracking: 'incomplete', producer: 'fixture', entities: [], queryScope: scope, gaps: 'No external peer'}};
}
for (const conflict of ['single', 'authority']) test(`W1 original assembly refuses ${conflict} before acquisition and preserves independent scope`, async () => {
  const original = record('first');
  const other = record('second');
  if (conflict === 'authority') {
    other.moduleId = 'other';
    const state = {entity: 'history', field: 'entries', kind: 'authority', source: 'original', revision: 'sequence', persistenceOwner: 'selected'};
    original.state = [state]; other.state = [{...state, source: 'conflicting'}];
  }
  const before = structuredClone([original, other]);
  let creates = 0;
  const definition = entry => ({record: entry, create() {creates++; return {value: entry, activate() {}, ready() {}, stopAccepting() {}, drain() {}, dispose() {}};}});
  await assert.rejects(assembleModules([definition(original), definition(other)]), conflict === 'single' ? /Conflicting single/ : /Duplicate state owner/);
  assert.equal(creates, 0); assert.deepEqual([original, other], before);
  const independent = await assembleModules([definition(original), definition({...other, scope: {kind: 'session', id: 'independent'}})]);
  assert.equal(creates, 2); assert.equal(independent.instances.size, 2);
  await independent.dispose();
});

test('W1 selected absent entity source stays unavailable without invented records or source reads', async () => {
  let reads = 0; const scopes = [];
  const query = createEntityQuery({authorize: async input => ({projectId: input.projectId, sessionId: input.sessionId}),
    resolve: async scope => {scopes.push(scope); return [{id: 'original', publicId: 'original', scope, entityTypes: ['*'], read: async () => {reads++; throw new Error('Unselected source');}}];}});
  for (const sessionId of ['s1', 's2']) {
    const result = await query({projectId: 'project', sessionId, sourceId: 'missing', entityType: 'request'});
    assert.equal(result.completeness, 'unavailable'); assert.deepEqual(result.reasons, ['entity_source_unavailable']);
    assert.deepEqual(result.records, []);
  }
  assert.equal(reads, 0); assert.deepEqual(scopes, [{projectId: 'project', sessionId: 's1'}, {projectId: 'project', sessionId: 's2'}]);
});

test('W1 selected entity read retains original failure cause with one scoped invocation', async () => {
  const original = new Error('original selected read failed'); let reads = 0;
  const query = createEntityQuery({authorize: async input => ({projectId: input.projectId, sessionId: input.sessionId}),
    resolve: async scope => [{id: 'selected', publicId: 'selected', scope, entityTypes: ['*'], async read(input) {
      reads++; assert.deepEqual(input.scope, {projectId: 'project', sessionId: 's'}); throw original;
    }}]});
  await assert.rejects(query({projectId: 'project', sessionId: 's', sourceId: 'selected'}), error => error.code === 'ENTITY_SOURCE_UNAVAILABLE' && error.cause === original);
  assert.equal(reads, 1);
});

for (const outcome of ['success', 'unknown']) test(`W1 knowledge original caller propagates ${outcome} and authorized observation without replay`, async t => {
  const scope = {projectId: 'project', sessionId: 's'};
  const store = new RuntimeEntityStore(); const observation = new RuntimeObservation(scope, store);
  const sentinel = {items: [{id: 'selected-result', revision: 7}]}; let sends = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    if (init.method === 'GET') return new Response(JSON.stringify({protocolVersion: '2.0', implementationId: 'km', contract: 'staffdeck.knowledge/v1', transport: 'module-http-v2', methods: ['query', 'import_document']}));
    sends++; const input = JSON.parse(init.body);
    assert.deepEqual(input.payload.input, {marker: 'original'});
    if (outcome === 'unknown') throw new Error('accepted effect, response lost');
    return new Response(JSON.stringify({kind: 'response', protocolVersion: '2.0', messageId: 'response', inReplyTo: input.messageId, requestId: input.requestId, ok: true, payload: {result: sentinel}}));
  });
  const port = createKnowledgeModulePort({enabled: true, endpoint: 'http://controlled.invalid/', manifestPath: 'manifest', callPath: 'call', implementationId: 'km', contract: 'staffdeck.knowledge/v1', transport: 'module-http-v2', methods: ['query', 'import_document'], timeoutMs: 1000});
  if (outcome === 'success') assert.deepEqual(await observation.run(() => port.call('query', {marker: 'original'})), sentinel);
  else await assert.rejects(observation.run(() => port.call('import_document', {marker: 'original'})), error => error.outcome === 'result_unknown');
  const query = createEntityQuery({authorize: async input => ({projectId: input.projectId, sessionId: input.sessionId}), resolve: async bound => [store.source(bound)]});
  const first = await query({...scope, entityType: 'knowledge.operation'});
  assert.deepEqual(first.records.map(row => row.data.entityChange.phase), ['started', outcome === 'success' ? 'confirmed' : 'result_unknown']);
  assert.equal(first.records[0].correlation.operationId, first.records[1].correlation.operationId);
  assert.deepEqual((await query({...scope, entityType: 'knowledge.operation'})).records, first.records);
  assert.deepEqual((await query({...scope, sessionId: 'foreign', entityType: 'knowledge.operation'})).records, []);
  assert.equal(sends, 1);
});

for (const trigger of ['replacement', 'disconnect']) for (const cleanupFails of [false, true]) {
  test(`W1 actual ${trigger} observes original resource barrier cleanupFails=${cleanupFails}`, {timeout: 20000}, async () => {
    const root = join(process.env.W1_ARTIFACT_ROOT, `${trigger}-${cleanupFails}`); await mkdir(root, {recursive: true});
    const config = marker => `schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: true } }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test: { protocol: openai, url: http://127.0.0.1:1/${marker}, apiKey: fixture, models: { test: {} } }\n`;
    await writeFile(join(root, 'pilotdeck.yaml'), config('old'));
    const store = new RuntimeEntityStore(); const records = []; const reads = [];
    const emit = store.emit.bind(store), source = store.source.bind(store);
    store.emit = function(row) {assert.equal(this, store); records.push(row); return emit(row);};
    store.source = function(scope) {assert.equal(this, store); reads.push(scope); return source(scope);};
    const local = createLocalGateway({projectRoot: root, pilotHome: root, entityStore: store,
      env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'}, sessionTitleProviderFactory: () => ({providerId: 'none', generate: async () => null})});
    const admitted = gate(), disposalEntered = gate(), disposalRelease = gate(), aborted = gate(), handled = gate();
    const failure = new Error('original cleanup refused'); let effects = 0, disposals = 0, settled = false;
    let server, client;
    await local.ready;
    const old = local.registry.resolve(root);
    const capabilities = old.modelProviders.getCapabilities('test', 'test');
    old.modelProviders.replace({providerId: 'test', async *stream() {throw new Error('Unexpected stream');},
      async complete(_input, options) {effects++; admitted.open(); await new Promise(resolve => {
        if (options.signal.aborted) resolve(); else options.signal.addEventListener('abort', resolve, {once: true});
      }); aborted.open(); return {role: 'assistant', content: [{type: 'text', text: 'accepted'}], finishReason: 'stop'};},
      getCapabilities() {return capabilities;}, getMultimodal() {return {input: ['text']};}, getProviderProtocol() {return 'openai';}, getProviderBaseUrl() {return undefined;},
      async dispose() {disposals++; disposalEntered.open(); await disposalRelease.promise; if (cleanupFails) throw failure;}});
    let operation;
    const run = signal => local.registry.withPublicModelRuntime(old, signal, bound => old.model.complete({provider: 'test', model: 'test', messages: []}, {signal: bound}));
    try {
      if (trigger === 'disconnect') {
        server = createServer((req, res) => {void handlePublicHostHttpRequest(req, res, {token: 'fixture', resolve: () => ({operations: ['model_stream'], async call(_operation, _input, options) {
          const result = await run(options.signal); return {status: 200, headers: {'content-type': 'application/json'}, body: result};
        }})}).finally(handled.open);});
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        client = request(`http://127.0.0.1:${server.address().port}/api/module-host/call`, {method: 'POST', headers: {authorization: 'Bearer fixture', 'content-type': 'application/json'}});
        client.on('error', () => {}); client.end(JSON.stringify({principal: {pilotDeckUserId: 'pd', tenantId: 'tenant', actorUserId: 'actor', agentId: 'agent'}, operation: 'model_stream', input: {}}));
        operation = handled.promise;
      } else operation = run();
      const outcome = operation.then(() => {settled = true;}, error => {settled = true; if (!cleanupFails) throw error;});
      await admitted.promise;
      await writeFile(join(root, 'pilotdeck.yaml'), config('new'));
      if (trigger === 'disconnect') {client.destroy(); await aborted.promise; await local.registry.reload(root);}
      else await local.registry.reload(root);
      const next = local.registry.resolve(root);
      assert.notEqual(next, old); assert.notEqual(next.generationId, old.generationId);
      assert.equal(old.snapshot.config.model.providers.test.url, 'http://127.0.0.1:1/old');
      assert.equal(next.snapshot.config.model.providers.test.url, 'http://127.0.0.1:1/new');
      assert.equal(old.runtimeState, 'retired');
      await disposalEntered.promise; await tick();
      assert.equal(old.runtimeState, 'retired');
      const disposalsForOld = () => records.filter(row => row.name === 'project.generation' && row.correlation.operationId === old.generationId && row.data.entityChange.action === 'dispose');
      assert.deepEqual(disposalsForOld(), []);
      assert.equal(effects, 1); assert.equal(disposals, 1);
      // A transport can settle before generation cleanup; only the original owner may confirm disposal.
      disposalRelease.open(); await outcome;
      const cleanup = await Promise.allSettled([old.disposePromise]);
      assert.equal(cleanup[0].status, cleanupFails ? 'rejected' : 'fulfilled');
      assert.equal(old.runtimeState, cleanupFails ? 'retired' : 'disposed');
      assert.deepEqual(disposalsForOld().map(row => row.data.entityChange.phase), [cleanupFails ? 'result_unknown' : 'confirmed']);
      for (const sessionId of ['$project', 'other']) await local.gateway.entitiesQuery({projectId: root, sessionId, sourceId: 'runtime-live', entityType: 'project.generation'});
      assert.deepEqual(reads.map(scope => scope.sessionId), ['$project', 'other']);
      const count = records.length;
      await local.gateway.entitiesQuery({projectId: root, sessionId: '$project', sourceId: 'runtime-live', entityType: 'project.generation'});
      assert.equal(records.length, count); assert.equal(effects, 1); assert.equal(disposals, 1);
      if (cleanupFails) await assert.rejects(local.dispose()); else await local.dispose();
      assert.equal(effects, 1); assert.equal(disposals, 1);
      await writeFile(join(root, 'behavior.json'), JSON.stringify({trigger, cleanupFails, effects, disposals, settled, oldState: old.runtimeState, oldGeneration: old.generationId, nextGeneration: next.generationId, disposalFacts: disposalsForOld(), reads}, null, 2));
    } finally {
      client?.destroy(); disposalRelease.open();
      server?.closeAllConnections(); if (server) await new Promise(resolve => server.close(resolve));
      await local.dispose().catch(() => {});
    }
  });
}

test('W1 parsed config constructs selected scoped original port with exact dependency and no invalid acquisition', async () => {
  const root = join(process.env.W1_ARTIFACT_ROOT, 'config-selection'); await mkdir(root, {recursive: true});
  await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nmodel:\n  providers:\n    test: { protocol: openai, url: http://127.0.0.1:1, apiKey: fixture, models: { test: {} } }\nmodules:\n  knowledge:\n    enabled: true\n    implementationId: selected-knowledge\n    contract: staffdeck.knowledge/v1\n    transport: module-http-v2\n    endpoint: http://127.0.0.1:1\n    methods: [query]\n');
  const binding = loadPilotConfig({configPath: join(root, 'pilotdeck.yaml'), env: {}}).config.modules.knowledge;
  let creates = 0;
  const dependency = {selected: 'original-injected'};
  const providerRecord = {...record('dependency'), moduleId: 'dependency'};
  const selectedRecord = {...record('consumer'), implementationId: binding.implementationId,
    requires: [{providerId: 'dependency', port: 'fixture', version: '1', methods: ['run']}]};
  const definitions = [
    {record: providerRecord, create() {return {value: dependency, activate() {}, ready() {}, stopAccepting() {}, drain() {}, dispose() {}};}},
    {record: selectedRecord, create(dependencies) {creates++; assert.equal(dependencies.get('dependency'), dependency);
      const value = createKnowledgeModulePort(binding, {scope: selectedRecord.scope});
      assert.equal(readSelectedPortAssembly(value).record.implementationId, 'selected-knowledge');
      assert.deepEqual(readSelectedPortAssembly(value).record.scope, {kind: 'session', id: 's'});
      return {value, activate() {}, ready() {}, stopAccepting() {}, drain() {}, dispose() {}};}},
  ];
  const assembly = await assembleModules(definitions);
  assert.equal(creates, 1); assert.equal(assembly.instances.get('dependency'), dependency);
  await assembly.dispose();
  await assert.rejects(assembleModules([...definitions, {...definitions[1], record: {...selectedRecord, instanceId: 'conflict'}}]), /Conflicting single/);
  assert.equal(creates, 1);
  assert.throws(() => createKnowledgeModulePort(binding, {scope: {kind: 'session', id: ''}}), /scope.id/);
});

test('W1 separately installed SDK public entities export uses real loopback Gateway and rejects old capability', async () => {
  const resolvedUrl = execFileSync(process.execPath, ['--input-type=module', '-e', "process.stdout.write(import.meta.resolve('@pilotdeck/sdk'))"], {cwd: process.env.W1_INSTALLED_CONSUMER, env: {...process.env, NODE_OPTIONS: ''}, encoding: 'utf8'});
  const resolved = fileURLToPath(resolvedUrl);
  assert.ok(resolved.startsWith(join(process.env.W1_INSTALLED_CONSUMER, 'node_modules', '@pilotdeck', 'sdk')));
  const {experimentalEntities, GatewayTransport} = await import(resolvedUrl);
  const root = join(process.env.W1_ARTIFACT_ROOT, 'installed-sdk'); await mkdir(root, {recursive: true});
  await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test: { protocol: openai, url: http://127.0.0.1:1, apiKey: fixture, models: { test: {} } }\n');
  const store = new RuntimeEntityStore();
  new RuntimeObservation({projectId: root, sessionId: 'selected'}, store).record('mutation', 'selected.fact', {
    entityChange: {entity: {type: 'selected.fact', id: 'original', owner: 'selected-owner', scope: 'session'}, action: 'commit', phase: 'confirmed'},
  });
  const local = createLocalGateway({projectRoot: root, pilotHome: root, entityStore: store, env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'}});
  let server, transport;
  try {
    await local.ready;
    server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'installed-fixture'});
    transport = new GatewayTransport({url: server.wsUrl, token: server.token, requestTimeoutMs: 5000});
    const entities = experimentalEntities(transport);
    const input = {projectId: root, sessionId: 'selected', sourceId: 'runtime-live', entityType: 'selected.fact'};
    const first = await entities.query(input), second = await entities.query(input);
    assert.equal(first.records.length, 1); assert.equal(first.records[0].data.entityChange.entity.id, 'original');
    assert.deepEqual(second.records, first.records);
    assert.deepEqual((await entities.query({...input, sessionId: 'foreign'})).records, []);
    let requests = 0;
    await assert.rejects(experimentalEntities({connect: async () => ({capabilities: []}), request: async () => {requests++;}}).query(input), error => error.code === 'CAPABILITY_UNAVAILABLE');
    assert.equal(requests, 0);
    await assert.rejects(experimentalEntities({connect: async () => ({capabilities: ['entities_query_v2']}), request: async () => ({schemaVersion: 1, durability: 'memory', completeness: 'invented', reasons: [], records: []})}).query(input), /Invalid entity query response/);
    await writeFile(join(root, 'installed-consumer.json'), JSON.stringify({resolved, first, second, capabilityRefusedBeforeRequest: true}, null, 2));
  } finally {transport?.close(); await server?.close(); await local.dispose();}
});
