import assert from 'node:assert/strict';
import test from 'node:test';
import { createGatewayConnectionCache } from '../../ui/server/services/gatewayConnectionCache.js';

function gateway() {
  const handlers = [];
  return { onDisconnect(callback) { handlers.push(callback); }, disconnect(error) { for (const callback of handlers) callback(error); } };
}

for (const observer of ['onInvalidated', 'onDisconnected']) test(`Connection cache ${observer} throw cannot prevent original disconnect and reconnect`, async () => {
  const first = gateway(); const second = gateway(); const tasks = new Map(); const calls = [];
  let count = 0; const reason = new Error('original disconnect'); const observerError = new Error('observer');
  const cache = createGatewayConnectionCache({
    connect: async () => ++count === 1 ? first : second,
    onInvalidated(value) { calls.push(['invalidated', value]); if (observer === 'onInvalidated') throw observerError; },
    onDisconnected(error, value) { calls.push(['disconnected', error, value]); if (observer === 'onDisconnected') throw observerError; },
    shouldReconnect: () => true,
    setTimeoutFn(callback, delay) { const id = {}; tasks.set(id, { callback, delay }); return id; },
    clearTimeoutFn(id) { tasks.delete(id); },
  });
  assert.equal(await cache.get(), first);
  assert.doesNotThrow(() => first.disconnect(reason));
  assert.equal(cache.current(), null);
  assert.deepEqual(calls, [['invalidated', first], ['disconnected', reason, first]]);
  assert.equal(tasks.size, 1);
  const [id, task] = [...tasks][0]; tasks.delete(id); assert.equal(task.delay, 1000); task.callback();
  assert.equal(await cache.get(), second); assert.equal(count, 2);
  first.disconnect(reason); assert.equal(cache.current(), second); assert.equal(tasks.size, 0);
});

test('Connection cache explicit invalidation retains return value and replacement despite observer failure', async () => {
  const first = gateway(); const second = gateway(); let count = 0;
  const cache = createGatewayConnectionCache({ connect: async () => ++count === 1 ? first : second, onInvalidated() { throw false; } });
  assert.equal(await cache.get(), first);
  assert.equal(cache.invalidate(first), true);
  assert.equal(await cache.get(), second);
  assert.equal(cache.invalidate(first), false); assert.equal(cache.current(), second);
});

test('Connection cache reentrant replacement coalesces without an extra reconnect timer', async () => {
  const first = gateway(); const second = gateway(); let count = 0; let replacement; let timers = 0;
  const cache = createGatewayConnectionCache({
    connect: async () => ++count === 1 ? first : second,
    onInvalidated() { replacement = cache.get(); },
    shouldReconnect: () => true,
    setTimeoutFn() { timers++; return {}; },
  });
  assert.equal(await cache.get(), first); first.disconnect(new Error('disconnect'));
  assert.equal(await replacement, second); assert.equal(await cache.get(), second); assert.equal(timers, 0); assert.equal(count, 2);
});

test('Connection cache retains original connect rejection and bounded retry with a healthy observer', async () => {
  const failure = new Error('connect'); let count = 0; const tasks = []; const current = gateway();
  const cache = createGatewayConnectionCache({ connect: async () => { if (++count === 1) throw failure; return current; }, shouldReconnect: () => true,
    setTimeoutFn(callback, delay) { tasks.push({ callback, delay }); return {}; }, clearTimeoutFn() {} });
  await assert.rejects(cache.get(), error => error === failure); assert.equal(tasks.length, 1); assert.equal(tasks[0].delay, 1000);
  tasks[0].callback(); assert.equal(await cache.get(), current); assert.equal(count, 2);
});

test('Connection cache preserves exact connected setup failure without letting retired close invalidate replacement', async () => {
  const first = gateway(); const second = gateway(); let count = 0; const observed = [];
  const cache = createGatewayConnectionCache({
    connect: async () => ++count === 1 ? first : second,
    onConnected(value) { observed.push(value); if (value === first) throw false; },
  });
  await assert.rejects(cache.get(), error => error === false);
  assert.equal(cache.current(), null); assert.equal(count, 1);
  assert.equal(await cache.get(), second); assert.equal(count, 2);
  first.disconnect(new Error('original close')); assert.equal(cache.current(), second);
  assert.equal(await cache.get(), second); assert.equal(count, 2);
  assert.deepEqual(observed, [first, second]);
});

test('Connection cache observes synchronous disconnect inside connected callback and schedules replacement', async () => {
  const first = gateway(); const second = gateway(); const reason = new Error('closed during connected');
  const observed = []; const tasks = []; let count = 0;
  const cache = createGatewayConnectionCache({
    connect: async () => ++count === 1 ? first : second,
    onConnected(value) { if (value === first) first.disconnect(reason); },
    onDisconnected(error, value) { observed.push([error, value]); },
    shouldReconnect: () => true,
    setTimeoutFn(callback, delay) { tasks.push({ callback, delay }); return {}; }, clearTimeoutFn() {},
  });
  assert.equal(await cache.get(), first);
  assert.equal(cache.current(), null, 'closed gateway must not remain cached');
  assert.deepEqual(observed, [[reason, first]]); assert.equal(tasks.length, 1);
  assert.equal(tasks[0].delay, 1000); tasks[0].callback();
  assert.equal(await cache.get(), second); assert.equal(count, 2);
});

test('Connection cache skips connected publication when disconnect subscription reports already closed', async () => {
  const reason = new Error('already closed'), first = { onDisconnect(handler) { handler(reason); } };
  const second = gateway(); const published = []; const disconnected = []; let count = 0;
  const cache = createGatewayConnectionCache({ connect: async () => ++count === 1 ? first : second,
    onConnected(value) { published.push(value); }, onDisconnected(error, value) { disconnected.push([error, value]); } });
  assert.equal(await cache.get(), first);
  assert.equal(cache.current(), null); assert.deepEqual(disconnected, [[reason, first]]);
  assert.deepEqual(published, [], 'already closed connection is not published as connected');
  assert.equal(await cache.get(), second); assert.deepEqual(published, [second]);
});
