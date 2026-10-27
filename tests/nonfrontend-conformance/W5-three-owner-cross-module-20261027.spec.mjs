import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createRuntimeModulePorts } from '../../dist/src/composition/runtimePorts.js';
import { createPermissionAwareToolPort } from '../../dist/src/agent/modules/capability/hostToolPort.js';
import { SubagentProviderRegistry } from '../../dist/src/agent/sub/SubagentProviderRegistry.js';
import { SUBAGENT_DEFINITIONS } from '../../dist/src/agent/sub/builtinSubagentTypes.js';

const context = {
  sessionId: 'combined-session', turnId: 'turn', cwd: '/tmp', permissionMode: 'default',
  permissionContext: { mode: 'default', rules: { allow: [], deny: [], ask: [] }, cwd: '/tmp',
    additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
};
const execution = { sessionId: context.sessionId, turnId: 'turn', runId: 'run' };
const descriptor = { name: 'lookup', description: 'Lookup', kind: 'custom',
  inputSchema: { type: 'object' }, readOnly: false, concurrencySafe: false, requiresUserInteraction: true };
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

async function peer(run) {
  const state = { catalog: [descriptor], unknown: false, requests: [] };
  const methods = ['execute', 'list_tools'];
  const server = createServer(async (req, res) => {
    try {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') {
        state.requests.push('manifest');
        res.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'cross-module-peer',
          contract: 'pilotdeck.tools/v1', transport: 'module-http-v2', methods }));
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = JSON.parse(Buffer.concat(chunks).toString());
      state.requests.push(request.payload.operation);
      const response = { kind: 'response', messageId: `response-${request.messageId}`,
        inReplyTo: request.messageId, requestId: request.requestId, ok: true };
      if (request.payload.operation === 'list_tools') response.payload = { tools: state.catalog };
      else if (state.unknown) Object.assign(response, { ok: false, final: true, outcome: 'result_unknown',
        code: 'RESULT_UNKNOWN', error: { code: 'RESULT_UNKNOWN', message: 'owner ACK unknown', retryability: 'unsafe' } });
      else response.payload = { type: 'success', toolCallId: request.payload.toolCallId,
        toolName: request.payload.name, content: [{ type: 'text', text: 'owner-result' }],
        startedAt: '2026-10-27T00:00:00.000Z', completedAt: '2026-10-27T00:00:00.000Z' };
      res.end(JSON.stringify(response));
    } catch (error) { res.destroy(error); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const raw = createRuntimeModulePorts({ tools: { enabled: true, implementationId: 'cross-module-peer',
      contract: 'pilotdeck.tools/v1', transport: 'module-http-v2', endpoint: `http://127.0.0.1:${server.address().port}`,
      manifestPath: '/manifest', callPath: '/call', methods, tools: [] } }, context.sessionId).tools;
    await run(raw, state);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('combined refreshed HTTP catalog gates original execution through live permission policy', async () => {
  await peer(async (raw, state) => {
    let allowed = false;
    const decisions = [];
    const port = createPermissionAwareToolPort(raw, { permission: {
      async decide(tool) {
        decisions.push({ name: tool.name, interactive: tool.requiresUserInteraction({}) });
        return allowed ? { type: 'allow' } : { type: 'deny',
          reason: { type: 'runtime', message: 'owner denied' }, message: 'owner denied' };
      },
    } });
    await port.refresh();
    const call = { id: 'call', name: 'lookup', input: {} };
    const denied = await port.executeAll([call], context, execution);
    assert.equal(denied[0].type, 'error');
    assert.deepEqual(state.requests, ['manifest', 'list_tools']);
    allowed = true;
    const results = await port.executeAll([call], context, execution);
    assert.equal(results[0].content[0].text, 'owner-result');
    assert.deepEqual(state.requests, ['manifest', 'list_tools', 'execute']);
    assert.deepEqual(decisions, [{ name: 'lookup', interactive: true }, { name: 'lookup', interactive: true }]);
  });
});

test('combined refused refresh retains selected catalog and unknown execution does not retry', async () => {
  await peer(async (raw, state) => {
    await raw.refresh();
    const admitted = raw.list();
    state.catalog = [{}];
    await assert.rejects(raw.refresh(), /invalid or duplicate/);
    assert.equal(raw.list(), admitted);
    state.unknown = true;
    await assert.rejects(raw.executeAll([{ id: 'unknown-call', name: 'lookup', input: {} }], context, execution),
      error => error.code === 'RESULT_UNKNOWN');
    assert.deepEqual(state.requests, ['manifest', 'list_tools', 'list_tools', 'execute']);
    assert.equal(raw.list(), admitted);
  });
});

test('combined provider replacement preserves held continuation preparation and exact generation drain', async () => {
  const registry = new SubagentProviderRegistry();
  const entered = deferred(), gate = deferred();
  let oldDisposals = 0, nextDisposals = 0;
  const old = { name: 'shared', capabilities: { continuation: true, depthLimit: true, toolFilter: true },
    async prepareContinuable() { entered.resolve(); await gate.promise; return {}; },
    dispose() { oldDisposals++; } };
  const next = { name: 'shared', capabilities: old.capabilities,
    async prepareContinuable() { return {}; }, dispose() { nextDisposals++; } };
  const events = [];
  registry.subscribeLifecycle(event => events.push(event));
  const registered = registry.register('shared', old);
  let prepared;
  try {
    prepared = registry.prepareContinuable('shared', { subagentSessionId: 'child', parentSessionId: 'parent',
      definition: SUBAGENT_DEFINITIONS.explore, parentConfig: {}, parentDependencies: {} });
    await entered.promise;
    const before = events.length;
    assert.throws(() => registry.replace('shared', old), /same object/);
    assert.equal(events.length, before);
    assert.equal(registered.active, true);
    assert.equal(registered.inFlight, 1);
    const replacement = registry.replace('shared', next);
    let drained = false;
    replacement.previousDisposed.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(drained, false);
    assert.equal(oldDisposals, 0);
    assert.equal(registry.get('shared'), next);
    const fresh = await registry.prepareContinuable('shared', { subagentSessionId: 'next-child', parentSessionId: 'parent',
      definition: SUBAGENT_DEFINITIONS.explore, parentConfig: {}, parentDependencies: {} });
    assert.notEqual(fresh.generation, registered.generation);
    gate.resolve();
    assert.equal((await prepared).generation, registered.generation);
    await replacement.previousDisposed;
    assert.equal(oldDisposals, 1);
    assert.equal(nextDisposals, 0);
  } finally {
    gate.resolve();
    await prepared;
    await registry.dispose();
  }
  assert.equal(oldDisposals, 1);
  assert.equal(nextDisposals, 1);
});
