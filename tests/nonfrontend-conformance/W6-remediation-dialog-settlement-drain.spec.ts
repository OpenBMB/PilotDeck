import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";

for (const terminal of ["answer", "abort", "unload"] as const) for (const cleanupFails of [false, true]) {
  test(`Dialog accepted ${terminal} drains original store cleanup ${cleanupFails ? "failure" : "success"}`, async () => {
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    const cleanup = new Error("original store cleanup failed");
    let enter!: () => void, release!: () => void, publish!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    const published = new Promise<void>(resolve => { publish = resolve; });
    let completed = false, requestId = "", removes = 0, pending = false;
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { pending = true; }, list: () => [], async remove() {
        removes++; enter(); await held; if (cleanupFails) throw cleanup; pending = false;
      } }, emit(event) { if (event.type === "user_dialog_request") { requestId = event.requestId; publish(); } } });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
      .then(value => { completed = true; return { value }; }, error => { completed = true; return { error }; });
    try {
      await published;
      if (terminal === "answer") assert.equal(bus.respond({ sessionKey: "session", requestId,
        result: { behavior: "answered", value: "accepted" } })?.delivered, true);
      else if (terminal === "abort") controller.abort();
      else bus.rejectSession("session", "original unload");
      await entered; await new Promise<void>(resolve => setImmediate(resolve));
      const early = completed;
      assert.equal(pending, true); assert.equal(bus.pendingCount("session"), 0);
      release(); const observed = await result;
      assert.equal(early, false);
      if (cleanupFails) {
        assert.ok("error" in observed);
        if (terminal === "unload") {
          assert.ok(observed.error instanceof AggregateError);
          assert.equal(observed.error.errors[0].message, "original unload");
          assert.equal(observed.error.errors[1], cleanup);
        } else assert.equal(observed.error, cleanup);
      } else if (terminal === "unload") { assert.ok("error" in observed); assert.equal(observed.error.message, "original unload"); }
      else assert.deepEqual(observed, { value: terminal === "answer"
        ? { type: "answered", value: "accepted" } : { type: "cancelled", reason: "aborted" } });
      assert.equal(removes, 1); assert.equal(pending, cleanupFails);
      controller.abort(); assert.equal(removes, 1);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}
