import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import type { GatewayUserDialogRequestEvent, GatewayUserDialogResponseInput } from "../../src/gateway/protocol/types.js";

for (const kind of ["input", "select", "confirm", "form"] as const) {
  for (const winner of ["answer", "abort", "unload"] as const) {
    test(`Dialog ${kind} ${winner} wins original terminal competition and leaves no cold journal request`, async () => {
      assert.ok(process.env.W6_ARTIFACT_ROOT);
      const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, "dialog-terminal-"));
      const journalPath = path.join(root, "session.dialogs.json");
      const changes: string[] = [];
      const bus = new GatewayUserDialogBus({ onChange: change => { changes.push(change.type); } });
      const controller = new AbortController();
      let publish!: (event: GatewayUserDialogRequestEvent) => void;
      const published = new Promise<GatewayUserDialogRequestEvent>(resolve => { publish = resolve; });
      const journal = new GatewayUserDialogJournal(journalPath);
      const channel = new GatewayUserDialogChannel({ sessionKey: "session", projectKey: "/controlled/project", bus, journal,
        emit: event => { if (event.type === "user_dialog_request") publish(event); } });
      const request = { toolCallId: "tool", toolName: `request_user_${kind}`, prompt: "Value?", signal: controller.signal };
      const answer = kind === "input" ? channel.requestInput(request)
        : kind === "select" ? channel.requestSelect({ ...request, choices: [{ value: "selected" }] })
        : kind === "confirm" ? channel.requestConfirm(request)
        : channel.requestForm({ ...request, schema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] } });
      const observed = answer.then(value => ({ value }), error => ({ error }));
      try {
        const event = await published;
        assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover().map(item => item.request), [event]);
        const claim = bus.claim("session", event.requestId, 60_000);
        assert.equal(claim.claimed, true);
        if (!claim.claimed) assert.fail("Original request must be claimable");
        const value = kind === "confirm" ? true : kind === "form" ? { value: "selected" } : "selected";
        const input: GatewayUserDialogResponseInput = { sessionKey: "session", projectKey: "/controlled/project",
          requestId: event.requestId, wait: event.wait, leaseId: claim.lease.leaseId,
          result: { behavior: "answered", value } };
        if (winner === "answer") {
          const receipt = bus.respond(input);
          assert.equal(receipt?.delivered, true);
          assert.equal(receipt?.confirmation?.waitId, event.requestId);
          assert.equal(receipt?.confirmation?.generation, event.wait?.generation);
          controller.abort(); bus.rejectSession("session", "unloaded");
          assert.deepEqual(await observed, { value: { type: "answered", value } });
          assert.deepEqual(bus.respond(input), receipt);
          assert.throws(() => bus.respond({ ...input, result: { behavior: "answered", value: "different" } }),
            { code: "USER_DIALOG_RESPONSE_CONFLICT" });
        } else {
          if (winner === "abort") controller.abort();
          else bus.rejectSession("session", "unloaded");
          assert.deepEqual(bus.respond(input), { delivered: false });
          const result = await observed;
          if (winner === "abort") assert.deepEqual(result, { value: { type: "cancelled", reason: "aborted" } });
          else { assert.ok("error" in result); assert.equal(result.error.message, "unloaded"); }
          controller.abort(); bus.rejectSession("session", "late unload");
          assert.deepEqual(bus.respond(input), { delivered: false });
        }
        assert.equal(bus.pendingCount("session"), 0);
        assert.deepEqual(bus.list("session"), []);
        assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover(), []);
        assert.deepEqual(await readdir(root), []);
        assert.equal(changes.filter(value => value === "settled").length, 1);
        assert.deepEqual(bus.claim("session", event.requestId, 100), { claimed: false, reason: "not_pending" });
      } finally {
        controller.abort(); bus.dispose("fixture closed");
        await rm(root, { recursive: true, force: true });
      }
    });
  }
}
