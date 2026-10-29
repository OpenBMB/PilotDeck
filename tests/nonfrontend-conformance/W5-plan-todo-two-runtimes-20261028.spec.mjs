import assert from 'node:assert/strict';
import {mkdtemp, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {createNativePlanTodoRuntime} from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import {JsonlSessionEventStore} from '../../src/session/events/JsonlSessionEventStore.js';
import {createDefaultSessionProjectionRegistry} from '../../src/session/projection/BuiltinSessionProjections.js';
import {SessionProjectionDriver} from '../../src/session/projection/SessionProjectionDriver.js';
import {JsonlTranscriptWriter} from '../../src/session/transcript/JsonlTranscriptWriter.js';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

test('W5 characterizes independent PlanTodo runtime merge ownership over one native writer', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'two-runtimes-'));
  const path = join(home, 'session.jsonl');
  const sessionId = 'original-session';
  const turnId = 'original-turn';
  const events = new JsonlSessionEventStore({path});
  const writer = new JsonlTranscriptWriter({path, eventStore: events});
  const projections = new SessionProjectionDriver({runtime: events,
    registry: createDefaultSessionProjectionRegistry()});
  const entered = deferred();
  const release = deferred();
  const record = writer.recordSessionEvent.bind(writer);
  let attempts = 0;
  const transcript = new Proxy(writer, {get(target, key) {
    if (key === 'recordSessionEvent') return async (...args) => {
      attempts++;
      if (attempts === 1) {
        entered.resolve();
        await release.promise;
      }
      return record(...args);
    };
    const value = Reflect.get(target, key);
    return typeof value === 'function' ? value.bind(target) : value;
  }});
  const first = createNativePlanTodoRuntime({sessionId, transcript, projections}).forSession(sessionId);
  const second = createNativePlanTodoRuntime({sessionId, transcript, projections}).forSession(sessionId);
  const pending = [];
  try {
    assert.notEqual(first, second);
    await events.append(sessionId, turnId, {type: 'turn_started'});
    const firstWrite = first.writeTodos([{id: 'first', content: 'First', status: 'pending'}], {turnId, merge: true});
    pending.push(firstWrite);
    await entered.promise;
    const secondWrite = second.writeTodos([{id: 'second', content: 'Second', status: 'pending'}], {turnId, merge: true});
    pending.push(secondWrite);
    assert.deepEqual((await secondWrite).map(todo => todo.id), ['second']);
    assert.equal(attempts, 2, 'The second runtime bypasses the first runtime mutationTail');
    assert.deepEqual(second.getSnapshot().todos.map(todo => todo.id), ['second']);
    release.resolve();
    assert.deepEqual((await firstWrite).map(todo => todo.id), ['first']);
    const entries = (await events.read()).entries;
    const writes = entries.filter(entry => entry.type === 'plan_todo_written');
    assert.deepEqual(writes.map(entry => entry.todos.map(todo => todo.id)), [['second'], ['first']]);
    assert.ok(writes.every(entry => entry.merge && entry.sessionId === sessionId && entry.turnId === turnId));
    assert.ok(writes[1].sequence > writes[0].sequence);
    assert.deepEqual(first.getSnapshot().todos.map(todo => todo.id), ['first']);
    assert.deepEqual(second.getSnapshot(), first.getSnapshot());
    const committedBytes = await readFile(path);
    await writer.close();
    await events.close();
    const cold = new JsonlSessionEventStore({path});
    const coldEntries = (await cold.read()).entries;
    const coldProjection = new SessionProjectionDriver({entries: coldEntries,
      registry: createDefaultSessionProjectionRegistry()});
    try {
      const restored = createNativePlanTodoRuntime({sessionId, projections: coldProjection,
        transcript: new Proxy(writer, {get(target, key) {
          if (key === 'recordSessionEvent') return () => assert.fail('Cold read must not write');
          return Reflect.get(target, key);
        }}),
      }).forSession(sessionId);
      assert.deepEqual(restored.getSnapshot().todos.map(todo => todo.id), ['first']);
      assert.deepEqual(coldEntries, entries);
      assert.ok((await readFile(path)).equals(committedBytes));
      t.diagnostic(JSON.stringify({classification: 'CHARACTERIZED_LOST_MERGE_NOT_CONFORMANCE_PASS',
        attempts, sameWriter: true, sameProjection: true, independentRuntimes: 2,
        durableWriteOrder: writes.map(entry => entry.todos.map(todo => todo.id)),
        finalIds: ['first'], coldIds: ['first'], droppedPreviouslyCommittedId: 'second',
        automaticReplay: false, originalCandidateOnly: true}));
    } finally {
      coldProjection.dispose();
      await cold.close();
    }
  } finally {
    release.resolve();
    await Promise.allSettled(pending);
    projections.dispose();
    await writer.close();
    await events.close();
  }
});
