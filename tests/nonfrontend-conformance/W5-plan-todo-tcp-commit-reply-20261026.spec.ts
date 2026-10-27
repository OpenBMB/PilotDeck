import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AgentLoopSidecarServer } from '../../src/agent/modules/transport/agentLoopSidecarServer.js';
import { AgentLoopSidecarTcpServer } from '../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js';
import { createTcpAgentLoopSidecarConnectionFactory } from '../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js';
import { createAgentLoopSidecarRuntimeFactory, type AgentLoopSidecarConnection } from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import { createAgentSessionWithStorage } from '../../src/agent/session/createAgentSession.js';
import { createHostPlanTodoPort } from '../../src/agent/modules/capability/hostPlanTodoPort.js';
import { createHostPlanTodoModuleHandler } from '../../src/agent/modules/capability/hostPlanTodoModuleHandler.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { validateModuleMessage, type ModuleMessage, type ModuleCallRequest, type ModuleCapabilities, type ModuleResponse } from '../../src/agent/modules/protocol.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

const ownerTeardown = process.env.W5_PLAN_TODO_OWNER_TEARDOWN === '1';
test(ownerTeardown
  ? 'W5 native PlanTodo TCP replay joins actual handle drain and held native transcript close'
  : 'W5 native PlanTodo commit survives real TCP reply loss once and turn completion joins transport close', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plan-todo-tcp-'));
  const path = join(home, 'native.jsonl'), sessionId = 'original-session', turnId = 'original-turn';
  const store = new JsonlSessionEventStore({ path });
  const writer = new JsonlTranscriptWriter({ path, eventStore: store });
  const projections = new SessionProjectionDriver({ runtime: store, registry: createDefaultSessionProjectionRegistry() });
  const native = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections });
  const nativeHandle = native.forSession(sessionId);
  const handler = createHostPlanTodoModuleHandler({ sessionId, turnId, resolve: () => nativeHandle });
  const committed = deferred(), releaseReply = deferred(), closeEntered = deferred(), releaseClose = deferred();
  const writerCloseEntered = deferred(), releaseWriterClose = deferred();
  let writerCloses = 0, disposed = false;
  const originalWriterClose = writer.close.bind(writer);
  if (ownerTeardown) writer.close = async () => {
    writerCloses++;
    writerCloseEntered.resolve();
    await releaseWriterClose.promise;
    await originalWriterClose();
  };
  const observedCalls: ModuleCallRequest[] = [], responses: ModuleResponse[] = [];
  let replayMessageId: string | undefined, reconnects = 0, writes = 0, settled = false, closeCount = 0;
  let drop = true, sidecarSnapshot: unknown;
  const capabilities: ModuleCapabilities = { capabilitiesVersion: '2.0', agentLoopPlugins: 2, methods: [
    { name: 'execute', enabled: true, profiles: ['streaming'], resumeSupport: 'streaming' },
    { name: 'resume', enabled: true }, { name: 'ack', enabled: true }, { name: 'status', enabled: true },
  ] };
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(({ request, callModule }) => ({
    input: {} as never,
    loop: { async *run() {
      const client = createHostPlanTodoPort(callModule, { runId: request.runId, operationId: request.operationId, uuid: () => 'original' });
      await client.initialize(sessionId, turnId);
      await client.forSession(sessionId).writeTodos([{ id: 'original-todo', content: 'Original work', status: 'pending' }], { turnId });
      sidecarSnapshot = client.forSession(sessionId).getSnapshot();
      return { result: { type: 'success', sessionId, turnId, stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
        startedAt: '2026-10-26T00:00:00.000Z', completedAt: '2026-10-26T00:00:00.001Z' }, messages: [] };
    } } as unknown as AgentLoop,
  }), { capabilities }));
  const address = await server.listen({ port: 0 });
  const connect = createTcpAgentLoopSidecarConnectionFactory(address);
  let sequence = 0;
  const factory = createAgentLoopSidecarRuntimeFactory({
    uuid: () => String(++sequence),
    moduleHandlers: { capability: () => async call => {
      if (call.payload.method === 'write_todos') writes++;
      return handler(call);
    } },
    connect: async input => {
      let active = await connect(input);
      const wrapped: AgentLoopSidecarConnection = {
        async send(message) {
          if (message.kind === 'response' && message.inReplyTo === replayMessageId) {
            responses.push(structuredClone(message));
            if (drop) {
              drop = false;
              committed.resolve();
              await releaseReply.promise;
              await active.close?.('test_drop_committed_plan_todo_response');
              throw new Error('Controlled TCP close before committed PlanTodo reply delivery');
            }
          }
          await active.send(message);
        },
        async *receive() {
          for await (const raw of active.receive()) {
            assert.equal(validateModuleMessage(raw).ok, true);
            const message = raw as ModuleMessage;
            if (message.kind === 'request' && message.method === 'module_call' && message.payload.operation === 'plan_todo') {
              observedCalls.push(structuredClone(message));
              if (message.payload.method === 'write_todos') replayMessageId = message.messageId;
            }
            yield message;
          }
        },
        async reconnect(input) {
          reconnects++;
          assert.ok(active.reconnect);
          active = await active.reconnect(input);
          return wrapped;
        },
        async close(reason) {
          closeCount++;
          closeEntered.resolve();
          await releaseClose.promise;
          await active.close?.(reason);
        },
      };
      return wrapped;
    },
  });
  const { session, handle } = createAgentSessionWithStorage({ sessionId,
    ...(ownerTeardown ? { transcript: writer, projections } : {}),
    config: { agentLoop: { preset: 'legacy' }, provider: 'unused', model: 'unused', cwd: home, permissionMode: 'default',
      permissionContext: createDefaultPermissionContext({ cwd: home, mode: 'default', canPrompt: false }) },
    dependencies: { router: {} as never, ports: {
      model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() { throw new Error('No model allowed'); } },
      tools: { list: () => [], executeAll: async () => { throw new Error('No business tools allowed'); } },
    }, tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } },
    agentLoopFactory: factory,
  });
  let running: Promise<unknown> | undefined, disposal: Promise<void> | undefined;
  try {
    if (!ownerTeardown) await store.append(sessionId, turnId, { type: 'turn_started' });
    running = (async () => { const events = []; for await (const event of (ownerTeardown ? handle : session).submit({ type: 'text', text: 'controlled protocol turn' }, { turnId })) events.push(event); return events; })();
    void running.then(() => { settled = true; }, () => { settled = true; });
    await committed.promise;
    const bytes = await readFile(path), mtime = (await stat(path, { bigint: true })).mtimeNs;
    const before = await store.read();
    assert.equal(before.entries.filter(x => x.type === 'plan_todo_written').length, 1);
    assert.equal(nativeHandle.getSnapshot().todos[0]?.id, 'original-todo');
    assert.equal(settled, false);
    releaseReply.resolve();
    await closeEntered.promise;
    assert.equal(settled, false);
    assert.equal(reconnects, 1);
    assert.equal(writes, 1);
    const calls = observedCalls.filter(x => x.payload.method === 'write_todos');
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1], calls[0]);
    assert.equal(responses.length, 2);
    assert.deepEqual(responses[1], responses[0]);
    assert.deepEqual(sidecarSnapshot, nativeHandle.getSnapshot());
    if (ownerTeardown) {
      disposal = handle.dispose('original_plan_todo_owner_close');
      void disposal.then(() => { disposed = true; });
      assert.equal(handle.state, 'draining');
      assert.equal(writerCloses, 0);
      assert.equal(disposed, false);
    }
    releaseClose.resolve();
    const result = await running;
    // runTurn awaits protocol.close, then its nullish fallback calls connection.close again.
    assert.equal(closeCount, 2);
    assert.equal(settled, true);
    assert.equal((result as Array<{ type: string }>).filter(x => x.type === 'turn_completed').length, 1);
    if (ownerTeardown) {
      await writerCloseEntered.promise;
      assert.equal(writerCloses, 1);
      assert.equal(handle.state, 'draining');
      assert.equal(disposed, false);
      const terminalBytes = await readFile(path);
      releaseWriterClose.resolve();
      await disposal;
      assert.equal(handle.state, 'disposed');
      assert.equal(disposed, true);
      assert.deepEqual(await readFile(path), terminalBytes);
      assert.equal((await store.read()).entries.filter(x => x.type === 'plan_todo_written').length, 1);
    } else {
      assert.deepEqual(await readFile(path), bytes);
      assert.equal((await stat(path, { bigint: true })).mtimeNs, mtime);
    }
    const coldStore = new JsonlSessionEventStore({ path });
    const cold = new SessionProjectionDriver({ entries: (await coldStore.read()).entries, registry: createDefaultSessionProjectionRegistry() });
    try {
      const reopened = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections: cold });
      assert.deepEqual(reopened.forSession(sessionId).getSnapshot(), nativeHandle.getSnapshot());
    } finally { cold.dispose(); await coldStore.close(); }
    t.diagnostic(JSON.stringify({ writes, reconnects, receivedWriteCalls: calls.length, attemptedResponses: responses.length,
      sameImmutableRequest: true, coldSnapshot: true, transcriptUnchangedAfterReplay: !ownerTeardown, closeCount, ownerTeardown, writerCloses,
      teardown: ownerTeardown
        ? 'Actual handle waits active turn and first transport close, then remains draining until original native transcript close settles'
        : 'Turn waits first held connection.close; current nullish fallback invokes close again without awaiting it; borrowed transcript closure is test-owned after turn',
      loop: 'Controlled SidecarExecutionFactory using original HostPlanTodoPort; no actual model/AgentLoop planning',
      process: 'One process, native loopback TCP, no restart or durable transport deduplication' }));
  } finally {
    releaseReply.resolve(); releaseClose.resolve();
    releaseWriterClose.resolve();
    await Promise.allSettled([running]);
    await Promise.allSettled([disposal]);
    await server.close();
    projections.dispose(); await originalWriterClose(); await store.close();
  }
});
