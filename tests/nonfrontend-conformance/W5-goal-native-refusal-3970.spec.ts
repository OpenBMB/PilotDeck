import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 3970 native goal invalid projection commit and closed borrowed writer refuse without durable or observed mutation', async () => {
  const home = await mkdtemp(join(root!, 'goal-native-refusal-')), path = join(home, 'session.jsonl');
  const sessionId = 'original-session', turnId = 'original-turn';
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const sink = new RuntimeEntityStore(), observation = new RuntimeObservation({ projectId: home, sessionId }, sink);
  const runtime = createNativeGoalRuntime({ sessionId, transcript: writer, projections, observation });
  const goal = runtime.forSession(sessionId);
  const capture = async () => ({ bytes: await readFile(path), mtime: (await stat(path)).mtimeMs,
    snapshot: goal.getSnapshot(), records: sink.query({ projectId: home, sessionId }).records });
  try {
    await events.append(sessionId, turnId, { type: 'turn_started' });
    await goal.create('Original native goal', { id: 'original-goal', turnId });
    const original = await capture();
    await assert.rejects(goal.update({ action: 'block', expectedRevision: 1, turnId }), /Blocked goals require a reason/);
    assert.deepEqual(await capture(), original);
    const invalid = goal.update({ action: 'block', expectedRevision: 1, turnId });
    const rejected = assert.rejects(invalid, /Blocked goals require a reason/);
    const successor = goal.update({ action: 'pause', expectedRevision: 1, turnId });
    await rejected;
    assert.equal((await successor)?.revision, 2);
    assert.equal(goal.getSnapshot().goal?.phase, 'paused');
    assert.deepEqual((await events.read()).entries.map(entry => entry.type), ['turn_started', 'goal_changed', 'goal_changed']);
    const records = sink.query({ projectId: home, sessionId }).records;
    assert.equal(records.length, 2);
    assert.deepEqual(records.map(record => record.data.entityChange).map(change => (change as { afterRevision: number }).afterRevision), [1, 2]);
    await writer.close();
    const closed = await capture();
    const failures = await Promise.all([
      goal.update({ action: 'resume', expectedRevision: 2, turnId }),
      goal.update({ action: 'clear', expectedRevision: 2, turnId }),
    ].map(promise => promise.then(() => assert.fail('Closed original writer must refuse'), error => error)));
    assert.ok(failures.every(error => error instanceof Error && /writer is closed; append was not persisted/.test(error.message)));
    assert.deepEqual(await capture(), closed);
    assert.equal(runtime.forSession(sessionId), goal);
    assert.throws(() => runtime.forSession('foreign-session'), /belongs to/);
    const cold = new JsonlSessionEventStore({ path });
    const coldProjections = new SessionProjectionDriver({ entries: (await cold.read()).entries, registry: createDefaultSessionProjectionRegistry() });
    const coldWriter = new JsonlTranscriptWriter({ path, eventStore: cold });
    try {
      const restored = createNativeGoalRuntime({ sessionId, transcript: coldWriter, projections: coldProjections }).forSession(sessionId);
      assert.deepEqual(restored.getSnapshot(), closed.snapshot);
      assert.deepEqual(await capture(), closed);
    } finally { coldProjections.dispose(); await coldWriter.close(); await cold.close(); }
  } finally { projections.dispose(); await writer.close(); await events.close(); }
});
