import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import type { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";

for (const stage of ["owner", "journal", "all"] as const) {
  test(`Dialog ${stage} cleanup failure still drains remaining completed persistence stages`, async () => {
    const bus = new GatewayUserDialogBus();
    const failures = [new Error("release failed"), new Error("journal failed"), new Error("store failed")];
    const calls: string[] = [];
    let publish!: () => void, enter!: () => void, release!: () => void;
    const published = new Promise<void>(resolve => { publish = resolve; });
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let requestId = "", complete = false;
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: { record() {}, remove() { calls.push("journal"); if (stage !== "owner") throw failures[1]; } } as unknown as GatewayUserDialogJournal,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() {}, list: () => [], async remove() { calls.push("store"); enter(); await held; if (stage === "all") throw failures[2]; } },
      claimStoredOwner: () => true,
      releaseStoredOwner: async () => { calls.push("owner"); if (stage !== "journal") throw failures[0]; return true; },
      emit(event) { if (event.type === "user_dialog_request") { requestId = event.requestId; publish(); } } });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?" })
      .then(value => { complete = true; return { value }; }, error => { complete = true; return { error }; });
    try {
      await published; bus.respond({ sessionKey: "session", requestId, result: { behavior: "answered", value: "accepted" } });
      await new Promise<void>(resolve => setImmediate(resolve));
      const reached = calls.includes("store");
      if (reached) { await entered; assert.equal(complete, false); }
      release(); const observed = await result;
      assert.equal(reached, true); assert.deepEqual(calls, ["owner", "journal", "store"]);
      assert.ok("error" in observed);
      if (stage === "all") { assert.ok(observed.error instanceof AggregateError); assert.deepEqual(observed.error.errors, failures); }
      else assert.equal(observed.error, failures[stage === "owner" ? 0 : 1]);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}
