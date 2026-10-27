import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createHostPlanTodoPort } from '../../src/agent/modules/capability/hostPlanTodoPort.js';
import { createHostPlanTodoModuleHandler } from '../../src/agent/modules/capability/hostPlanTodoModuleHandler.js';
import type { ModuleCallRequest, ModuleResponse } from '../../src/agent/modules/protocol.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const sessionId = 'original-session', turnId = 'original-turn';
const response = (payload: Record<string, unknown>): ModuleResponse => ({
  kind: 'response', messageId: 'reply', inReplyTo: 'request', ok: true, payload,
});

test('W5 1550 plan todo committed host mutation survives lost or invalid receipt and refresh repairs cache without replay', async () => {
  for (const mode of ['error', 'undefined', 'invalid', 'refused'] as const) {
    const home = await mkdtemp(join(root!, 'plan-todo-receipt-')), path = join(home, 'session.jsonl');
    const events = new JsonlSessionEventStore({ path });
    const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
    const writer = new JsonlTranscriptWriter({ path, eventStore: events });
    const native = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections });
    const original = native.forSession(sessionId);
    const handler = createHostPlanTodoModuleHandler({ sessionId, turnId, resolve: () => original });
    const failure = new Error('original lost receipt'); let lose = false, calls = 0;
    const requests: ModuleCallRequest[] = [];
    const client = createHostPlanTodoPort(async request => {
      const call: ModuleCallRequest = { ...request, kind: 'request', messageId: 'wire-' + ++calls, method: 'module_call' };
      requests.push(call); const payload = await handler(call);
      if (lose) {
        lose = false;
        if (mode === 'error') throw failure;
        if (mode === 'undefined') throw undefined;
        if (mode === 'invalid') return response({ snapshot: {} });
        return { ...response({}), ok: false, code: 'HOST_RECEIPT_REFUSED', error: { message: 'receipt unavailable' } };
      }
      return response(payload);
    }, { runId: 'original-run', operationId: 'original-operation', idempotencyKey: 'original-key', uuid: () => 'local' });
    try {
      await events.append(sessionId, turnId, { type: 'turn_started' });
      await original.markPlanApproved('# Original approved plan', { turnId });
      await client.initialize(sessionId, turnId); const handle = client.forSession(sessionId);
      const cached = handle.getSnapshot(); assert.equal(cached.requiresInitialization, true);
      lose = true;
      const outcome = await handle.writeTodos([{ id: 'todo-original', content: 'Original work', status: 'in_progress' }], { turnId })
        .then(() => ({ refused: false, reason: null as unknown }), reason => ({ refused: true, reason }));
      assert.equal(outcome.refused, true);
      if (mode === 'error' || mode === 'undefined') assert.equal(outcome.reason, mode === 'error' ? failure : undefined);
      else if (mode === 'invalid') assert.match(String(outcome.reason), /checkpoint is invalid/);
      else assert.equal((outcome.reason as { code: string }).code, 'HOST_RECEIPT_REFUSED');
      assert.deepEqual(handle.getSnapshot(), cached); assert.equal(original.getSnapshot().todos[0].id, 'todo-original');
      assert.equal(original.getSnapshot().todoDiagnostics.writeCount, 1);
      await events.flush(); const bytes = await readFile(path, 'utf8'), mtime = (await stat(path)).mtimeMs;
      const history = await events.read(); assert.deepEqual(history.entries.map(entry => entry.type), ['turn_started', 'plan_todo_plan_changed', 'plan_todo_written']);
      const cold = new SessionProjectionDriver({ registry: createDefaultSessionProjectionRegistry(), entries: history.entries });
      try {
        const restored = createNativePlanTodoRuntime({ sessionId, transcript: new InMemoryTranscriptWriter(), projections: cold });
        assert.deepEqual(restored.forSession(sessionId).getSnapshot(), original.getSnapshot());
      } finally { cold.dispose(); }
      await client.refresh(sessionId, turnId); assert.deepEqual(handle.getSnapshot(), original.getSnapshot());
      assert.equal(handle.getSnapshot().todoDiagnostics.writeCount, 1);
      assert.deepEqual(requests.map(call => call.payload.method), ['read', 'write_todos', 'read']);
      assert.equal(new Set(requests.map(call => call.requestId)).size, 3);
      assert.ok(requests.every(call => call.runId === 'original-run' && call.operationId === 'original-operation'
        && call.idempotencyKey === 'original-key' && call.payload.sessionId === sessionId && call.payload.turnId === turnId));
      assert.equal(await readFile(path, 'utf8'), bytes); assert.equal((await stat(path)).mtimeMs, mtime);
      assert.equal(handle.blockingMessageFor('write_file', false), undefined);
    } finally { projections.dispose(); await writer.close(); await events.close(); }
  }
});
