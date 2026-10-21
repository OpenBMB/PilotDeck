import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("routine host statuses remain neutral, error and failed-hook statuses remain barriers", async () => {
  for (const mode of ["routine", "failed-hook", "delivery-failure", "error"] as const) {
    let aborts = 0; let updates = 0;
    const adapter = new AcpGatewayAdapter({ projectKey: "/project",
      async prepareSession(input) { return input; }, async sendUpdate() { updates++; },
      gateway: { async newSession() { return { sessionKey: "session" }; }, async closeSession() {},
        async abortTurnWithConfirmation(input) { aborts++; return { ...input, request: "requested", cleanup: "normal_path_completed" }; },
        async *submitTurn(input): AsyncIterable<GatewayEvent> {
          const runId = input.runId;
          if (mode === "routine") {
            yield { type: "agent_status", event: "hook_execution_started", runId };
            yield { type: "agent_status", event: "hook_execution_completed", detail: { outcome: "success" }, runId };
            yield { type: "agent_status", event: "turn_continued", detail: { reason: "next_turn" }, runId };
          } else if (mode === "failed-hook") yield { type: "agent_status", event: "hook_execution_completed", detail: { outcome: "error" }, runId };
          else if (mode === "delivery-failure") yield { type: "agent_status", event: "gateway_delivery_failed", runId };
          else yield { type: "error", message: "failed", recoverable: false, runId };
          yield { type: "assistant_text_delta", runId, text: "answer", blockId: "text",
            timeline: { version: 1, turnId: runId!, id: "text", order: 0, revision: 1, offset: 0 } };
          yield { type: "turn_completed", runId, resultType: "success", finishReason: "completed", usage: {} };
        } } });
    adapter.initialize({ protocolVersion: 1 });
    const session = await adapter.newSession({ cwd: "/project", mcpServers: [] });
    const prompting = adapter.prompt({ ...session, prompt: [{ type: "text", text: "fixed" }] });
    if (mode === "routine") { assert.deepEqual(await prompting, { stopReason: "end_turn" }); assert.equal(updates, 1); assert.equal(aborts, 0); await adapter.dispose(); }
    else { await assert.rejects(prompting, { code: "result_unknown" }); assert.equal(updates, 0); assert.equal(aborts, 1);
      await assert.rejects(adapter.dispose(), { code: "result_unknown" }); }
  }
});
