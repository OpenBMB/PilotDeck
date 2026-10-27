import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { createDefaultSidecarTurnComposition } from "../../src/agent/modules/transport/sidecarTurnComposition.js";
import { createSidecarDefaultModuleDispatcher } from "../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HostSteerCommit } from "../../src/agent/modules/steer/HostSteerCommit.js";
import { applyTrustedPlanModeResult } from "../../src/agent/modules/permission/index.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";

function config(): AgentRuntimeConfig {
  return { provider: "p", model: "m", cwd: "/tmp", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "bypassPermissions", canPrompt: false }) };
}

async function result(action: "enter" | "exit"): Promise<Extract<PilotDeckToolResult, { type: "success" }>> {
  const output = action === "enter"
    ? await createEnterPlanModeTool().execute({}, { permissionMode: "bypassPermissions" } as never)
    : await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
      permissionMode: "plan", planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
      elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
    } as never);
  return { type: "success", toolCallId: "call", toolName: `${action}_plan_mode`, content: [],
    data: output.data, startedAt: "now", completedAt: "now" };
}

test("native execution consumes original trusted data before cloned observation exactly once", async () => {
  const state = config();
  const modes: string[] = [];
  let observed = 0;
  for (const action of ["enter", "enter", "exit"] as const) {
    const original = await result(action);
    const expected = action === "enter" ? "plan" : "bypassPermissions";
    const execution = new ToolExecution({ executeAll: async () => [original] }, () => new Date(), undefined, {
      onToolResults({ results }) {
        observed++;
        assert.equal(results[0].type, "success");
        if (results[0].type !== "success") throw new Error("Expected successful original result");
        assert.equal(state.permissionMode, expected);
        assert.equal(state.permissionContext.mode, expected);
        assert.notEqual(results[0].data, original.data);
        assert.equal(applyTrustedPlanModeResult(state, results[0].data), undefined);
        assert.equal(applyTrustedPlanModeResult(state, original.data), undefined, "token already consumed before observer");
      },
    }, state);
    const iterator = execution.executeToolsWithEventPump([{ id: "call", name: original.toolName, input: {} }], {} as never,
      { sessionId: "s", turnId: "t", runId: "r" });
    while (true) { const next = await iterator.next(); if (next.done) { assert.equal(next.value[0], original); break; }
      if (next.value.type === "mode_change_requested") modes.push(next.value.mode); }
    assert.equal(state.permissionModeBeforePlan, action === "enter" ? "bypassPermissions" : undefined);
  }
  assert.deepEqual(modes, ["plan", "plan", "bypassPermissions"]);
  assert.equal(observed, 3);
});

for (const operation of ["execute", "execute_batch"] as const) {
  test(`sidecar ${operation} default composition consumes original trusted data before response serialization`, async () => {
    const state = config();
    let original = await result("enter");
    const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };
    const modules = createSidecarModuleComposition({
      model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream() {} },
      toolExecution: { list: () => [], executeAll: async () => [original] },
    });
    const turn = createDefaultSidecarTurnComposition({ config: state, modules }).forTurn(input);
    let observed = 0;
    const dispatcher = createSidecarDefaultModuleDispatcher({ config: state, input, modules,
      checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, value => value),
      planTodoHandler: turn.planTodoHandler, capabilityResultObserver: {
        async onCapabilityResults(results) {
          assert.equal(results[0], original);
          assert.equal(results[0].type, "success");
          if (results[0].type !== "success") throw new Error("Expected successful original result");
          assert.equal(results[0].data, original.data);
          await turn.capabilityResultObserver.onCapabilityResults(results);
          observed++;
          assert.equal(applyTrustedPlanModeResult(state, original.data), undefined);
        },
      } });
    try {
      for (const action of ["enter", "enter", "exit"] as const) {
        original = await result(action);
        const response = await dispatcher.handlers.capability!({ kind: "request", method: "module_call", module: "capability",
          runId: "r", operationId: "o", requestId: `request-${observed}`, messageId: `message-${observed}`,
          payload: { operation, toolCallId: "call", name: original.toolName, arguments: {},
            calls: [{ toolCallId: "call", name: original.toolName, arguments: {} }] } });
        const returned = operation === "execute" ? response : (response.results as PilotDeckToolResult[])[0];
        assert.equal(returned, original);
        const expected = action === "enter" ? "plan" : "bypassPermissions";
        assert.equal(state.permissionMode, expected);
        assert.equal(state.permissionContext.mode, expected);
        assert.equal(state.permissionModeBeforePlan, action === "enter" ? "bypassPermissions" : undefined);
        assert.equal(applyTrustedPlanModeResult(state, structuredClone(original.data)), undefined);
      }
      assert.equal(observed, 3);
    } finally { await dispatcher.dispose(); }
  });
}

test("native caller refuses failed results without consuming their trusted data", async () => {
  const state = config();
  const original = await result("enter");
  const failed: PilotDeckToolResult = { ...original, type: "error", error: { code: "tool_execution_failed", message: "fixture failure" } };
  const execution = new ToolExecution({ executeAll: async () => [failed] }, () => new Date(), undefined, undefined, state);
  const iterator = execution.executeToolsWithEventPump([{ id: "call", name: failed.toolName, input: {} }], {} as never,
    { sessionId: "s", turnId: "t", runId: "r" });
  while (!(await iterator.next()).done) { /* Drain original execution. */ }
  assert.equal(state.permissionMode, "bypassPermissions");
  assert.equal(applyTrustedPlanModeResult(state, original.data), "plan");
});
