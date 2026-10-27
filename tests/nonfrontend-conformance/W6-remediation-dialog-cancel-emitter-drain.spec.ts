import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";

for (const primary of [new Error("cancelled event emission failed"), false]) {
  for (const cleanupFails of [false, true]) {
    test(`Dialog cancelled emitter ${primary === false ? "falsy failure" : "error"} drains cleanup ${cleanupFails ? "failure" : "success"} once`, async () => {
      const bus = new GatewayUserDialogBus(), controller = new AbortController();
      const cleanup = new Error("store removal failed");
      let publish!: () => void, enter!: () => void, release!: () => void;
      const published = new Promise<void>(resolve => { publish = resolve; });
      const entered = new Promise<void>(resolve => { enter = resolve; });
      const held = new Promise<void>(resolve => { release = resolve; });
      let completed = false, pending = false, removes = 0, cancellations = 0;
      const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
        storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
        store: { put() { pending = true; }, list: () => [], async remove() {
          removes++; enter(); await held;
          if (cleanupFails) throw cleanup;
          pending = false;
        } },
        emit(event) {
          if (event.type === "user_dialog_request") publish();
          if (event.type === "user_dialog_cancelled") { cancellations++; throw primary; }
        },
      });
      const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
        .then(value => { completed = true; return { value, error: undefined as unknown }; }, error => { completed = true; return { error }; });
      try {
        await published; controller.abort(); await entered;
        await new Promise(resolve => setImmediate(resolve));
        const early = completed;
        assert.equal(pending, true); assert.equal(bus.pendingCount("session"), 0);
        assert.equal(getEventListeners(controller.signal, "abort").length, 0);
        controller.abort(); bus.rejectSession("session", "duplicate terminal");
        release(); const observed = await result;
        if (cleanupFails) {
          assert.ok(observed.error instanceof AggregateError);
          assert.deepEqual(observed.error.errors, [primary, cleanup]);
        } else assert.equal(observed.error, primary);
        assert.equal(removes, 1); assert.equal(cancellations, 1);
        assert.equal(pending, cleanupFails);
        assert.equal(early, false, "tool rejected while original remove remained pending");
      } finally { release(); await result; bus.dispose("closed"); }
    });
  }
}
