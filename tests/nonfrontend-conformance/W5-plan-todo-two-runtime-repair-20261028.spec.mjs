import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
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

for (const cut of ['success', 'before-write', 'after-write']) {
  test(`W5 independent PlanTodo runtimes preserve merged writes at ${cut}`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plan-todo-repair-'));
    const file = join(home, 'session.jsonl'), sessionId = 'original-session', turnId = 'original-turn';
    const events = new JsonlSessionEventStore({path: file});
    const writer = new JsonlTranscriptWriter({path: file, eventStore: events});
    const projections = new SessionProjectionDriver({runtime: events,
      registry: createDefaultSessionProjectionRegistry()});
    const entered = deferred(), release = deferred();
    const record = writer.recordSessionEvent.bind(writer);
    const reason = Object.freeze({cut, originalRefusal: true});
    let attempts = 0;
    const transcript = new Proxy(writer, {get(target, key) {
      if (key === 'recordSessionEvent') return async (...args) => {
        attempts++;
        if (attempts === 1) {
          entered.resolve();
          await release.promise;
          if (cut === 'before-write') throw reason;
          const result = await record(...args);
          if (cut === 'after-write') throw reason;
          return result;
        }
        return record(...args);
      };
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    }});
    const first = createNativePlanTodoRuntime({sessionId, transcript, projections}).forSession(sessionId);
    const second = createNativePlanTodoRuntime({sessionId, transcript, projections}).forSession(sessionId);
    const pending = [];
    const observation = {cut, independentRuntimes: 2, sameProjection: true, sameWriter: true};
    try {
      assert.notEqual(first, second);
      await events.append(sessionId, turnId, {type: 'turn_started'});
      const before = await readFile(file);
      const firstWrite = first.writeTodos([{id: 'first', content: 'First', status: 'pending'}], {turnId, merge: true});
      const firstResult = firstWrite.then(() => ({rejected: false}), error => ({rejected: true, reason: error}));
      pending.push(firstResult);
      await entered.promise;
      let secondSettled = false;
      const secondWrite = second.writeTodos([{id: 'second', content: 'Second', status: 'pending'}], {turnId, merge: true});
      pending.push(secondWrite);
      void secondWrite.then(() => { secondSettled = true; }, () => { secondSettled = true; });
      await new Promise(resolve => setImmediate(resolve));
      observation.held = {attempts, secondSettled, bytesUnchanged: (await readFile(file)).equals(before),
        ids: second.getSnapshot().todos.map(todo => todo.id)};
      await writeFile(join(home, 'observation.json'), JSON.stringify(observation, null, 2));
      assert.deepEqual(observation.held, {attempts: 1, secondSettled: false, bytesUnchanged: true, ids: []});
      release.resolve();
      const firstOutcome = await firstResult;
      assert.equal(firstOutcome.rejected, cut !== 'success');
      if (cut !== 'success') assert.equal(firstOutcome.reason, reason);
      const expectedIds = cut === 'before-write' ? ['second'] : ['first', 'second'];
      assert.deepEqual((await secondWrite).map(todo => todo.id), expectedIds);
      assert.equal(attempts, 2);
      const entries = (await events.read()).entries;
      const writes = entries.filter(entry => entry.type === 'plan_todo_written');
      const expectedWrites = cut === 'before-write' ? [['second']] : [['first'], ['first', 'second']];
      assert.deepEqual(writes.map(entry => entry.todos.map(todo => todo.id)), expectedWrites);
      assert.ok(writes.every(entry => entry.merge && entry.sessionId === sessionId && entry.turnId === turnId));
      assert.ok(writes.every((entry, index) => index === 0 || entry.sequence > writes[index - 1].sequence));
      assert.deepEqual(first.getSnapshot().todos.map(todo => todo.id), expectedIds);
      assert.deepEqual(second.getSnapshot(), first.getSnapshot());
      const committed = await readFile(file);
      await writer.close();
      await events.close();
      const cold = new JsonlSessionEventStore({path: file});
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
        assert.deepEqual(restored.getSnapshot().todos.map(todo => todo.id), expectedIds);
        assert.deepEqual(coldEntries, entries);
        assert.ok((await readFile(file)).equals(committed));
        Object.assign(observation, {attempts, firstRejected: firstOutcome.rejected,
          originalReasonPreserved: cut === 'success' ? null : firstOutcome.reason === reason,
          durableWriteOrder: expectedWrites, finalIds: expectedIds, coldIds: expectedIds,
          coldBytesUnchanged: true, automaticReplay: false, complete: true});
        await writeFile(join(home, 'observation.json'), JSON.stringify(observation, null, 2));
      } finally { coldProjection.dispose(); await cold.close(); }
    } finally {
      release.resolve();
      await Promise.allSettled(pending);
      projections.dispose();
      await writer.close();
      await events.close();
    }
  });
}
