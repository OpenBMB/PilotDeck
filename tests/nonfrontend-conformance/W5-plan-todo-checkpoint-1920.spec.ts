import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { PLAN_TODO_PROJECTION_NAME } from '../../src/plan-todo/projection/PlanTodoProjection.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

async function fixture() {
  const home = await mkdtemp(join(root!, 'plan-todo-checkpoint-')), path = join(home, 'session.jsonl');
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const runtime = createNativePlanTodoRuntime({ sessionId: 'original-session', transcript: writer, projections });
  const handle = runtime.forSession('original-session');
  try {
    await events.append('original-session', 'original-turn', { type: 'turn_started' });
    await handle.markPlanApproved('Original plan', { turnId: 'original-turn' });
    await handle.writeTodos([{ id: 'original-todo', content: 'Original task', status: 'in_progress' }], { turnId: 'original-turn' });
    const first = projections.checkpoint();
    await handle.markToolProgressChanged('write_file', { turnId: 'original-turn' });
    return { path, entries: (await events.read()).entries, first, final: projections.checkpoint(), expected: handle.getSnapshot() };
  } finally { projections.dispose(); await writer.close(); await events.close(); }
}

test('W5 1920 native plan todo checkpoint version boundary replays original committed progress without rewriting transcript', async () => {
  const seed = await fixture(), bytes = await readFile(seed.path), mtime = (await stat(seed.path)).mtimeMs;
  for (const version of [1, 0, 2, 999]) {
    const checkpoint = structuredClone(seed.first), errors: unknown[] = [];
    checkpoint[PLAN_TODO_PROJECTION_NAME]!.version = version;
    if (version !== 1) checkpoint[PLAN_TODO_PROJECTION_NAME]!.state = { requiresInitialization: 'invalid' };
    const driver = new SessionProjectionDriver({ entries: seed.entries, registry: createDefaultSessionProjectionRegistry(), checkpoint,
      onError(error) { errors.push(error); } });
    try {
      assert.deepEqual(driver.stateOf(PLAN_TODO_PROJECTION_NAME), seed.expected);
      assert.equal(seed.expected.toolCallsSinceLastTodoWrite, 1); assert.equal(seed.expected.todos[0]?.id, 'original-todo');
      assert.equal(driver.checkpoint()[PLAN_TODO_PROJECTION_NAME]?.version, 1); assert.deepEqual(errors, []);
    } finally { driver.dispose(); }
  }
  assert.ok((await readFile(seed.path)).equals(bytes)); assert.equal((await stat(seed.path)).mtimeMs, mtime);
});

test('W5 1920 native plan todo invalid v1 checkpoint falls back to original history and returns independent snapshots', async () => {
  const seed = await fixture(), bytes = await readFile(seed.path), mtime = (await stat(seed.path)).mtimeMs;
  const original = structuredClone(seed.final[PLAN_TODO_PROJECTION_NAME]!.state) as Record<string, unknown>;
  const invalid = [null, [], ...[
    { requiresInitialization: 'false' }, { toolCallsSinceLastTodoWrite: -1 }, { toolCallsSinceLastTodoWrite: 0.5 },
    { todos: null }, { activeTodos: null }, { todoHistory: null }, { todoDiagnostics: null },
    { todoHistory: [null] }, { todoHistory: [{ mode: 'future', todos: [] }] },
  ].map(change => ({ ...original, ...change }))];
  for (const state of invalid) {
    const checkpoint = structuredClone(seed.final), errors: unknown[] = [];
    checkpoint[PLAN_TODO_PROJECTION_NAME]!.state = state;
    const driver = new SessionProjectionDriver({ entries: seed.entries, registry: createDefaultSessionProjectionRegistry(), checkpoint,
      onError(error, name) { assert.equal(name, PLAN_TODO_PROJECTION_NAME); errors.push(error); } });
    try {
      assert.deepEqual(driver.stateOf(PLAN_TODO_PROJECTION_NAME), seed.expected);
      assert.equal(errors.length, 1); assert.ok(errors[0] instanceof TypeError);
      const copy = driver.stateOf<typeof seed.expected>(PLAN_TODO_PROJECTION_NAME)!;
      copy.todos[0]!.content = 'caller mutation'; copy.todoHistory.length = 0; copy.todoDiagnostics.writeCount = 999;
      assert.deepEqual(driver.stateOf(PLAN_TODO_PROJECTION_NAME), seed.expected);
    } finally { driver.dispose(); }
  }
  assert.ok((await readFile(seed.path)).equals(bytes)); assert.equal((await stat(seed.path)).mtimeMs, mtime);
});
