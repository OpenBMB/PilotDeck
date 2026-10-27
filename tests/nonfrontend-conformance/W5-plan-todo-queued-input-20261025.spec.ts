import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import type { PilotDeckTodoUpdate } from '../../src/tool/protocol/types.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 native PlanTodo queued write consumes late todo merge metadata and turn from caller options', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plan-todo-queued-input-')), path = join(home, 'session.jsonl');
  const sessionId = 'original-session', events = new JsonlSessionEventStore({ path });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const sink = new RuntimeEntityStore(), observation = new RuntimeObservation({ projectId: home, sessionId }, sink);
  const entered = deferred(), release = deferred(); let gate = false;
  const nativeRecord = writer.recordSessionEvent.bind(writer);
  const heldRecord = async (...args: Parameters<typeof writer.recordSessionEvent>) => {
    if (gate) { gate = false; entered.resolve(); await release.promise; }
    return nativeRecord(...args);
  };
  const transcript = new Proxy(writer, { get(target, key) {
    if (key === 'recordSessionEvent') return heldRecord;
    const value = Reflect.get(target, key); return typeof value === 'function' ? value.bind(target) : value;
  } });
  const handle = createNativePlanTodoRuntime({ sessionId, transcript, projections, observation }).forSession(sessionId);
  let first: Promise<unknown> | undefined, pending: Promise<unknown> | undefined;
  try {
    await events.append(sessionId, 'seed-turn', { type: 'turn_started' });
    await handle.writeTodos([{ id: 'retained', content: 'Retained work', status: 'pending' }], { turnId: 'seed-turn' });
    gate = true; first = handle.writeTodos([{ id: 'retained', content: 'Retained work', status: 'pending' }], { turnId: 'seed-turn' });
    await entered.promise;
    const before = await readFile(path), todos: PilotDeckTodoUpdate[] = [{ id: 'admitted', content: 'Admitted work', status: 'pending' }];
    const options = { turnId: 'admitted-turn', merge: false, markdown: 'Admitted markdown', reason: 'Admitted reason' };
    pending = handle.writeTodos(todos, options);
    todos[0]!.id = 'late'; todos[0]!.content = 'Late work'; todos[0]!.status = 'completed';
    options.turnId = 'seed-turn'; options.merge = true; options.markdown = 'Late markdown'; options.reason = 'Late reason';
    assert.deepEqual(await readFile(path), before);
    release.resolve(); await first;
    const result = await pending;
    assert.deepEqual(result, [{ id: 'retained', content: 'Retained work', status: 'pending' },
      { id: 'late', content: 'Late work', status: 'completed' }]);
    const stored = (await events.read()).entries.filter(entry => entry.type === 'plan_todo_written');
    assert.equal(stored.length, 3);
    const written = stored[2]!;
    assert.equal(written.turnId, 'seed-turn');
    assert.equal(written.merge, true); assert.equal(written.markdown, 'Late markdown'); assert.equal(written.reason, 'Late reason');
    assert.deepEqual(written.todos, result);
    assert.deepEqual(handle.getSnapshot().todos, result);
    const records = sink.query({ projectId: home, sessionId }).records;
    assert.equal(records.length, 3);
    const cold = new JsonlSessionEventStore({ path });
    const coldProjections = new SessionProjectionDriver({ entries: (await cold.read()).entries, registry: createDefaultSessionProjectionRegistry() });
    try {
      const restored = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections: coldProjections }).forSession(sessionId);
      assert.deepEqual(restored.getSnapshot(), handle.getSnapshot());
      const current = handle.getSnapshot(); const control = await handle.writeTodos([{ id: 'control', content: 'Control', status: 'pending' }], { turnId: 'seed-turn', merge: false });
      assert.deepEqual(control, [{ id: 'control', content: 'Control', status: 'pending' }]);
      assert.notDeepEqual(current.todos, control);
    } finally { coldProjections.dispose(); await cold.close(); }
    t.diagnostic(JSON.stringify({ boundary: 'Original native runtime mutationTail behind held borrowed writer forwarding to original JSONL',
      lateFields: ['todos.id', 'todos.content', 'todos.status', 'turnId', 'merge', 'markdown', 'reason'],
      committedTurn: written.turnId, coldMatches: true, observations: records.length, controlReplaces: true, replayEffects: 0 }));
  } finally {
    release.resolve(); await Promise.allSettled([first, pending]); projections.dispose(); await writer.close(); await events.close();
  }
});
