import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import type { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";

for (const failsCleanup of [false, true]) {
  test(`Dialog failed preparation removes abort listener after rollback ${failsCleanup ? "failure" : "success"}`, async () => {
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    const primary = new Error("put failed"), cleanup = new Error("journal cleanup failed");
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: { record() {}, remove() { if (failsCleanup) throw cleanup; } } as unknown as GatewayUserDialogJournal,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { throw primary; }, list: () => [], remove() { assert.fail("Put did not complete"); } },
      emit() { assert.fail("Failed preparation cannot emit"); },
    });
    try {
      await assert.rejects(channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal }), error => {
        if (failsCleanup) { assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, cleanup]); }
        else assert.equal(error, primary);
        return true;
      });
      assert.equal(getEventListeners(controller.signal, "abort").length, 0);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { controller.abort(); bus.dispose("closed"); }
  });
}
