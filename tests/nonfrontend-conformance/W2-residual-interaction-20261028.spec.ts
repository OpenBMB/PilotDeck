import assert from "node:assert/strict";
import test from "node:test";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";

test("W2 residual reconnect preserves both original pending kinds and isolates owners without a new turn", async () => {
  let turnCalls = 0;
  const gateway = new InProcessGateway({
    submitTurn() { turnCalls++; throw new Error("Reconnect must not execute a new turn"); },
  } as unknown as SessionRouter);
  const first = { connectionId: "first", generation: 4 };
  const next = { connectionId: "next", generation: 5 };
  const foreign = { connectionId: "foreign", generation: 9 };
  const calls = { question: 0, permission: 0, foreign: 0 };
  const questions = gateway.getElicitationBus();
  const permissions = gateway.getPermissionBus();
  const question = questions.register("owner", {
    requestId: "same", toolCallId: "question-call", toolName: "ask_user_question",
    resolve: () => { calls.question++; }, reject: error => { throw error; },
  }, { payload: { question: "Original question" } });
  const permission = permissions.register("owner", {
    requestId: "same", toolCallId: "permission-call", toolName: "write_file",
    resolve: () => { calls.permission++; }, reject: error => { throw error; },
  }, { payload: { path: "original.txt" } });
  const other = questions.register("other", {
    requestId: "same", toolCallId: "foreign-call", toolName: "ask_user_question",
    resolve: () => { calls.foreign++; }, reject: error => { throw error; },
  });
  try {
    gateway.reconnectInteraction({ sessionKey: "owner", nextBinding: first });
    gateway.reconnectInteraction({ sessionKey: "other", nextBinding: foreign });
    assert.equal(gateway.disconnectInteraction({ sessionKey: "owner", binding: first }).disconnected, true);
    for (const previousBinding of [undefined, { ...first, generation: 3 }, foreign]) {
      const refused = gateway.reconnectInteraction({ sessionKey: "owner", nextBinding: next, previousBinding });
      assert.equal(refused.outcome, "stale_binding");
      assert.equal(refused.requests.length, 0);
    }
    const replay = gateway.reconnectInteraction({ sessionKey: "owner", nextBinding: next, previousBinding: first });
    assert.equal(replay.outcome, "reconnected");
    assert.deepEqual(replay.requests.map(request => [request.kind, request.requestId, request.toolCallId]),
      [["question", "same", "question-call"], ["permission", "same", "permission-call"]]);
    assert.ok(replay.requests.every(request => request.ownerId === "owner" && request.binding?.generation === 5));
    assert.equal(gateway.disconnectInteraction({ sessionKey: "owner", binding: first }).disconnected, false);
    assert.deepEqual(await gateway.respondElicitation({ sessionKey: "owner", requestId: "same",
      interactionBinding: first, answer: { type: "cancelled", reason: "stale" } }), { delivered: false });
    assert.deepEqual(await gateway.permissionDecide({ sessionKey: "owner", requestId: "same",
      interactionBinding: first, decision: "deny" }), { delivered: false });
    assert.deepEqual(await gateway.respondElicitation({ sessionKey: "other", requestId: "same",
      interactionBinding: next, answer: { type: "cancelled", reason: "foreign" } }), { delivered: false });
    assert.deepEqual(calls, { question: 0, permission: 0, foreign: 0 });
    assert.ok(question.active && permission.active && other.active);
    assert.deepEqual(await gateway.respondElicitation({ sessionKey: "owner", requestId: "same",
      interactionBinding: next, answer: { type: "cancelled", reason: "current" } }), { delivered: true });
    assert.deepEqual(await gateway.permissionDecide({ sessionKey: "owner", requestId: "same",
      interactionBinding: next, decision: "deny" }), { delivered: true });
    assert.deepEqual(await gateway.permissionDecide({ sessionKey: "owner", requestId: "same",
      interactionBinding: next, decision: "allow" }), { delivered: false });
    assert.deepEqual(calls, { question: 1, permission: 1, foreign: 0 });
    assert.equal(question.active, false);
    assert.equal(permission.active, false);
    assert.equal(other.active, true);
    assert.deepEqual(gateway.getInteractionBinding("other"), foreign);
    assert.equal(turnCalls, 0);
  } finally {
    question.dispose(); permission.dispose(); other.dispose(); gateway.dispose();
  }
});
