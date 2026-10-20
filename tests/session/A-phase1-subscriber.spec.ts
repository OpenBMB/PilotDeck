import assert from "node:assert/strict";
import test from "node:test";
import { SessionRuntime } from "../../src/session/events/SessionRuntime.js";

test("async subscriber same-runtime read, flush, append and appendRecorded reject without deadlock", async () => {
  for (const method of ["read", "flush", "append", "appendRecorded"] as const) {
    const runtime = new SessionRuntime();
    runtime.subscribe(async entry => {
      await Promise.resolve();
      const call = method === "append" ? runtime.append("s", "t", { type: "session_metadata", metadata: {} })
        : method === "appendRecorded" ? runtime.appendRecorded(entry) : runtime[method]();
      await assert.rejects(call, /cannot reenter/);
    }, { failureMode: "propagate" });
    await runtime.append("s", "t", { type: "session_metadata", metadata: {} });
    assert.equal(runtime.snapshotState().sequence, 1);
  }
});

test("failure modes, disposal and subscriber order remain explicit", async () => {
  for (const failureMode of ["isolate", "propagate"] as const) {
    const runtime = new SessionRuntime();
    const order: string[] = [];
    const removed = runtime.subscribe(() => { order.push("removed"); });
    removed.dispose();
    runtime.subscribe(async () => { order.push("first"); await runtime.read(); }, { failureMode });
    runtime.subscribe(() => { order.push("second"); });
    const append = runtime.append("s", "t", { type: "session_metadata", metadata: {} });
    if (failureMode === "propagate") await assert.rejects(append, /cannot reenter/);
    else await append;
    assert.deepEqual(order, failureMode === "propagate" ? ["first"] : ["first", "second"]);
    assert.equal(runtime.snapshotState().sequence, failureMode === "propagate" ? 0 : 1);
  }
});

test("a subscriber can use another runtime and flush callbacks reject same-runtime recursion", async () => {
  const runtime = new SessionRuntime();
  const other = new SessionRuntime();
  runtime.subscribe(async () => { await other.read(); }, { flush: async () => { await assert.rejects(runtime.flush(), /cannot reenter/); } });
  await runtime.append("s", "t", { type: "session_metadata", metadata: {} });
  await runtime.flush();
});

test("detached work can read after its synchronous subscriber has returned", async () => {
  const runtime = new SessionRuntime();
  let captured!: Promise<unknown>;
  runtime.subscribe(() => { captured = Promise.resolve().then(() => runtime.read()); });
  await runtime.append("s", "t", { type: "session_metadata", metadata: {} });
  assert.equal((await captured as { entries: unknown[] }).entries.length, 1);
});
