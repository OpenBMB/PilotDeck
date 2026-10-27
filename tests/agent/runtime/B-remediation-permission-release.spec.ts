import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createGatewayTurnExecution } from "../../../src/agent/runtime/GatewayTurnExecution.js";
import type { GatewayEvent } from "../../../src/gateway/protocol/types.js";
import { readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, gate, toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

test("native tool permission cancellation drains with no effect and cold approval cannot restart it", { timeout: 45000 }, async () => {
  const requested = gate();
  const model = new ChainModel(async function* () {
    yield* toolResponse("write_file", { file_path: "approval.txt", content: "only after permission" });
  });
  const fixture = await createChainFixture("B-permission-release", model);
  const sessionKey = "B:native-permission";
  let waiting: Extract<GatewayEvent, { type: "permission_request" }> | undefined;
  const run = createGatewayTurnExecution({ gateway: fixture.local.gateway,
    input: { sessionKey, projectKey: fixture.root, workspaceCwd: fixture.root, channelKey: "test",
      runId: "permission-wait-run", message: "Write after approval", mode: "default", canPrompt: true },
    onEvent(event) {
      if (event.type === "permission_request") { waiting = structuredClone(event); requested.resolve(); }
    },
  });
  try {
    await Promise.race([requested.promise, run.finished.then(outcome => {
      throw new Error(`Turn finished before requesting permission: ${JSON.stringify(outcome)}`);
    })]);
    assert.ok(waiting);
    assert.equal(waiting.toolName, "write_file");
    assert.equal(fixture.effects.writes, 0);
    const cancellation = await run.cancel("a2a_permission_suspended");
    assert.deepEqual(cancellation, { sessionKey, runId: "permission-wait-run", request: "requested", cleanup: "normal_path_completed" });
    const outcome = await run.finished;
    assert.equal(outcome.kind, "terminal");
    if (outcome.kind === "terminal") assert.equal(outcome.terminal.resultType, "aborted");
    assert.equal((await fixture.local.gateway.listPermissions!({ sessionKey })).requests.length, 0);
    assert.equal(fixture.effects.writes, 0); assert.equal(model.requests.length, 1);
    await assert.rejects(access(join(fixture.workspaces[0], "approval.txt")), { code: "ENOENT" });
    const before = await readAgentProjectSessionPersistence({ projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey });
    assert.equal(before.entries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(before.entries.filter(entry => entry.type === "permission_started").length, 1);
    assert.equal(before.entries.filter(entry => entry.type === "tool_result_message").length, 1);
    await fixture.restart();
    assert.deepEqual(await fixture.local.gateway.permissionDecide({ sessionKey, requestId: waiting.requestId,
      decision: "allow", remember: false }), { delivered: false });
    assert.equal(fixture.effects.writes, 0); assert.equal(model.requests.length, 1);
    await fixture.artifact({ cancellation, waiting, outcome,
      entries: before.entries.filter(entry => ["tool_call", "permission_started", "permission_completed", "permission_failed",
        "tool_result_message", "agent_loop_operation_started", "agent_loop_operation_terminal", "turn_result"].includes(entry.type)) });
  } finally { await run.dispose(); await fixture.dispose(); }
});
