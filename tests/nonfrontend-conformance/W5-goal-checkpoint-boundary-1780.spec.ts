import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { GOAL_PROJECTION_NAME } from '../../src/goal/projection/GoalProjection.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import type { AgentTranscriptEntry } from '../../src/session/transcript/TranscriptEntry.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

async function fixture() {
  const home = await mkdtemp(join(root!, 'goal-checkpoint-')), path = join(home, 'session.jsonl');
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const runtime = createNativeGoalRuntime({ sessionId: 'original-session', transcript: writer, projections });
  const goal = runtime.forSession('original-session');
  try {
    await events.append('original-session', 'original-turn', { type: 'turn_started' });
    await goal.create('Original objective', { id: 'original-goal', maxGoalRounds: 3, turnId: 'original-turn' });
    const first = projections.checkpoint();
    await goal.update({ action: 'block', expectedRevision: 1, blockedReason: 'Original dependency', turnId: 'original-turn' });
    return { path, entries: (await events.read()).entries, first, final: projections.checkpoint(), expected: goal.getSnapshot() };
  } finally { projections.dispose(); await writer.close(); await events.close(); }
}

test('W5 1780 native goal checkpoint v1 resumes original sequence while other versions replay original committed history', async () => {
  const seed = await fixture(), bytes = await readFile(seed.path), mtime = (await stat(seed.path)).mtimeMs;
  const cold = new JsonlSessionEventStore({ path: seed.path });
  const entries = (await cold.read()).entries;
  try {
    for (const version of [1, 0, 2, 999]) {
      const checkpoint = structuredClone(seed.first);
      checkpoint[GOAL_PROJECTION_NAME]!.version = version;
      if (version !== 1) checkpoint[GOAL_PROJECTION_NAME]!.state = { revision: 999, goal: { phase: 'future-invalid' } };
      const errors: unknown[] = [];
      const driver = new SessionProjectionDriver({ entries, registry: createDefaultSessionProjectionRegistry(), checkpoint,
        onError(error) { errors.push(error); } });
      try {
        const runtime = createNativeGoalRuntime({ sessionId: 'original-session', transcript: new JsonlTranscriptWriter({ path: seed.path, eventStore: cold }), projections: driver });
        const goal = runtime.forSession('original-session');
        assert.deepEqual(goal.getSnapshot(), seed.expected);
        assert.equal(goal.getSnapshot().goal?.id, 'original-goal');
        assert.equal(driver.checkpoint()[GOAL_PROJECTION_NAME]?.version, 1);
        assert.deepEqual(errors, []);
        assert.throws(() => runtime.forSession('foreign-session'), /belongs to/);
      } finally { driver.dispose(); }
    }
    assert.ok((await readFile(seed.path)).equals(bytes)); assert.equal((await stat(seed.path)).mtimeMs, mtime);
  } finally { await cold.close(); }
});

test('W5 1780 invalid native goal checkpoint falls back and rejected replay leaves admitted projection unchanged', async () => {
  const seed = await fixture(), bytes = await readFile(seed.path), mtime = (await stat(seed.path)).mtimeMs;
  const invalid = [
    { revision: -1, goal: null },
    { revision: 3, goal: seed.expected.goal },
    ...[{ id: '' }, { objective: '' }, { phase: 'future' }, { phase: 'blocked', blockedReason: '' },
      { maxGoalRounds: 0 }, { blockedReason: 7 }].map(change => ({ revision: 2, goal: { ...seed.expected.goal, ...change } })),
  ];
  for (const state of invalid) {
    const checkpoint = structuredClone(seed.final), errors: unknown[] = [];
    checkpoint[GOAL_PROJECTION_NAME]!.state = state;
    const driver = new SessionProjectionDriver({ entries: seed.entries, registry: createDefaultSessionProjectionRegistry(), checkpoint,
      onError(error, name) { assert.equal(name, GOAL_PROJECTION_NAME); errors.push(error); } });
    try {
      assert.deepEqual(driver.stateOf(GOAL_PROJECTION_NAME), seed.expected);
      assert.equal(errors.length, 1); assert.ok(errors[0] instanceof TypeError);
      const before = driver.snapshot(), original = seed.entries.find(entry => entry.type === 'goal_changed')!;
      for (const change of [{ revision: 9 }, { goal: { ...seed.expected.goal, phase: 'future' }, revision: 1 }]) {
        const malformed = { ...original, ...change } as unknown as AgentTranscriptEntry;
        assert.throws(() => driver.hydrate([malformed]), TypeError);
        assert.deepEqual(driver.snapshot(), before);
      }
    } finally { driver.dispose(); }
  }
  assert.ok((await readFile(seed.path)).equals(bytes)); assert.equal((await stat(seed.path)).mtimeMs, mtime);
});
