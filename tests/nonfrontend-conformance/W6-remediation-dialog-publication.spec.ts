import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";

for (const kind of ["input", "select", "confirm", "form"] as const) {
  test(`Dialog ${kind} failed request publication retires original bus and journal before rejecting`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, "dialog-publication-"));
    const journalPath = path.join(root, "session.dialogs.json");
    const bus = new GatewayUserDialogBus();
    const controller = new AbortController();
    const failure = new Error("renderer publication failed");
    let requestId = "", publications = 0;
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      journal: new GatewayUserDialogJournal(journalPath), emit(event) {
        if (event.type === "user_dialog_request") { requestId = event.requestId; publications++; throw failure; }
      } });
    const request = { toolCallId: "tool", toolName: "ask", prompt: "Value?", signal: controller.signal };
    try {
      const answer = kind === "input" ? channel.requestInput(request)
        : kind === "select" ? channel.requestSelect({ ...request, choices: [{ value: "selected" }] })
        : kind === "confirm" ? channel.requestConfirm(request)
        : channel.requestForm({ ...request, schema: { type: "object", properties: { value: { type: "string" } } } });
      await assert.rejects(answer, error => error === failure);
      assert.equal(publications, 1);
      assert.ok(requestId);
      assert.equal(bus.pendingCount("session"), 0);
      assert.deepEqual(bus.list("session"), []);
      assert.deepEqual(bus.respond({ sessionKey: "session", requestId, result: { behavior: "answered", value: "late" } }),
        { delivered: false });
      assert.deepEqual(new GatewayUserDialogJournal(journalPath).recover(), []);
      assert.deepEqual(await readdir(root), []);
      controller.abort();
      assert.equal(publications, 1);
    } finally {
      controller.abort(); bus.dispose("fixture closed");
      await rm(root, { recursive: true, force: true });
    }
  });
}

for (const cleanupFails of [false, true]) {
  test(`Dialog failed publication waits original asynchronous store cleanup ${cleanupFails ? "failure" : "success"}`, async () => {
    const bus = new GatewayUserDialogBus();
    const primary = new Error("publication failed"), cleanup = new Error("store remove failed");
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let removes = 0, settled = false;
    const channel = new GatewayUserDialogChannel({ sessionKey: "session", bus,
      storeKey: { projectRoot: "/controlled", pilotHome: "/controlled/home", sessionId: "session" },
      store: { put() {}, list: () => [], async remove() {
        removes++; enter(); await held; if (cleanupFails) throw cleanup;
      } }, emit() { throw primary; } });
    const result = channel.requestInput({ toolCallId: "tool", toolName: "ask", prompt: "Value?" })
      .then(() => assert.fail("Publication cannot succeed"), error => { settled = true; return error; });
    try {
      await entered;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false); assert.equal(bus.pendingCount("session"), 0);
      release();
      const error = await result;
      if (cleanupFails) { assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [primary, cleanup]); }
      else assert.equal(error, primary);
      assert.equal(removes, 1);
    } finally { release(); await result; bus.dispose("closed"); }
  });
}
