import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createHostPlanTodoPort } from '../../src/agent/modules/capability/hostPlanTodoPort.js';
import { createHostPlanTodoModuleHandler } from '../../src/agent/modules/capability/hostPlanTodoModuleHandler.js';
import type { ModuleCallRequest } from '../../src/agent/modules/protocol.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const sessionId = 'original-session', turnId = 'original-turn';
async function fixture() {
  const home = await mkdtemp(join(root!, 'plan-todo-refresh-')), path = join(home, 'session.jsonl');
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  await events.append(sessionId, turnId, { type: 'turn_started' });
  const native = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections }).forSession(sessionId);
  const handler = createHostPlanTodoModuleHandler({ sessionId, turnId, resolve: () => native });
  return { path, events, native, handler, async close() { projections.dispose(); await writer.close(); await events.close(); } };
}

test('W5 1560 plan todo host rejects foreign session turn method and todo status before native mutation', async () => {
  const f = await fixture();
  try {
    const bytes = await readFile(f.path, 'utf8'), snapshot = f.native.getSnapshot();
    const base: ModuleCallRequest = { kind: 'request', messageId: 'request', method: 'module_call', runId: 'run',
      operationId: 'operation', requestId: 'original-request', module: 'capability',
      payload: { operation: 'plan_todo', method: 'write_todos', sessionId, turnId, todos: [{ id: 'todo', content: 'Work', status: 'pending' }] } };
    for (const payload of [
      { ...base.payload, sessionId: 'foreign' }, { ...base.payload, turnId: 'foreign' },
      { ...base.payload, method: 'future' }, { ...base.payload, todos: [{ content: 'Work', status: 'future' }] },
    ]) await assert.rejects(f.handler({ ...base, payload }));
    assert.deepEqual(f.native.getSnapshot(), snapshot); assert.equal(await readFile(f.path, 'utf8'), bytes);
  } finally { await f.close(); }
});

test('W5 1560 plan todo late original refresh cannot overwrite newer host state and reopen blocked writes', async () => {
  const f = await fixture(); let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
  let hold = false, sequence = 0; const methods: unknown[] = [];
  const client = createHostPlanTodoPort(async request => {
    const call: ModuleCallRequest = { ...request, kind: 'request', messageId: 'wire-' + ++sequence, method: 'module_call' };
    methods.push(call.payload.method); const payload = await f.handler(call);
    if (hold) { hold = false; enter(); await held; }
    return { kind: 'response', messageId: 'reply-' + sequence, inReplyTo: call.messageId, ok: true, payload };
  }, { runId: 'original-run', operationId: 'original-operation' });
  let stale: Promise<void> | undefined;
  try {
    await client.initialize(sessionId, turnId); const handle = client.forSession(sessionId);
    assert.equal(handle.blockingMessageFor('write_file', false), undefined);
    hold = true; stale = client.refresh(sessionId, turnId); await entered;
    await f.native.markPlanApproved('# Newly approved plan requires todos', { turnId });
    const current = f.native.getSnapshot(); assert.equal(current.requiresInitialization, true);
    await client.refresh(sessionId, turnId); assert.deepEqual(handle.getSnapshot(), current);
    assert.match(handle.blockingMessageFor('write_file', false) ?? '', /todo_write/);
    await f.events.flush(); const bytes = await readFile(f.path, 'utf8');
    release(); await stale;
    const observed = { native: f.native.getSnapshot(), cache: handle.getSnapshot(), blocked: handle.blockingMessageFor('write_file', false) };
    console.log(JSON.stringify({ mode: 'late-original-refresh', nativeRequiresInitialization: observed.native.requiresInitialization,
      cachedRequiresInitialization: observed.cache.requiresInitialization, blocked: observed.blocked ?? null, methods }));
    assert.equal(await readFile(f.path, 'utf8'), bytes); assert.deepEqual(observed.native, current);
    assert.equal(observed.cache.requiresInitialization, true, 'Late old read must not clear current host plan gate');
    assert.match(observed.blocked ?? '', /todo_write/);
  } finally { release(); await Promise.allSettled(stale ? [stale] : []); await f.close(); }
});
