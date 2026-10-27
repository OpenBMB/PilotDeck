import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 4100 native plan todo invalid turn and closed borrowed writer preserve committed log snapshot and observation', async () => {
  const home = await mkdtemp(join(root!, 'plan-todo-refusal-')), path = join(home, 'session.jsonl');
  const sessionId = 'original-session', turnId = 'turn';
  const events = new JsonlSessionEventStore({ path }), writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const sink = new RuntimeEntityStore(), observation = new RuntimeObservation({ projectId: home, sessionId }, sink);
  const runtime = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections, observation });
  const handle = runtime.forSession(sessionId);
  const capture = async () => ({ bytes: await readFile(path), mtime: (await stat(path)).mtimeMs,
    snapshot: handle.getSnapshot(), records: sink.query({ projectId: home, sessionId }).records });
  try {
    await events.append(sessionId, turnId, { type: 'turn_started' });
    await handle.markPlanApproved('Original plan', { turnId });
    const initial = await capture();
    await assert.rejects(handle.markPlanApproved('Invalid replacement', { turnId: ' ' }), /requires a turn id/);
    assert.deepEqual(await capture(), initial);
    const rejected = assert.rejects(handle.writeTodos([], { turnId: '' }), /requires a turn id/);
    const next = handle.writeTodos([{ id: 'work', content: 'Original work', status: 'in_progress' }], { turnId });
    await rejected; assert.equal((await next)[0].id, 'work');
    const beforeClose = await capture(); assert.equal(beforeClose.snapshot.todoDiagnostics.writeCount, 1);
    assert.equal(beforeClose.records.length, 2);
    assert.deepEqual((await events.read()).entries.map(entry => entry.type), ['turn_started', 'plan_todo_plan_changed', 'plan_todo_written']);
    await writer.close();
    const failures = await Promise.all([
      handle.markToolProgressChanged('write_file', { turnId }),
      handle.markPlanApproved('Late plan', { turnId }),
      handle.writeTodos([{ id: 'late', content: 'Late work', status: 'pending' }], { turnId }),
    ].map(p => p.then(() => assert.fail('Closed borrowed writer must refuse'), error => error)));
    assert.ok(failures.every(error => error instanceof Error && /writer is closed; append was not persisted/.test(error.message)));
    assert.deepEqual(await capture(), beforeClose); assert.equal(runtime.forSession(sessionId), handle);
    assert.throws(() => runtime.forSession('foreign'), /belongs to/);
    const cold = new JsonlSessionEventStore({ path });
    const coldProjections = new SessionProjectionDriver({ entries: (await cold.read()).entries, registry: createDefaultSessionProjectionRegistry() });
    try {
      const restored = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections: coldProjections }).forSession(sessionId);
      assert.deepEqual(restored.getSnapshot(), beforeClose.snapshot);
      assert.deepEqual(await capture(), beforeClose);
    } finally { coldProjections.dispose(); await cold.close(); }
  } finally { projections.dispose(); await writer.close(); await events.close(); }
});
