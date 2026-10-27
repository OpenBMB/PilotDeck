import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import type { GatewayStoredUserDialog } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";

for (const mode of ["refused", "rejected"] as const) {
  test(`Dialog ${mode} owner claim rolls back its successfully persisted request before rejecting`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, "dialog-persist-rollback-"));
    const journalPath = path.join(root, "session.dialogs.json");
    const bus = new GatewayUserDialogBus();
    const primary = new Error("owner claim failed");
    let stored: GatewayStoredUserDialog | undefined;
    const calls: string[] = [];
    const key = { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" };
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: new GatewayUserDialogJournal(journalPath), storeKey: key,
      store: { put(actual, value) { assert.equal(actual, key); stored = value; calls.push("put"); },
        list: () => stored ? [stored] : [], remove(actual, id) {
          assert.equal(actual, key); assert.equal(id, stored?.request.requestId); stored = undefined; calls.push("remove");
        } },
      claimStoredOwner: async () => { calls.push("claim"); if (mode === "rejected") throw primary; return false; },
      releaseStoredOwner: () => { assert.fail("No owner lease was acquired"); },
      emit: () => assert.fail("Failed persistence cannot publish"),
    });
    try {
      await assert.rejects(channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?" }), error => {
        if (mode === "rejected") return error === primary;
        return /owner lease was unavailable/.test(error.message);
      });
      assert.deepEqual(calls, ["put", "claim", "remove"]);
      assert.equal(stored, undefined);
      assert.equal(bus.pendingCount("session"), 0);
      assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover(), []);
      assert.deepEqual(await readdir(root), []);
    } finally { bus.dispose("closed"); await rm(root, { recursive: true, force: true }); }
  });
}

for (const stage of ["put", "claim"] as const) for (const cleanupFails of [false, true]) {
  test(`Dialog ${stage} failure drains owned rollback and retains cleanup ${cleanupFails ? "failure" : "success"}`, async () => {
    const bus = new GatewayUserDialogBus();
    const primary = new Error("persist stage failed"), cleanup = new Error("cleanup failed");
    const calls: string[] = [];
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let complete = false;
    const journal = { record() { calls.push("record"); }, remove() { calls.push("journal-remove"); } };
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: journal as unknown as GatewayUserDialogJournal,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() { calls.push("put"); if (stage === "put") throw primary; }, list: () => [],
        async remove() { calls.push("store-remove"); enter(); await held; if (cleanupFails) throw cleanup; } },
      claimStoredOwner: async () => { calls.push("claim"); throw primary; },
      emit: () => assert.fail("Failure cannot publish"),
    });
    if (stage === "put") journal.remove = () => {
      calls.push("journal-remove"); if (cleanupFails) throw cleanup;
    };
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?" })
      .then(() => assert.fail("Failure cannot succeed"), error => { complete = true; return error; });
    try {
      if (stage === "claim") {
        await entered; await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(complete, false); release();
      }
      const error = await result;
      if (cleanupFails) { assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, cleanup]); }
      else assert.equal(error, primary);
      assert.deepEqual(calls, stage === "put" ? ["record", "put", "journal-remove"]
        : ["record", "put", "claim", "journal-remove", "store-remove"]);
      assert.equal(bus.pendingCount("session"), 0);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}
