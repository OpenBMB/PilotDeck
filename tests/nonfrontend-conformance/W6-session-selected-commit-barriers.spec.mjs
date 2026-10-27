import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createAgentSessionWithStorageAsync } from '../../src/agent/session/createAgentSession.ts';
import { createAgentProjectSessionStorage, initializeAgentProjectSessionScope,
  readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from '../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts';
import { MODULE_SLOT_CONTRACTS } from '../../src/composition/types.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';

function gate() {
  let open;
  const promise = new Promise(resolve => { open = resolve; });
  return { promise, open };
}

for (const confirmation of ['confirmed', 'refused']) {
  test(`W6 selected HTTP default sidecar retains native tool and ${confirmation} turn commit barriers`, { timeout: 20000 }, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, confirmation);
    mkdirSync(root, { recursive: true });
    const sessionId = 'selected-barrier-session', turnId = 'selected-barrier-turn';
    const runId = 'selected-barrier-run', operationId = 'selected-barrier-operation';
    const descriptor = { name: 'selected_identity', description: 'Read selected local identity',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false } };
    const methods = { modelProvider: ['prepare', 'stream'], tools: ['execute'],
      context: ['prepare_for_model', 'apply_tool_results'] };
    const posts = [], discoveries = [], failures = [], fallback = [], observations = [], events = [];
    const toolWritten = gate(), releaseTool = gate(), turnWritten = gate(), releaseTurn = gate();
    const refusal = new Error('Original native turn persistence confirmation refused after append');
    const server = createServer((request, response) => {
      void (async () => {
        const slot = request.url.split('/').at(-1);
        if (request.method === 'GET') {
          discoveries.push(slot);
          response.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'selected-' + slot,
            contract: MODULE_SLOT_CONTRACTS[slot], transport: 'module-http-v2', methods: methods[slot] }));
          return;
        }
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        posts.push({ slot, body });
        const payload = body.payload;
        let result;
        if (slot === 'modelProvider' && payload.operation === 'prepare') {
          result = { prepared: { request: payload.request, provider: 'selected-provider', model: 'selected-model' } };
        } else if (slot === 'modelProvider') {
          const previous = payload.request.messages.flatMap(message => message.content)
            .find(block => block.type === 'tool_result' && block.toolCallId === 'selected-barrier-tool');
          assert.ok(payload.request.systemPrompt.includes('selected-barrier-prompt'));
          result = { events: [{ type: 'request_started', provider: 'selected-provider', model: 'selected-model' },
            { type: 'message_start', role: 'assistant' },
            ...(previous ? [{ type: 'text_delta', text: 'selected-barrier-complete' }]
              : [{ type: 'tool_call_start', id: 'selected-barrier-tool', name: descriptor.name },
                { type: 'tool_call_end', toolCall: { id: 'selected-barrier-tool', name: descriptor.name, input: {} } }]),
            { type: 'message_end', finishReason: previous ? 'stop' : 'tool_call' }] };
        } else if (slot === 'tools') {
          result = { type: 'success', toolCallId: payload.toolCallId, toolName: payload.name,
            content: [{ type: 'text', text: 'selected-barrier-tool-result' }],
            startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:00:01Z' };
        } else if (payload.operation === 'apply_tool_results') {
          const appendedMessages = [payload.input.toolResultMessage, ...(payload.input.supplementalMessages ?? [])];
          result = { result: { messages: [...payload.input.messages, ...appendedMessages], appendedMessages, diagnostics: [] } };
        } else {
          result = { result: { messages: payload.input.messages, tools: [descriptor],
            systemPrompt: 'selected-barrier-prompt', diagnostics: [], boundaries: [] } };
        }
        response.end(JSON.stringify({ kind: 'response', messageId: 'response-' + body.messageId,
          inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: result }));
      })().catch(error => { failures.push(error); response.destroy(); });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    const moduleBindings = Object.fromEntries(Object.keys(methods).map(slot => [slot, {
      enabled: true, implementationId: 'selected-' + slot, contract: MODULE_SLOT_CONTRACTS[slot],
      transport: 'module-http-v2', endpoint, manifestPath: '/manifest/' + slot, callPath: '/call/' + slot,
      timeoutMs: 5000, methods: methods[slot],
      ...(slot === 'tools' ? { tools: [{ ...descriptor, readOnly: true, concurrencySafe: true }] } : {}),
    }]));
    const storageOptions = { projectRoot: root, pilotHome: root, sessionId };
    const storage = createAgentProjectSessionStorage(storageOptions), registry = new ToolRegistry();
    const append = storage.persistence.append.bind(storage.persistence);
    const close = storage.persistence.close.bind(storage.persistence);
    let closes = 0, toolAppends = 0, turnAppends = 0;
    storage.persistence.close = async () => { closes++; await close(); };
    storage.persistence.append = async entry => {
      await append(entry);
      if (entry.turnId !== turnId) return;
      if (entry.type === 'tool_result') { toolAppends++; toolWritten.open(); await releaseTool.promise; }
      if (entry.type === 'turn_result') {
        turnAppends++; turnWritten.open(); await releaseTurn.promise;
        if (confirmation === 'refused') throw refusal;
      }
    };
    const forbid = name => () => { fallback.push(name); throw new Error('Unexpected fallback ' + name); };
    const diskEntries = () => readFileSync(storage.transcriptPath, 'utf8').trim().split('\n').map(JSON.parse);
    const streams = () => posts.filter(row => row.slot === 'modelProvider' && row.body.payload.operation === 'stream');
    let created, running, closing, closeResult, settled = false, closeSettled = false;
    try {
      await initializeAgentProjectSessionScope(storage, { sessionId, projectRoot: root, workspaceCwd: root });
      const profile = resolveAgentLoopDeploymentProfile({ cwd: root,
        env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio',
          PILOTDECK_AGENT_LOOP_SIDECAR_PATH: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND: undefined,
          PILOTDECK_AGENT_LOOP_FACTORY: undefined, PILOTDECK_TELEMETRY_DISABLED: '1' } });
      created = await createAgentSessionWithStorageAsync({ sessionId, storage, collectFileArtifacts: false,
        config: { provider: 'selected-provider', model: 'selected-model', cwd: root,
          maxContextTokens: 32768, maxOutputTokens: 1024, permissionMode: 'bypassPermissions',
          permissionContext: { mode: 'bypassPermissions', cwd: root, additionalWorkingDirectories: [],
            canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } }, moduleBindings },
        agentLoopFactory: createAgentLoopDeploymentFactory(profile, { transportObserver: { observe(row) { observations.push(row); } } }),
        dependencies: { router: {}, tools: { registry }, context: { prepareForModel: forbid('context') },
          ports: { model: { prepare: forbid('model.prepare'), stream: forbid('model.stream') },
            tools: { list: () => [], executeAll: forbid('tools') } } } });
      running = (async () => {
        for await (const event of created.handle.submit({ type: 'text', text: 'selected-barrier-input' },
          { turnId, execution: { runId, operationId }, maxTurns: 3 })) events.push(event);
      })().then(() => ({ status: 'fulfilled' }), error => ({ status: 'rejected', error }))
        .finally(() => { settled = true; });
      const wait = barrier => Promise.race([barrier.promise, running.then(result => {
        throw new Error('Turn settled before barrier: ' + JSON.stringify({ result, events, failures: failures.map(error => error.message) }));
      })]);
      await wait(toolWritten);
      const tool = diskEntries().find(entry => entry.turnId === turnId && entry.type === 'tool_result');
      assert.ok(tool.runtimeCommit?.receiptId);
      assert.equal(tool.result.type, 'success');
      assert.equal(streams().length, 1);
      assert.equal(posts.filter(row => row.body.payload.operation === 'apply_tool_results').length, 0);
      assert.equal(diskEntries().some(entry => entry.turnId === turnId && entry.type === 'turn_result'), false);
      assert.equal(events.some(event => event.type === 'turn_completed'), false);
      assert.equal(created.handle.inFlight, 1);
      assert.equal(settled, false);
      assert.equal(closes, 0);
      await assert.rejects(async () => {
        for await (const event of created.handle.submit({ type: 'text', text: 'competing-input' })) events.push(event);
      }, /already has an active turn/);
      releaseTool.open();
      await wait(turnWritten);
      const terminal = diskEntries().find(entry => entry.turnId === turnId && entry.type === 'turn_result');
      assert.equal(terminal.result.type, 'success');
      assert.ok(terminal.runtimeCommit?.receiptId);
      assert.notEqual(terminal.runtimeCommit.receiptId, tool.runtimeCommit.receiptId);
      assert.equal(streams().length, 2);
      assert.ok(streams()[1].body.payload.request.messages.some(message => message.content.some(block =>
        block.type === 'tool_result' && block.toolCallId === 'selected-barrier-tool')));
      assert.equal(events.some(event => event.type === 'turn_completed'), false);
      assert.equal(created.handle.inFlight, 1);
      closing = created.handle.dispose();
      closeResult = closing.then(() => ({ status: 'fulfilled' }), error => ({ status: 'rejected', error }))
        .finally(() => { closeSettled = true; });
      assert.equal(created.handle.dispose(), closing);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(created.handle.state, 'draining');
      assert.equal(closeSettled, false);
      assert.equal(settled, false);
      assert.equal(closes, 0);
      assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), true);
      releaseTurn.open();
      const result = await running;
      if (confirmation === 'confirmed') {
        assert.equal(result.status, 'fulfilled');
        assert.equal(events.filter(event => event.type === 'turn_completed' && event.result.type === 'success').length, 1);
      } else {
        assert.equal(result.status, 'rejected');
        assert.equal(result.error.code, 'AGENT_LOOP_RESULT_UNKNOWN');
        assert.equal(result.error.cause, refusal);
        assert.equal(events.some(event => event.type === 'turn_completed'), false);
      }
      assert.equal((await closeResult).status, 'fulfilled');
      assert.equal(created.handle.state, 'disposed');
      assert.equal(created.handle.inFlight, 0);
      assert.equal(closes, 1);
      assert.equal(toolAppends, 1);
      assert.equal(turnAppends, 1);
      assert.equal(posts.filter(row => row.slot === 'tools').length, 1);
      assert.equal(existsSync(storage.transcriptPath + '.writer.lock'), false);
      const saved = await readAgentProjectSessionPersistence(storageOptions);
      assert.deepEqual(saved.diagnostics, []);
      assert.equal(saved.entries.filter(entry => entry.turnId === turnId && entry.type === 'tool_result').length, 1);
      assert.equal(saved.entries.filter(entry => entry.turnId === turnId && entry.type === 'turn_result').length, 1);
      assert.deepEqual(fallback, []);
      assert.deepEqual(failures, []);
      assert.ok(observations.some(row => row.type === 'handshake_completed'));
      const evidence = { confirmation, toolReceipt: tool.runtimeCommit, turnReceipt: terminal.runtimeCommit,
        toolGate: { modelStreams: 1, contextApplyCalls: 0, completedEvents: 0, inFlight: 1, writerCloses: 0 },
        turnGate: { modelStreams: 2, completedEvents: 0, inFlight: 1, closePending: true, writerLockHeld: true },
        final: { submission: result.status, code: result.error?.code, originalCauseRetained: result.error?.cause === refusal,
          completedEvents: events.filter(event => event.type === 'turn_completed').length,
          handleState: created.handle.state, writerCloses: closes, toolAppends, turnAppends, toolExecutions: 1 },
        discoveries, posts: posts.map(row => ({ slot: row.slot, operation: row.body.payload.operation })),
        diagnostics: saved.diagnostics,
        boundary: 'Native local HTTP selected ports/default sidecar/JSONL. Gates run after physical append before owner confirmation. Refusal is unknown to caller despite saved success entry. No automatic replay,remote durable effect,crash/fsync or full lifecycle claim.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_SELECTED_COMMIT_BARRIERS ' + JSON.stringify(evidence));
    } finally {
      releaseTool.open(); releaseTurn.open();
      if (running) await running;
      if (created) await (closeResult ?? created.handle.dispose()); else await storage.dispose();
      registry.dispose(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    }
  });
}
