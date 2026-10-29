import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";
import { AgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";

function runtime(definitions: LoopPlugin[]) {
  return new LoopPluginRuntime({
    now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => assert.fail("Unexpected status"),
  }, definitions);
}
const input = { turn: { sessionId: "session", turnId: "turn", messages: [] } };

test("W2 resource disposer rejection remains unknown and blocks a fresh snapshot", async () => {
  const original = new Error("original resource still owned");
  let disposals = 0;
  const r = runtime([{ id: "owner", apiVersion: 2, create: () => ({
    snapshot: () => ({ version: 1, value: "candidate" }),
    dispose() { disposals++; throw original; },
  }) }]);
  await r.initialize(input);
  assert.deepEqual(r.snapshot(), { owner: { version: 1, value: "candidate" } });
  const disposal = r.dispose();
  let failure: unknown;
  await assert.rejects(disposal, error => {
    failure = error;
    assert.ok(error instanceof AgentLoopResultUnknownError);
    assert.equal(error.cause, original);
    return true;
  });
  assert.equal(r.dispose(), disposal);
  await assert.rejects(r.dispose(), error => error === failure);
  assert.throws(() => r.snapshot(), error => error === failure);
  await assert.rejects(r.initialize(input), /closed/);
  assert.equal(disposals, 1);
});

test("W2 concurrent disposal waits for the original resource owner", async () => {
  let release!: () => void;
  let enter!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let calls = 0;
  const r = runtime([{ id: "held", apiVersion: 2, create: () => ({
    async dispose() { calls++; enter(); await gate; },
  }) }]);
  await r.initialize(input);
  const first = r.dispose();
  let settled = false;
  const observed = first.then(() => { settled = true; });
  try {
    await entered;
    assert.equal(r.dispose(), first);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    assert.equal(calls, 1);
  } finally { release(); await observed; }
  assert.equal(r.dispose(), first);
  assert.equal(calls, 1);
});

test("W2 resource rejection drains healthy owners in reverse order and retains all causes", async () => {
  const first = new Error("first owner retained");
  const last = new Error("last owner retained");
  const calls: string[] = [];
  const r = runtime(["first", "healthy", "last"].map<LoopPlugin>(id => ({
    id, apiVersion: 2, create: () => ({ dispose() {
      calls.push(id);
      if (id === "first") throw first;
      if (id === "last") throw last;
    } }),
  })));
  await r.initialize(input);
  await assert.rejects(r.dispose(), error => {
    assert.ok(error instanceof AgentLoopResultUnknownError);
    assert.ok(error.cause instanceof AggregateError);
    assert.equal(error.cause.errors[0], last);
    assert.equal(error.cause.errors[1], first);
    return true;
  });
  assert.deepEqual(calls, ["last", "healthy", "first"]);
});

test("W2 diagnostic finish rejection still permits confirmed resource disposal", async () => {
  const calls: string[] = [];
  const r = runtime([{ id: "diagnostic", apiVersion: 2, create: () => ({
    finish() { calls.push("finish"); throw new Error("diagnostic unavailable"); },
    dispose() { calls.push("dispose"); },
  }) }]);
  await r.initialize(input);
  await r.finish(undefined);
  await r.finish(undefined);
  await r.dispose();
  await r.dispose();
  assert.deepEqual(calls, ["finish", "dispose"]);
});

test("W2 resource disposal deadline is unknown even if the late release eventually settles", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  const r = runtime([{ id: "late", apiVersion: 2, create: () => ({
    dispose() { calls++; return gate; },
  }) }]);
  await r.initialize(input);
  const disposal = r.dispose();
  let failure: unknown;
  try {
    await assert.rejects(disposal, error => {
      failure = error;
      assert.ok(error instanceof AgentLoopResultUnknownError);
      assert.ok(error.cause instanceof Error);
      assert.match(error.cause.message, /deadline exceeded/);
      return true;
    });
  } finally { release(); }
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(r.dispose(), disposal);
  await assert.rejects(r.dispose(), error => error === failure);
  assert.throws(() => r.snapshot(), error => error === failure);
  assert.equal(calls, 1);
});
