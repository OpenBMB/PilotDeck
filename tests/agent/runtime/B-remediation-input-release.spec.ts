import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayTurnExecution } from "../../../src/agent/runtime/GatewayTurnExecution.js";
import type { GatewayEvent } from "../../../src/gateway/protocol/types.js";
import { InProcessGateway } from "../../../src/gateway/client/InProcessGateway.js";
import { readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, gate, requestText, textResponse,
  toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

test("native input wait releases its old tool Promise before cold explicit next-turn execution", { timeout: 45000 }, async () => {
  const requested = gate();
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("request_user_input", { prompt: "Which person?" });
    else yield* textResponse("New turn completed for Ada");
  });
  const fixture = await createChainFixture("B-remediation-input-release", model);
  const sessionKey = "B:native-input";
  const events: GatewayEvent[] = [];
  let waiting: Extract<GatewayEvent, { type: "user_dialog_request" }> | undefined;
  const run = createGatewayTurnExecution({ gateway: fixture.local.gateway,
    input: { sessionKey, projectKey: fixture.root, workspaceCwd: fixture.root,
      channelKey: "test", runId: "original-wait-run", message: "Ask then wait",
      mode: "bypassPermissions", sdkSessionConfig: { userDialogKinds: ["input"] } },
    onEvent(event) {
      events.push(event);
      if (event.type === "user_dialog_request") { waiting = structuredClone(event); requested.resolve(); }
    },
  });
  try {
    await requested.promise;
    assert.ok(waiting?.wait);
    assert.equal(waiting.toolName, "request_user_input");
    assert.equal(waiting.wait.scope.sessionId, sessionKey);
    assert.equal(waiting.wait.operationId, waiting.toolCallId);
    assert.equal(waiting.wait.recovery, "next-turn-context");
    assert.ok(fixture.local.gateway instanceof InProcessGateway);
    assert.equal(fixture.local.gateway.getUserDialogBus().pendingCount(sessionKey), 1);
    // Cancellation runs outside the event sink so the original iterator can continue draining.
    const cancellation = await run.cancel("a2a_wait_suspended");
    assert.deepEqual(cancellation, { sessionKey, runId: "original-wait-run",
      request: "requested", cleanup: "normal_path_completed" });
    const outcome = await run.finished;
    assert.equal(outcome.kind, "terminal");
    if (outcome.kind === "terminal") assert.equal(outcome.terminal.resultType, "aborted");
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(fixture.local.gateway.getUserDialogBus().pendingCount(sessionKey), 0);
    assert.equal(model.requests.length, 1);
    const before = await readAgentProjectSessionPersistence({ projectRoot: fixture.root,
      pilotHome: fixture.pilotHome, sessionId: sessionKey });
    assert.equal(before.entries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(before.entries.filter(entry => entry.type === "tool_result_message").length, 1);
    const oldResult = before.entries.find(entry => entry.type === "turn_result");
    assert.ok(oldResult?.type === "turn_result");
    assert.equal(oldResult.result.type, "aborted");
    await fixture.restart();
    assert.deepEqual(await fixture.local.gateway.respondUserDialog({ sessionKey, projectKey: fixture.root,
      requestId: waiting.requestId, wait: waiting.wait, result: { behavior: "answered", value: "Ada" } }), { delivered: false });
    assert.equal(model.requests.length, 1, "an old dialog reply cannot execute a new turn");
    const next = createGatewayTurnExecution({ gateway: fixture.local.gateway,
      input: { sessionKey, projectKey: fixture.root, workspaceCwd: fixture.root,
        channelKey: "test", runId: "explicit-next-run", message: "The person is Ada",
        mode: "bypassPermissions", sdkSessionConfig: { userDialogKinds: ["input"] } }, onEvent() {} });
    assert.equal((await next.finished).kind, "terminal");
    assert.equal(model.requests.length, 2);
    assert.ok(requestText(model.requests[1]).includes("The person is Ada"));
    const after = await readAgentProjectSessionPersistence({ projectRoot: fixture.root,
      pilotHome: fixture.pilotHome, sessionId: sessionKey });
    assert.equal(after.entries.filter(entry => entry.type === "turn_result").length, 2);
    assert.deepEqual(after.entries.filter(entry => entry.turnId === oldResult.turnId),
      before.entries.filter(entry => entry.turnId === oldResult.turnId));
    await fixture.artifact({ cancellation, waiting, outcome,
      native: before.entries.map(entry => ({ type: entry.type, turnId: entry.turnId,
        entryId: entry.entryId, sequence: entry.sequence,
        ...(entry.type === "turn_result" ? { result: entry.result } : {}),
        ...(entry.type === "agent_loop_operation_started" || entry.type === "agent_loop_operation_terminal" ? { entry } : {}),
      })), modelCalls: model.requests.length });
  } finally {
    await run.dispose(); await fixture.dispose();
  }
});
