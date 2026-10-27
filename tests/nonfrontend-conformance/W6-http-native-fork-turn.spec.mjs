import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { stringify } from 'yaml';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';

test('W6 HTTP native completed tool fork rebuilds paired context and never repeats original effect', { timeout: 30000 }, async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'http-fork-turn');
  mkdirSync(root, { recursive: true });
  const toolId = 'http-fork-write-once', toolName = 'http_fork_write';
  const descriptor = { name: toolName, description: 'Write original fork evidence once',
    inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] },
    readOnly: false, concurrencySafe: false };
  const posts = [], discoveries = [], requests = [], failures = [];
  let effects = 0;
  const server = createServer((req, res) => {
    void (async () => {
      const slot = req.url.slice(1);
      if (req.method === 'GET') {
        discoveries.push(slot);
        res.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'fork-' + slot,
          contract: slot === 'model' ? 'pilotdeck.model/v1' : 'pilotdeck.tools/v1',
          transport: 'module-http-v2', methods: slot === 'model' ? ['prepare', 'stream'] : ['execute'] })); return;
      }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); posts.push({ slot, body });
      let payload;
      if (slot === 'tool') {
        assert.equal(body.payload.name, toolName); assert.equal(body.payload.arguments.value, 'original-effect');
        effects++; assert.equal(effects, 1, 'fork must not replay original tool effect');
        writeFileSync(join(root, 'effect.txt'), 'original-effect\n');
        payload = { type: 'success', toolCallId: body.payload.toolCallId, toolName,
          content: [{ type: 'text', text: 'original-effect-confirmed' }],
          startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:00:01Z' };
      } else if (body.payload.operation === 'prepare') {
        payload = { prepared: { request: body.payload.request, provider: 'remote', model: 'm' } };
      } else {
        const request = body.payload.request; requests.push(request);
        assert.ok(request.tools.some(tool => tool.name === toolName));
        const result = request.messages.flatMap(message => message.content).find(block => block.type === 'tool_result' && block.toolCallId === toolId);
        payload = { events: [{ type: 'request_started', provider: 'remote', model: 'm' },
          { type: 'message_start', role: 'assistant' },
          ...(result ? [{ type: 'text_delta', text: 'http-fork-complete' }]
            : [{ type: 'tool_call_start', id: toolId, name: toolName }, { type: 'tool_call_end',
              toolCall: { id: toolId, name: toolName, input: { value: 'original-effect' } } }]),
          { type: 'message_end', finishReason: result ? 'stop' : 'tool_call' }] };
      }
      res.end(JSON.stringify({ kind: 'response', messageId: 'peer-' + body.messageId,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    })().catch(error => { failures.push(error.message); res.destroy(error); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  writeFileSync(join(root, 'pilotdeck.yaml'), stringify({ schemaVersion: 1, agent: { model: 'remote/m', maxContextTokens: 32768 },
    router: { enabled: false }, telemetry: { enabled: false },
    model: { providers: { remote: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { m: {} } } } },
    modules: { modelProvider: { enabled: true, implementationId: 'fork-model', contract: 'pilotdeck.model/v1',
      transport: 'module-http-v2', endpoint, manifestPath: '/model', callPath: '/model', methods: ['prepare', 'stream'] },
    tools: { enabled: true, implementationId: 'fork-tool', contract: 'pilotdeck.tools/v1', transport: 'module-http-v2',
      endpoint, manifestPath: '/tool', callPath: '/tool', methods: ['execute'], catalog: [descriptor] },
    skills: { enabled: false }, knowledge: { enabled: false } } }));
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [], permissionMode: 'bypassPermissions',
    sessionTitleProviderFactory: () => ({ providerId: 'fixture', generate: async () => null }),
    env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_TELEMETRY_DISABLED: '1', PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio',
      PILOTDECK_AGENT_LOOP_FACTORY: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_PATH: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND: undefined } });
  let local;
  const read = sessionId => readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId });
  const submit = async (sessionKey, runId, message) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey, projectKey: root, runId, channelKey: 'test', message })) events.push(event);
    assert.equal(events.filter(event => event.type === 'turn_completed' && event.resultType === 'success').length, 1,
      JSON.stringify({ events, failures }));
    return events;
  };
  try {
    local = create();
    await submit('http-fork-parent', 'http-fork-original-run', 'original-native-fork-input');
    await local.dispose(); local = create();
    const original = await read('http-fork-parent'), originalEntries = structuredClone(original.entries);
    const tools = originalEntries.filter(entry => entry.type === 'tool_result');
    assert.equal(tools.length, 1); assert.equal(tools[0].result.type, 'success');
    const cut = originalEntries.findLast(entry => entry.type === 'turn_result');
    assert.equal(cut.result.type, 'success'); assert.ok(cut.runtimeCommit.receiptId); assert.ok(tools[0].runtimeCommit.receiptId);
    const beforeForkPosts = posts.length;
    for (const partial of [originalEntries.find(entry => entry.type === 'assistant_message'
      && entry.message.content.some(block => block.type === 'tool_call')), tools[0]]) {
      assert.ok(partial?.entryId);
      await assert.rejects(local.gateway.forkSession({ projectKey: root, sessionKey: 'http-fork-parent',
        fromEntryId: partial.entryId, operationId: 'http-native-partial-' + partial.type }),
        error => error.code === 'fork_incomplete_tool_batch');
      assert.deepEqual((await read('http-fork-parent')).entries, originalEntries);
      assert.equal(posts.length, beforeForkPosts);
    }
    const fork = await local.gateway.forkSession({ projectKey: root, sessionKey: 'http-fork-parent',
      fromEntryId: cut.entryId, operationId: 'http-native-fork-operation' });
    assert.notEqual(fork.newSessionKey, 'http-fork-parent');
    assert.equal(posts.length, beforeForkPosts, 'fork itself must not invoke HTTP business methods');
    const parentAfterFork = (await read('http-fork-parent')).entries;
    assert.deepEqual(parentAfterFork.slice(0, originalEntries.length), originalEntries);
    const operationEntries = parentAfterFork.slice(originalEntries.length);
    assert.ok(operationEntries.length > 0);
    assert.ok(operationEntries.every(entry => entry.type === 'session_metadata' && entry.metadata.forkOperation.operationId === 'http-native-fork-operation'));
    const repeatedFork = await local.gateway.forkSession({ projectKey: root, sessionKey: 'http-fork-parent',
      fromEntryId: cut.entryId, operationId: 'http-native-fork-operation' });
    assert.deepEqual(repeatedFork, fork);
    assert.deepEqual((await read('http-fork-parent')).entries, parentAfterFork);
    const childBefore = (await read(fork.newSessionKey)).entries;
    assert.ok(childBefore.every(entry => entry.sessionId === fork.newSessionKey));
    assert.equal(childBefore.filter(entry => entry.type === 'tool_result').length, 1);
    assert.equal(childBefore.find(entry => entry.type === 'tool_result').runtimeCommit.receiptId, tools[0].runtimeCommit.receiptId);
    await submit(fork.newSessionKey, 'http-fork-child-run', 'new-child-native-input');
    const childRequest = requests.at(-1), blocks = childRequest.messages.flatMap(message => message.content);
    assert.ok(blocks.some(block => block.type === 'tool_call' && block.id === toolId));
    assert.ok(blocks.some(block => block.type === 'tool_result' && block.toolCallId === toolId));
    assert.ok(JSON.stringify(childRequest).includes('original-native-fork-input'));
    assert.ok(JSON.stringify(childRequest).includes('new-child-native-input'));
    assert.equal(requests.length, 3); assert.equal(effects, 1);
    assert.equal(posts.filter(row => row.slot === 'tool').length, 1);
    assert.equal(readFileSync(join(root, 'effect.txt'), 'utf8'), 'original-effect\n');
    const childAfter = (await read(fork.newSessionKey)).entries;
    assert.deepEqual(childAfter.slice(0, childBefore.length), childBefore);
    assert.deepEqual((await read('http-fork-parent')).entries, parentAfterFork);
    const childTurn = childAfter.find(entry => entry.type === 'turn_result' && entry.turnId === 'http-fork-child-run');
    assert.equal(childTurn.result.type, 'success'); assert.notEqual(childTurn.runtimeCommit.receiptId, cut.runtimeCommit.receiptId);
    assert.deepEqual(failures, []);
    await local.dispose();
    const evidence = { fork, originalEntries: originalEntries.length, childInheritedEntries: childBefore.length,
      originalToolReceipt: tools[0].runtimeCommit.receiptId, originalTurnReceipt: cut.runtimeCommit.receiptId,
      childTurnReceipt: childTurn.runtimeCommit.receiptId, effects, modelRequests: requests.length,
      toolPosts: posts.filter(row => row.slot === 'tool').length, discoveries, parentOriginalPrefixUnchanged: true,
      forkOperationMetadataEntries: operationEntries.length, repeatedOperationReturnsSameBranch: true,
      childPrefixUnchanged: true, toolPairRestored: true, originalEffectNotReplayed: true,
      partialCutsRefused: 2, partialRefusalPreservesParentAndNoHTTP: true,
      boundary: 'Actual default Gateway/stdio sidecar and selected HTTP model/tool;controlled tool peer writes a real native file once. Complete turn cut,graceful root close/reopen,not partial tool batch,plugin snapshot/file rollback,remote provider,crash or full fork authority.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_HTTP_NATIVE_FORK_TURN ' + JSON.stringify(evidence));
  } finally { try { await local?.dispose(); } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); } }
});
