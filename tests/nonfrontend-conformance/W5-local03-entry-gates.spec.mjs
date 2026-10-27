import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { AcpGatewayAdapter } from '../../src/adapters/acp/AcpGatewayAdapter.ts';
import { startA2AServer } from '../../src/adapters/a2a/A2AServer.ts';
import { createA2AServerScope } from '../../src/permission/A2AServerScope.ts';
import { channelRegistration } from '../../src/adapters/channel/protocol/registration.ts';
import { TelemetryObserverRegistry } from '../../src/telemetry/TelemetryObserverRegistry.ts';
import { createRuntimeHostCapabilityProvider } from '../../src/composition/publicHostRuntimeAdapter.ts';
import { validateModuleAssembly } from '../../src/composition/moduleAssembly.ts';
import { validatePortAssembly } from '../../src/composition/portAssembly.ts';

const lifecycle = {
  activate: 'Validate selected entry before allocation.',
  ready: 'Selected entry is ready.',
  stopAccepting: 'Seal selected entry.',
  drain: 'Drain selected entry.',
  dispose: 'Dispose selected entry.',
  rollback: 'Rollback selected entry.',
};

function capturePort(input) {
  const [record] = validatePortAssembly(input);
  assert.ok(record);
  return record;
}

function gatewayWith(required = {}) {
  const calls = [];
  const gateway = {
    newSession: async () => { calls.push('newSession'); return { sessionKey: 'unused' }; },
    async *submitTurn() { calls.push('submitTurn'); },
    closeSession: async () => { calls.push('closeSession'); },
    ...required,
  };
  return { gateway, calls };
}

