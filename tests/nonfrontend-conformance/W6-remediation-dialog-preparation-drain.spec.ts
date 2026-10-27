import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";

for (const fails of [false, true]) {
  test(`Dialog cancellation during admitted store put drains original ${fails ? "failure" : "write and cleanup"}`, async () => {
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    const failure = new Error("original put failed");
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let finished = false, pending = false, completed = false;
    const calls: string[] = [];
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { async put() { calls.push("put"); enter(); await held; finished = true;
        if (fails) throw failure; pending = true;
      }, list: () => [], remove() { calls.push("remove"); pending = false; } },
      emit: () => assert.fail("Cancelled preparation cannot publish"),
    });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
      .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
    try {
      await entered; controller.abort();
      await new Promise<void>(resolve => setImmediate(resolve));
      const early = completed;
      assert.equal(finished, false);
      release();
      const observed = await result;
      assert.equal(early, false);
      assert.equal(finished, true); assert.equal(pending, false);
      if (fails) { assert.ok("error" in observed); assert.equal(observed.error, failure); }
      else assert.deepEqual(observed, { value: { type: "cancelled", reason: "aborted" } });
      assert.deepEqual(calls, fails ? ["put"] : ["put", "remove"]);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}

for (const cleanupFails of [false, true]) {
  test(`Dialog synchronous registration abort drains cleanup ${cleanupFails ? "failure" : "success"} before settling`, async () => {
    const controller = new AbortController();
    const bus = new GatewayUserDialogBus({ onChange(change) { if (change.type === "requested") controller.abort(); } });
    const failure = new Error("registration cleanup failed");
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let completed = false;
    const calls: string[] = [];
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { calls.push("put"); }, list: () => [],
        async remove() { calls.push("remove"); enter(); await held; if (cleanupFails) throw failure; } },
      emit: () => assert.fail("Registration cancellation cannot publish"),
    });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
      .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
    try {
      await entered; await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false); release();
      const observed = await result;
      if (cleanupFails) { assert.ok("error" in observed); assert.equal(observed.error, failure); }
      else assert.deepEqual(observed, { value: { type: "cancelled", reason: "aborted" } });
      assert.deepEqual(calls, ["put", "remove"]);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}

for (const preaborted of [false, true]) for (const cleanupFails of [false, true]) {
  test(`Dialog ${preaborted ? "preaborted" : "preparation abort"} drains original cleanup ${cleanupFails ? "failure" : "success"} once`, async () => {
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    if (preaborted) controller.abort();
    const failure = new Error("original cleanup failed");
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let completed = false;
    const calls: string[] = [];
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { calls.push("put"); if (!preaborted) controller.abort(); }, list: () => [],
        async remove() { calls.push("remove"); enter(); await held; if (cleanupFails) throw failure; } },
      emit: () => assert.fail("Cancelled preparation cannot publish"),
    });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
      .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
    try {
      await entered; await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false); release();
      const observed = await result;
      if (cleanupFails) { assert.ok("error" in observed); assert.equal(observed.error, failure); }
      else assert.deepEqual(observed, { value: { type: "cancelled", reason: "aborted" } });
      assert.deepEqual(calls, ["put", "remove"]);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}
