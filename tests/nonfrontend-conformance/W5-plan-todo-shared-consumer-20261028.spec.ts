import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const cut of ['success', 'before-write', 'after-write'] as const) {
  test(`W5 shared PlanTodo consumers serialize merge and cold recovery at ${cut}`, async t => {
    const root = process.env.W5_ARTIFACT_ROOT;
    assert.ok(root);
    const home = await mkdtemp(join(root, 'plan-todo-shared-'));
    const path = join(home, 'session.jsonl');
    const sessionId = 'original-session';
    const turnId = 'original-turn';
    const events = new JsonlSessionEventStore({ path });
    const writer = new JsonlTranscriptWriter({ path, eventStore: events });
    const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
    const entered = deferred();
    const release = deferred();
    const original = writer.recordSessionEvent.bind(writer);
    let attempts = 0;
    const transcript = new Proxy(writer, { get(target, key) {
      if (key === 'recordSessionEvent') return async (...args: Parameters<typeof original>) => {
        attempts++;
        if (attempts !== 1) return original(...args);
        entered.resolve();
        await release.promise;
        if (cut === 'before-write') throw false;
        const receipt = await original(...args);
        if (cut === 'after-write') throw false;
        return receipt;
      };
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    } });
    const runtime = createNativePlanTodoRuntime({ sessionId, transcript, projections });
    const firstConsumer = runtime.forSession(sessionId);
    const secondConsumer = runtime.forSession(sessionId);
    const pending: Promise<unknown>[] = [];
    try {
      assert.equal(firstConsumer, secondConsumer);
      await events.append(sessionId, turnId, { type: 'turn_started' });
      const before = await readFile(path);
      const first = firstConsumer.writeTodos([{ id: 'first', content: 'First', status: 'pending' }], { turnId, merge: true });
      const firstResult = first.then(() => ({ rejected: false, reason: undefined as unknown }),
        error => ({ rejected: true, reason: error as unknown }));
      pending.push(firstResult);
      await entered.promise;
      let secondSettled = false;
      const second = secondConsumer.writeTodos([{ id: 'second', content: 'Second', status: 'pending' }], { turnId, merge: true });
      pending.push(second);
      void second.then(() => { secondSettled = true; }, () => { secondSettled = true; });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(attempts, 1);
      assert.equal(secondSettled, false);
      assert.deepEqual(firstConsumer.getSnapshot().todos, []);
      assert.ok((await readFile(path)).equals(before));
      release.resolve();
      assert.deepEqual(await firstResult, cut === 'success'
        ? { rejected: false, reason: undefined } : { rejected: true, reason: false });
      const result = await second;
      const expectedIds = cut === 'before-write' ? ['second'] : ['first', 'second'];
      assert.deepEqual(result.map(todo => todo.id), expectedIds);
      assert.equal(attempts, 2, 'Failed original must never be automatically replayed');
      const entries = (await events.read()).entries;
      const writes = entries.filter(entry => entry.type === 'plan_todo_written');
      assert.equal(writes.length, cut === 'before-write' ? 1 : 2);
      assert.deepEqual(writes.map(entry => entry.todos.map(todo => todo.id)),
        cut === 'before-write' ? [['second']] : [['first'], ['first', 'second']]);
      assert.ok(writes.every(entry => entry.sessionId === sessionId && entry.turnId === turnId && entry.merge));
      assert.ok(writes.every((entry, index) => index === 0 || entry.sequence > writes[index - 1]!.sequence));
      const committedBytes = await readFile(path);
      await writer.close();
      await events.close();
      const cold = new JsonlSessionEventStore({ path });
      const coldEntries = (await cold.read()).entries;
      const coldProjection = new SessionProjectionDriver({ entries: coldEntries, registry: createDefaultSessionProjectionRegistry() });
      try {
        const restored = createNativePlanTodoRuntime({ sessionId, projections: coldProjection,
          transcript: new Proxy(writer, { get(target, key) {
            if (key === 'recordSessionEvent') return () => assert.fail('Cold read must not write');
            return Reflect.get(target, key);
          } }),
        }).forSession(sessionId);
        assert.deepEqual(coldEntries, entries);
        assert.deepEqual(restored.getSnapshot(), secondConsumer.getSnapshot());
        assert.ok((await readFile(path)).equals(committedBytes));
      } finally { coldProjection.dispose(); await cold.close(); }
      t.diagnostic(JSON.stringify({ cut, attempts, sequences: writes.map(entry => entry.sequence),
        writerAcknowledgementUnknown: cut === 'after-write', coldReadWrites: 0, independentRuntimeSerializationProved: false }));
    } finally {
      release.resolve();
      await Promise.allSettled(pending);
      projections.dispose();
      await writer.close();
      await events.close();
    }
  });
}
