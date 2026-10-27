import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";

for (const phase of ["registration", "publication"] as const) for (const action of ["abort", "unload", "answer"] as const) {
  test(`Dialog synchronous ${phase} ${action} cannot publish a retired request or start polling`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, "dialog-register-reentry-"));
    const journalPath = path.join(root, "session.dialogs.json");
    const controller = new AbortController();
    const events: string[] = [];
    let polls = 0, requestId = "";
    const settle = (event: { requestId: string; wait?: any }) => {
      requestId = event.requestId;
      if (action === "abort") controller.abort();
      else if (action === "unload") bus.rejectSession("session", "unloaded during registration");
      else bus.respond({ sessionKey: "session", requestId, wait: event.wait,
        result: { behavior: "answered", value: "original answer" } });
    };
    const bus = new GatewayUserDialogBus({ onChange(change) {
      if (phase === "registration" && change.type === "requested") settle(change.request);
    } });
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: new GatewayUserDialogJournal(journalPath),
      emit: event => {
        events.push(event.type);
        if (phase === "publication" && event.type === "user_dialog_request") settle(event);
      },
      takeStoredAnswer: async () => { polls++; return undefined; } });
    try {
      const observed = await channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal })
        .then(value => ({ value }), error => ({ error }));
      await new Promise<void>(resolve => setImmediate(resolve));
      if (action === "unload") { assert.ok("error" in observed); assert.equal(observed.error.message, "unloaded during registration"); }
      else assert.deepEqual(observed, { value: action === "abort"
        ? { type: "cancelled", reason: "aborted" } : { type: "answered", value: "original answer" } });
      assert.ok(requestId);
      assert.deepEqual(events, phase === "registration" ? [] : action === "abort"
        ? ["user_dialog_request", "user_dialog_cancelled"] : ["user_dialog_request"]);
      assert.equal(polls, 0);
      assert.equal(bus.pendingCount("session"), 0);
      assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover(), []);
      assert.deepEqual(await readdir(root), []);
    } finally { controller.abort(); bus.dispose("closed"); await rm(root, { recursive: true, force: true }); }
  });
}
