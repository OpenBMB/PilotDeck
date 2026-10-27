import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { AgentSessionRuntimeBundle } from '../../src/agent/session/AgentSessionRuntimeBundle.ts';
import { MODULE_SLOT_CONTRACTS } from '../../src/composition/types.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';

async function withSelectedSession(refuseFirstManifest, run) {
  const discoveries = [], posts = [], failures = [], fallbackCalls = [];
  const methods = { modelProvider: ['prepare', 'stream'], tools: ['execute'], context: ['prepare_for_model'] };
  const server = createServer((request, response) => {
    void (async () => {
      const slot = request.url.split('/').at(-1);
      if (request.method === 'GET') {
        const attempt = discoveries.filter(row => row.slot === slot).length + 1;
        discoveries.push({ slot, attempt });
        response.end(JSON.stringify({ protocolVersion: '2.0',
          implementationId: refuseFirstManifest && attempt === 1 ? 'foreign-' + slot : 'selected-' + slot,
          contract: MODULE_SLOT_CONTRACTS[slot], transport: 'module-http-v2', methods: methods[slot] }));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      posts.push({ slot, body });
      const payload = body.payload;
      const result = slot === 'modelProvider'
        ? payload.operation === 'prepare'
          ? { prepared: { request: payload.request, provider: 'selected-provider', model: 'selected-model' } }
          : { events: [{ type: 'text_delta', text: 'selected-model-result' }, { type: 'message_end', finishReason: 'stop' }] }
        : slot === 'tools'
          ? { type: 'success', toolCallId: payload.toolCallId, toolName: payload.name,
              content: [{ type: 'text', text: 'selected-tool-result' }],
              startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:00:01Z' }
          : { result: { messages: payload.input.messages, systemPromptParts: ['selected-context-result'],
              tools: [], diagnostics: [], boundaries: [] } };
      response.end(JSON.stringify({ kind: 'response', messageId: 'response-' + body.messageId,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: result }));
    })().catch(error => { failures.push(error); response.destroy(); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const sessionId = 'selected-native-session';
  const permissionContext = { mode: 'default', cwd: process.cwd(), additionalWorkingDirectories: [],
    canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } };
  const execution = { sessionId, turnId: 'selected-native-turn', runId: 'selected-native-run', operationId: 'selected-native-operation' };
  const moduleBindings = Object.fromEntries(Object.keys(methods).map(slot => [slot, {
    enabled: true, implementationId: 'selected-' + slot, contract: MODULE_SLOT_CONTRACTS[slot],
    transport: 'module-http-v2', endpoint, manifestPath: '/manifest/' + slot, callPath: '/call/' + slot,
    timeoutMs: 3000, methods: methods[slot],
    ...(slot === 'tools' ? { tools: [{ name: 'selected_identity', description: 'selected local peer',
      inputSchema: { type: 'object' }, readOnly: true, concurrencySafe: true }] } : {}),
  }]));
  const forbidden = name => () => { fallbackCalls.push(name); throw new Error('Unexpected fallback: ' + name); };
  let selected;
  const bundle = new AgentSessionRuntimeBundle({ sessionId,
    config: { provider: 'selected-provider', model: 'selected-model', cwd: process.cwd(),
      permissionMode: 'default', permissionContext, moduleBindings },
    dependencies: { router: { validateModelSelection: forbidden('router') }, tools: { registry: new ToolRegistry() },
      context: { prepareForModel: forbidden('context') },
      ports: { model: { prepare: forbidden('model.prepare'), stream: forbidden('model.stream') },
        tools: { list: () => [], executeAll: forbidden('tools') } } },
    onSelectedPortAssembly(records) { selected = records; } });
  let resources;
  try {
    resources = bundle.compose();
    assert.deepEqual(discoveries, [], 'composition remains local structural validation');
    assert.deepEqual(posts, []);
    const consumer = bundle.moduleAssemblyRecords.find(record => record.instanceId === 'session:external-port-consumer');
    assert.deepEqual(consumer.requires.map(row => row.providerId), selected.map(row => row.instanceId));
    assert.deepEqual(selected.map(row => row.moduleId), ['model', 'tools', 'context']);
    assert.ok(selected.every(row => row.provides.every(port => port.capabilities.length === 0)));
    await resources.eventRecorder.startTurn(sessionId, execution.turnId);
    const calls = {
      model: () => resources.dependencies.ports.model.prepare({
        request: { provider: 'selected-provider', model: 'selected-model', messages: [] }, context: execution }),
      tools: async () => {
        // Direct Port consumer fixture opens the original recorder bracket; no AgentLoop turn is claimed.
        await resources.eventRecorder.recordModelRequest(sessionId, execution.turnId, {
          request: { provider: 'fixture-recorder-only', model: 'fixture-recorder-only', messages: [] },
          provider: 'fixture-recorder-only', model: 'fixture-recorder-only',
        });
        return resources.dependencies.ports.tools.executeAll(
          [{ id: 'selected-tool-call', name: 'selected_identity', input: { marker: 'original-input' } }],
          { sessionId, turnId: execution.turnId, cwd: process.cwd(), permissionMode: 'default', permissionContext }, execution);
      },
      context: () => resources.context.prepareForModel({ ...execution, cwd: process.cwd(),
        provider: 'selected-provider', model: 'selected-model', permissionMode: 'default',
        additionalWorkingDirectories: [], messages: [], tools: [] }),
    };
    await run({ calls, resources, execution, discoveries, posts, consumer, selected });
    assert.deepEqual(fallbackCalls, []);
    assert.deepEqual(failures, []);
  } finally {
    try { await resources?.dispose(); }
    finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  }
}

test('W6 actual Session selected consumer edges dispatch model tools context through native HTTP wrappers', async () => {
  await withSelectedSession(false, async ({ calls, resources, execution, discoveries, posts, consumer, selected }) => {
    const prepared = await calls.model();
    const events = [];
    for await (const event of resources.dependencies.ports.model.stream({ prepared, context: execution })) events.push(event);
    assert.deepEqual(events, [{ type: 'text_delta', text: 'selected-model-result' }, { type: 'message_end', finishReason: 'stop' }]);
    const [result] = await calls.tools();
    assert.equal(result.type, 'success');
    assert.deepEqual(result.content, [{ type: 'text', text: 'selected-tool-result' }]);
    const context = await calls.context();
    assert.deepEqual(context.systemPromptParts, ['selected-context-result']);
    assert.deepEqual(discoveries.map(row => row.slot), ['modelProvider', 'tools', 'context']);
    assert.deepEqual(posts.map(row => [row.slot, row.body.payload.operation]),
      [['modelProvider', 'prepare'], ['modelProvider', 'stream'], ['tools', 'execute'], ['context', 'prepare_for_model']]);
    assert.ok(posts.every(row => row.body.runId === (row.slot === 'context' ? execution.sessionId : execution.runId)));
    assert.ok(posts.every(row => row.body.operationId === (row.slot === 'context' ? 'context-' + execution.sessionId : execution.operationId)));
    assert.equal(posts[2].body.payload.arguments.marker, 'original-input');
    assert.equal(posts[2].body.payload.toolCallId, 'selected-tool-call');
    assert.equal(posts[3].body.payload.input.sessionId, execution.sessionId);
    assert.equal(new Set(posts.filter(row => row.slot === 'modelProvider').map(row => row.body.messageId)).size, 2);
    console.log('W6_SESSION_SELECTED_NATIVE ' + JSON.stringify({ case: 'dispatch',
      selected: selected.map(row => ({ moduleId: row.moduleId, instanceId: row.instanceId })), requires: consumer.requires,
      discoveries: discoveries.length, posts: posts.map(row => ({ slot: row.slot, operation: row.body.payload.operation ?? 'execute',
        runId: row.body.runId, operationId: row.body.operationId, messageId: row.body.messageId })), fallbackCalls: 0 }));
  });
});

test('W6 actual Session selected ports reject foreign manifest before POST and explicitly retry discovery', async () => {
  await withSelectedSession(true, async ({ calls, discoveries, posts, consumer }) => {
    const failures = [];
    for (const [slot, call] of Object.entries(calls)) {
      if (slot === 'tools') {
        const [result] = await call();
        assert.equal(result.type, 'error');
        assert.equal(result.error.code, 'tool_execution_failed');
        assert.equal(result.error.details.moduleCode, 'MODULE_PROTOCOL_INCOMPATIBLE');
        assert.equal(result.error.details.outcome, 'result_unknown');
        failures.push({ slot, code: result.error.code, details: result.error.details });
      } else {
        await assert.rejects(call, error => {
          assert.equal(error.code, 'MODULE_PROTOCOL_INCOMPATIBLE');
          failures.push({ slot, code: error.code }); return true;
        });
      }
    }
    assert.equal(posts.length, 0, 'foreign selection must not reach any business handler');
    assert.equal(discoveries.length, 3);
    const prepared = await calls.model();
    assert.equal(prepared.model, 'selected-model');
    assert.equal((await calls.tools())[0].type, 'success');
    assert.deepEqual((await calls.context()).systemPromptParts, ['selected-context-result']);
    assert.deepEqual(discoveries, ['modelProvider', 'tools', 'context'].map(slot => ({ slot, attempt: 1 }))
      .concat(['modelProvider', 'tools', 'context'].map(slot => ({ slot, attempt: 2 }))));
    assert.deepEqual(posts.map(row => row.slot), ['modelProvider', 'tools', 'context']);
    assert.equal(consumer.requires.length, 3);
    console.log('W6_SESSION_SELECTED_NATIVE ' + JSON.stringify({ case: 'manifest-refusal-explicit-retry', failures,
      postsBeforeExplicitRetry: 0, discoveries: discoveries.length, postsAfterExplicitRetry: posts.length,
      toolFailureMapping: 'error result', modelContextFailureMapping: 'rejection', fallbackCalls: 0 }));
  });
});
