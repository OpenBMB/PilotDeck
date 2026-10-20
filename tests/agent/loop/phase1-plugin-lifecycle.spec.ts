import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin, LoopPluginInstance } from "../../../src/agent/loop/plugins/protocol.js";

const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };

test("a plugin runtime admits initialization only once", async () => {
  let creates = 0;
  let disposes = 0;
  const runtime = createRuntime(() => { creates++; return { dispose: () => { disposes++; } }; });
  await runtime.initialize(input);
  await assert.rejects(runtime.initialize(input), /initializ/i);
  assert.equal(creates, 1);
  await runtime.dispose();
  await runtime.dispose();
  assert.equal(disposes, 1);
});

test("concurrent initialization is rejected before a second create", async () => {
  const pending = deferred<LoopPluginInstance>();
  let creates = 0;
  const runtime = createRuntime(() => { creates++; return pending.promise; });
  const first = runtime.initialize(input);
  await assert.rejects(runtime.initialize(input), /initializ/i);
  pending.resolve({});
  await first;
  assert.equal(creates, 1);
  await runtime.dispose();
});

test("failed initialization cannot retry over partially created bindings", async () => {
  let creates = 0;
  const runtime = createRuntime(() => { creates++; throw new Error("create failed"); });
  await assert.rejects(runtime.initialize(input), /create/);
  await assert.rejects(runtime.initialize(input), /initializ/i);
  assert.equal(creates, 1);
  await runtime.dispose();
});

for (const phase of ["dispose", "finish"] as const) {
  test(`${phase} before initialization closes admission`, async () => {
    let creates = 0;
    const runtime = createRuntime(() => { creates++; return {}; });
    if (phase === "dispose") await runtime.dispose();
    else await runtime.finish(undefined);
    await assert.rejects(runtime.initialize(input), /closed|disposed|finished/i);
    assert.equal(creates, 0);
  });
}

for (const cancel of [false, true]) {
  test(`late create after disposal cannot activate hooks (cancel=${cancel})`, async () => {
    const pending = deferred<LoopPluginInstance>();
    const controller = new AbortController();
    let disposes = 0;
    const runtime = createRuntime(() => pending.promise);
    const initializing = runtime.initialize({ ...input, execution: { abortSignal: controller.signal } });
    const rejection = assert.rejects(initializing, /create|closed|cancel/i);
    if (cancel) controller.abort();
    await runtime.dispose();
    pending.resolve({ hooks: { beforeRequest: () => assert.fail("late hook activated") }, dispose: () => { disposes++; } });
    await rejection;
    await new Promise(resolve => setImmediate(resolve));
    await runtime.dispose();
    assert.equal(disposes, 1);
    assert.deepEqual(runtime.describeUnits(), []);
  });
}

test("cancellation during synchronous create releases its instance once", async () => {
  const controller = new AbortController();
  let disposes = 0;
  const runtime = createRuntime(() => {
    controller.abort();
    return { dispose: () => { disposes++; } };
  });
  await assert.rejects(runtime.initialize({ ...input, execution: { abortSignal: controller.signal } }), /create/);
  await runtime.dispose();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disposes, 1);
  assert.deepEqual(runtime.describeUnits(), []);
});

test("handler dispatch rejects concurrent entry and allows sequential iterations", async () => {
  const entered = deferred<void>();
  const release = deferred<void>();
  let calls = 0;
  const runtime = createRuntime(() => ({ hooks: { beforeRequest: async () => {
    calls++;
    if (calls === 1) { entered.resolve(); await release.promise; }
    return {};
  } } }));
  await runtime.initialize(input);
  const first = runtime.dispatch("beforeRequest", { input, messages: [] }).next();
  await entered.promise;
  try {
    await assert.rejects(runtime.dispatch("beforeRequest", { input, messages: [] }).next(), /dispatch|reentran/i);
  } finally { release.resolve(); await first; }
  await runtime.dispatch("beforeRequest", { input, messages: [] }).next();
  assert.equal(calls, 2);
  await runtime.dispose();
});

test("a disposed runtime rejects new handler dispatch", async () => {
  const runtime = createRuntime(() => ({ hooks: { beforeRequest: () => assert.fail("disposed hook ran") } }));
  await runtime.initialize(input);
  await runtime.dispose();
  await assert.rejects(runtime.dispatch("beforeRequest", { input, messages: [] }).next(), /closed/i);
});

test("disposal during a pending handler prevents late effects and subsequent handlers", async () => {
  const entered = deferred<void>();
  const release = deferred<void>();
  let later = 0;
  const runtime = new LoopPluginRuntime({
    now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => assert.fail("late status applied"),
  }, [
    { id: "pending", apiVersion: 2, create: () => ({ hooks: { beforeRequest: async () => {
      entered.resolve(); await release.promise;
      return { effects: [{ type: "appendContext", messages: [{ role: "user", content: [] }] }] };
    } } }) },
    { id: "later", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => { later++; return {}; } } }) },
  ]);
  await runtime.initialize(input);
  const frame = { input, messages: [] };
  const pending = runtime.dispatch("beforeRequest", frame).next();
  await entered.promise;
  await runtime.dispose();
  release.resolve();
  await pending;
  assert.deepEqual(frame.messages, []);
  assert.equal(later, 0);
});

function createRuntime(create: LoopPlugin["create"]) {
  return new LoopPluginRuntime({
    now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => assert.fail("unexpected status"),
  }, [{ id: "phase1", apiVersion: 2, create }]);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