test('LOCAL03-L01 captures the five original manifest validator boundaries', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local03-manifest-'));
  const captured = [];
  let acpGateway;
  let a2aFacts;
  let selectedChannel;
  let observer;
  let provider;
  let a2a;
  const cleanup = [];
  try {
    ({ gateway: acpGateway } = gatewayWith());
    const acp = new AcpGatewayAdapter({
      gateway: acpGateway, projectKey: 'local03-project',
      async prepareSession() { return { sessionKey: 'unused' }; },
      async sendUpdate() {},
    });
    captured.push({
      entry: 'AcpGatewayAdapter constructor',
      input: { contract: 'AcpGatewayAdapter.Gateway', implementationId: 'host-selected Gateway', scope: { kind: 'project', id: 'local03-project' }, methods: ['newSession', 'submitTurn', 'closeSession'] },
      result: capturePort({ contract: 'AcpGatewayAdapter.Gateway', version: '1', implementationId: 'host-selected Gateway', owner: 'AcpGatewayAdapter', scope: { kind: 'project', id: 'local03-project' }, port: acpGateway, methods: ['newSession', 'submitTurn', 'closeSession'], optionalMethods: ['abortTurnWithConfirmation', 'listPermissions', 'permissionDecide', 'reconnectInteraction'], entities: ['acp.session'], lifecycle, gaps: 'ACP stable-v1 subset' }),
      recordRetainedByEntry: false,
    });
    await acp.dispose();

    a2aFacts = { async read() {}, async admit() {}, async append() {} };
    const scope = await createA2AServerScope({ projectRoot: root, token: 'local03', skills: [] });
    a2a = await startA2AServer({ gateway: {}, scope, facts: a2aFacts, async prepare() {}, host: '127.0.0.1', port: 0 });
    captured.push({
      entry: 'startA2AServer',
      input: { contract: 'A2AServer.facts', implementationId: 'host-selected A2A native facts', scope: { kind: 'project', id: root }, methods: ['read', 'admit', 'append'] },
      result: capturePort({ contract: 'A2AServer.facts', version: '1', implementationId: 'host-selected A2A native facts', owner: 'A2AServer', scope: { kind: 'project', id: root }, port: a2aFacts, methods: ['read', 'admit', 'append'], optionalMethods: ['suspend', 'consume', 'release'], entities: ['a2a.server.task'], lifecycle, gaps: 'A2A 1.0 subset' }),
      recordRetainedByEntry: false,
    });
    await a2a.dispose(); a2a = undefined;

    class SelectedChannel {}
    selectedChannel = new SelectedChannel();
    Object.assign(selectedChannel, { channelKey: 'telegram', async start() {} });
    const registration = channelRegistration(selectedChannel);
    const channelRecord = validateModuleAssembly([{
      moduleId: 'channel:telegram', instanceId: 'telegram', contract: 'ChannelAdapter', contractVersion: '1',
      implementationId: 'SelectedChannel', scope: { kind: 'process', id: 'telegram' }, instancePolicy: 'single',
      provides: [{ port: 'channel', version: '1', methods: ['start'], capabilities: registration.capabilities }],
      requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: 'pilotdeckServer',
      state: [{ entity: 'channel', field: 'handle', kind: 'ephemeral', source: 'Original adapter start result', revision: 'exact handle identity', persistenceOwner: 'Adapter-specific mapper persistence only' }], lifecycle,
      observation: { tracking: 'runtime-record', producer: 'pilotdeckServer', entities: ['channel', 'channel.delivery'], queryScope: 'Host project namespace $project.', gaps: 'Process-local' },
    }])[0];
    captured.push({ entry: 'channelRegistration', input: { moduleId: 'channel:telegram', implementationId: 'SelectedChannel', scope: { kind: 'process', id: 'telegram' }, methods: ['start'] }, result: channelRecord, recordRetainedByEntry: false });

    const registry = new TelemetryObserverRegistry();
    observer = { observe() {}, dispose() {} };
    const registrationHandle = registry.register('local03-observer', observer);
    captured.push({ entry: 'TelemetryObserverRegistry.createRegistration', input: { contract: 'TelemetryObserver', implementationId: 'local03-observer', scope: { kind: 'process', id: 'local03-observer' }, methods: ['observe'], optionalMethods: ['dispose'] }, result: capturePort({ contract: 'TelemetryObserver', version: '1', implementationId: 'local03-observer', owner: 'TelemetryObserverRegistry', scope: { kind: 'process', id: 'local03-observer' }, port: observer, methods: ['observe'], optionalMethods: ['dispose'], entities: ['telemetry.observer'], lifecycle, gaps: 'Non-authoritative process-local observer registration' }), recordRetainedByEntry: false });
    assert.equal(registrationHandle.generation, 1);
    await registry.dispose();

    const selection = { profile: { id: 'local03-profile' }, model: { catalog: async () => ({ data: [] }) }, tools: {}, skills: {}, context: { forTool() { return {}; } } };
    provider = createRuntimeHostCapabilityProvider(selection);
    captured.push({ entry: 'createRuntimeHostCapabilityProvider', input: { contract: 'PublicRuntimePortSelection', implementationId: 'local03-profile', scope: { kind: 'process', id: 'local03-profile' }, methods: ['list_model_catalog'] }, result: capturePort({ contract: 'PublicRuntimePortSelection', version: '1', implementationId: 'local03-profile', owner: 'createRuntimeHostCapabilityProvider', scope: { kind: 'process', id: 'local03-profile' }, port: { list_model_catalog: selection.model.catalog }, methods: ['list_model_catalog'], lifecycle, gaps: 'Delegated domain facts remain with selected ports' }), recordRetainedByEntry: false });
    assert.deepEqual(provider.operations, ['list_model_catalog']);

    for (const item of captured) {
      assert.ok(item.result.moduleId);
      assert.ok(item.result.implementationId);
      assert.ok(item.result.scope.id);
      assert.ok(item.result.provides[0]?.methods);
      assert.equal(item.recordRetainedByEntry, false);
    }
    console.log(`LOCAL03_L01 ${JSON.stringify(captured.map(({ entry, input, result, recordRetainedByEntry }) => ({ entry, input, result: { moduleId: result.moduleId, implementationId: result.implementationId, scope: result.scope, methods: result.provides[0]?.methods }, recordRetainedByEntry })))} `);
  } finally {
    if (a2a) await a2a.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test('LOCAL03-L02 rejects every missing or non-callable ACP Gateway method before invocation', async () => {
  const required = ['newSession', 'submitTurn', 'closeSession'];
  const failures = [];
  for (const method of required) {
    for (const kind of ['missing', 'noncallable']) {
      const { gateway, calls } = gatewayWith();
      if (kind === 'missing') delete gateway[method];
      else gateway[method] = {};
      assert.throws(() => new AcpGatewayAdapter({ gateway, projectKey: 'local03-project', async prepareSession() { return { sessionKey: 'unused' }; }, async sendUpdate() {} }), new RegExp(`AcpGatewayAdapter\\.Gateway requires ${method}\\.`));
      assert.deepEqual(calls, []);
      failures.push({ method, kind, calls: calls.length, disposition: 'REFUSED_BEFORE_GATEWAY_INVOCATION' });
    }
  }
  const control = gatewayWith();
  const adapter = new AcpGatewayAdapter({ gateway: control.gateway, projectKey: 'local03-project', async prepareSession() { return { sessionKey: 'unused' }; }, async sendUpdate() {} });
  assert.equal(adapter.initialize({ protocolVersion: 1 }).protocolVersion, 1);
  await adapter.dispose();
  assert.deepEqual(control.calls, []);
  console.log(`LOCAL03_L02 ${JSON.stringify({ failures, control: 'VALID_REQUIRED_METHOD_SET_INITIALIZED_AND_DISPOSED', gatewayCalls: control.calls.length })}`);
});
