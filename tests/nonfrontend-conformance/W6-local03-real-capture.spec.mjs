import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const lifecycle = {
  activate: 'Validate selected entry before allocation.',
  ready: 'Selected entry is ready.',
  stopAccepting: 'Seal selected entry.',
  drain: 'Drain selected entry.',
  dispose: 'Dispose selected entry.',
  rollback: 'Rollback selected entry.',
};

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

test('LOCAL03-L01 successor captures the five real validator calls', async () => {
  const { createRuntimeHostCapabilityProvider } = await import('../../src/composition/publicHostRuntimeAdapter.ts');
  const { AcpGatewayAdapter } = await import('../../src/adapters/acp/AcpGatewayAdapter.ts');
  const { startA2AServer } = await import('../../src/adapters/a2a/A2AServer.ts');
  const { createA2AServerScope } = await import('../../src/permission/A2AServerScope.ts');
  const { channelRegistration } = await import('../../src/adapters/channel/protocol/registration.ts');
  const { TelemetryObserverRegistry } = await import('../../src/telemetry/TelemetryObserverRegistry.ts');
  const root = await mkdtemp(join(tmpdir(), 'local03-real-capture-'));
  const captures = globalThis.__LOCAL03_REAL_VALIDATOR_CAPTURES__ ?? [];
  captures.length = 0;
  let a2a;
  try {
    const { gateway } = gatewayWith();
    const acp = new AcpGatewayAdapter({
      gateway,
      projectKey: 'local03-real-project',
      async prepareSession() { return { sessionKey: 'unused' }; },
      async sendUpdate() {},
    });
    await acp.dispose();

    const facts = { async read() {}, async admit() {}, async append() {} };
    const scope = await createA2AServerScope({ projectRoot: root, token: 'local03-real', skills: [] });
    a2a = await startA2AServer({ gateway: {}, scope, facts, async prepare() {}, host: '127.0.0.1', port: 0 });
    await a2a.dispose();
    a2a = undefined;

    const channel = { channelKey: 'telegram', async start() {} };
    channelRegistration(channel);

    const registry = new TelemetryObserverRegistry();
    registry.register('local03-real-observer', { observe() {}, dispose() {} });
    await registry.dispose();

    createRuntimeHostCapabilityProvider({
      profile: { id: 'local03-real-profile' },
      model: { catalog: async () => ({ data: [] }) },
      tools: {}, skills: {}, context: { forTool() { return {}; } },
    });

    const real = captures.filter((capture) =>
      (capture.kind === 'port' && ['AcpGatewayAdapter.Gateway', 'A2AServer.facts', 'TelemetryObserver', 'PublicRuntimePortSelection'].includes(capture.input?.contract))
      || (capture.kind === 'module' && capture.input?.[0]?.contract === 'ChannelAdapter'));
    assert.equal(real.length, 5, JSON.stringify({ captures, real }));
    assert.deepEqual(real.map((capture) => capture.kind), ['port', 'port', 'module', 'port', 'port']);
    const contracts = real.map((capture) => capture.input?.contract ?? capture.input?.[0]?.contract);
    assert.deepEqual(contracts, [
      'AcpGatewayAdapter.Gateway',
      'A2AServer.facts',
      'ChannelAdapter',
      'TelemetryObserver',
      'PublicRuntimePortSelection',
    ]);
    for (const capture of real) {
      assert.ok(capture.input);
      assert.ok(capture.result);
    }
    console.log(`LOCAL03_L01_REAL ${JSON.stringify({ boundary: real, allValidatorCalls: captures })}`);
  } finally {
    if (a2a) await a2a.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
