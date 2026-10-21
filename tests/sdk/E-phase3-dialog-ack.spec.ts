import assert from "node:assert/strict";
import test from "node:test";
import { ChainModel, createChainFixture, gate, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";
import type { GatewayStoredUserDialog } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";

test("native request_user_input completes once after consumed answer recovery ack fails, and late repeats execute nothing", { timeout: 45000 }, async () => {
  const stored = new Map<string, GatewayStoredUserDialog>();
  const failure = new Error("recovery-only store list unavailable");
  let failList = false;
  let removals = 0;
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("request_user_input", { prompt: "Which value?" });
    else yield* textResponse("answer received");
  });
  const fixture = await createChainFixture("phase3-dialog-ack", model, true, { userDialogStore: {
    put(_key, dialog) { stored.set(dialog.request.requestId, dialog); },
    list() { if (failList) throw failure; return [...stored.values()]; },
    remove(_key, requestId) { removals++; stored.delete(requestId); },
  } });
  const sessionKey = "sdk:E-phase3-dialog-ack";
  const events: Array<{ type: string }> = [];
  let requestId: string | undefined;
  try {
    for await (const event of fixture.local.gateway.submitTurn({ sessionKey, workspaceCwd: fixture.root,
      projectKey: fixture.root, channelKey: "test", message: "Ask for a value", mode: "bypassPermissions",
      sdkSessionConfig: { userDialogKinds: ["input"] } })) {
      events.push(event);
      if (event.type === "user_dialog_request") {
        requestId = event.requestId;
        assert.equal(stored.size, 1);
        failList = true;
        await assert.rejects(fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
          requestId, result: { behavior: "answered", value: "original answer" } }), error => error === failure);
        failList = false;
      }
    }
    assert.ok(requestId);
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(model.requests.length, 2);
    assert.equal(stored.size, 0);
    assert.equal(removals, 1);
    assert.ok(fixture.local.gateway instanceof InProcessGateway);
    assert.equal(fixture.local.gateway.getUserDialogBus().pendingCount(sessionKey), 0);
    const before = model.requests.length;
    const originalConfirmation = await fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
      requestId, result: { behavior: "answered", value: "original answer" } });
    assert.equal(originalConfirmation.delivered, true);
    assert.equal(originalConfirmation.confirmation?.handoff, "confirmed");
    assert.equal(originalConfirmation.confirmation?.consumption, "unavailable");
    assert.deepEqual(await fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
      requestId, result: { behavior: "answered", value: "original answer" } }), originalConfirmation);
    await assert.rejects(fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
      requestId, result: { behavior: "answered", value: "conflicting answer" } }), { code: "USER_DIALOG_RESPONSE_CONFLICT" });
    assert.equal(model.requests.length, before);
    const storage = createAgentProjectSessionStorage({ projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey });
    try {
      const entries = (await storage.persistence.load()).entries;
      assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(entries.filter(entry => entry.type === "tool_result_message").length, 1);
      assert.equal(entries.some(entry => entry.type === "durable_message"
        && entry.message.metadata?.purpose === `gateway_user_dialog_recovery:${requestId}`), false);
    } finally { await storage.dispose(); }
  } finally {
    failList = false;
    await fixture.dispose();
  }
});

for (const action of ["abort", "close"] as const) {
  test(`native pending dialog ${action} drains once and a late answer starts no model or tool`, { timeout: 45000 }, async () => {
    const requested = gate();
    const model = new ChainModel(async function* (_request, index) {
      assert.equal(index, 1, "late answer must not start another model call");
      yield* toolResponse("request_user_input", { prompt: "Wait for cancellation" });
    });
    const fixture = await createChainFixture(`phase3-dialog-${action}`, model);
    const sessionKey = `sdk:E-phase3-dialog-${action}`;
    let requestId = "";
    const events: { type: string }[] = [];
    const consuming = (async () => {
      for await (const event of fixture.local.gateway.submitTurn({ sessionKey, projectKey: fixture.root,
        workspaceCwd: fixture.root, channelKey: "test", message: "Ask then wait", mode: "bypassPermissions",
        sdkSessionConfig: { userDialogKinds: ["input"] } })) {
        events.push(event);
        if (event.type === "user_dialog_request") { requestId = event.requestId; requested.resolve(); }
      }
    })();
    try {
      await requested.promise;
      assert.ok(fixture.local.gateway instanceof InProcessGateway);
      assert.equal(fixture.local.gateway.getUserDialogBus().pendingCount(sessionKey), 1);
      if (action === "abort") await fixture.local.gateway.abortTurn({ sessionKey, reason: "test-cancel" });
      else await fixture.local.gateway.closeSession({ sessionKey, reason: "test-close" });
      await consuming;
      assert.equal(fixture.local.gateway.getUserDialogBus().pendingCount(sessionKey), 0);
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
      assert.deepEqual(await fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
        requestId, result: { behavior: "answered", value: "too late" } }), { delivered: false });
      assert.equal(model.requests.length, 1);
      const storage = createAgentProjectSessionStorage({ projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey });
      try {
        const entries = (await storage.persistence.load()).entries;
        assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
        assert.equal(entries.filter(entry => entry.type === "tool_result_message").length, 1);
      } finally { await storage.dispose(); }
    } finally {
      await fixture.local.gateway.abortTurn({ sessionKey, reason: "test-cleanup" });
      await consuming;
      await fixture.dispose();
    }
  });
}
