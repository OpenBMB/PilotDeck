import assert from "node:assert/strict";
import test from "node:test";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";

async function fixture() {
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => assert.fail("interaction validation cannot create a model session") }));
  const server = await startGatewayServer({ gateway, port: 0, token: "w6-local" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
  await client.connect();
  return { gateway, client, async close() { client.close(); await server.close(); gateway.dispose(); } };
}

test("Gateway permission wire rejects malformed decisions before consuming the original approval", async () => {
  const { gateway, client, close } = await fixture();
  const answers: unknown[] = [];
  const bus = gateway.getPermissionBus();
  bus.register("session", { requestId: "approval", toolCallId: "original-tool", toolName: "write_file",
    resolve(value) { answers.push(value); }, reject() { assert.fail("not rejected"); } });
  const original = { sessionKey: "session", requestId: "approval", decision: "allow", remember: true, reason: "approved" };
  try {
    for (const malformed of [{ ...original, decision: "future" }, { ...original, decision: null },
      { ...original, remember: "true" }, { ...original, reason: {} }, { ...original, sessionKey: 1 },
      { ...original, requestId: "" }]) {
      await assert.rejects(client.request("permission_decide", malformed), { code: "validation_error" });
      assert.equal(bus.pendingCount("session"), 1);
      assert.equal(bus.snapshot("session")[0].toolCallId, "original-tool");
      assert.deepEqual(answers, []);
    }
    assert.deepEqual(await client.request("permission_decide", original), { delivered: true });
    assert.deepEqual(answers, [{ requestId: "approval", decision: "allow", remember: true, reason: "approved" }]);
    assert.deepEqual(await client.request("permission_decide", original), { delivered: false });
    assert.equal(answers.length, 1);
  } finally { await close(); }
});

test("Gateway elicitation wire rejects unknown answer enums and malformed payloads without losing the original question", async () => {
  const { gateway, client, close } = await fixture();
  const answers: unknown[] = [];
  const bus = gateway.getElicitationBus();
  const original = { sessionKey: "session", requestId: "question" };
  gateway.reconnectInteraction({ sessionKey: "session", nextBinding: client.interactionBinding! });
  const register = () => bus.register("session", { requestId: "question", toolCallId: "original-tool", toolName: "ask_user_question",
    resolve(value) { answers.push(value); }, reject() { assert.fail("not rejected"); } });
  register();
  try {
    for (const answer of [null, {}, { type: "future" }, { type: "answered" }, { type: "answered", answers: [] },
      { type: "answered", answers: { question: 1 } }, { type: "answered", answers: { question: ["valid", 2] } },
      { type: "answered", answers: {}, annotations: [] }, { type: "answered", answers: {}, annotations: { question: null } },
      { type: "answered", answers: {}, annotations: { question: { notes: 1 } } }, { type: "cancelled", reason: {} }]) {
      await assert.rejects(client.request("elicitation_respond", { ...original, answer }), { code: "validation_error" });
      assert.equal(bus.pendingCount("session"), 1);
      assert.equal(bus.snapshot("session")[0].toolCallId, "original-tool");
      assert.deepEqual(answers, []);
    }
    const answer = { type: "answered", answers: { single: "one", multiple: ["one", "two"] },
      annotations: { single: { preview: "preview", notes: "notes" } } };
    assert.deepEqual(await client.request("elicitation_respond", { ...original, answer }), { delivered: true });
    assert.deepEqual(answers, [answer]);
    assert.deepEqual(await client.request("elicitation_respond", { ...original, answer }), { delivered: false });
    assert.equal(answers.length, 1);
    register();
    const cancellation = { type: "cancelled", reason: "declined" };
    assert.deepEqual(await client.request("elicitation_respond", { ...original, answer: cancellation }), { delivered: true });
    assert.deepEqual(answers, [answer, cancellation]);
  } finally { await close(); }
});
