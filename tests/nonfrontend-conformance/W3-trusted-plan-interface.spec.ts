import assert from "node:assert/strict";
import test from "node:test";
import { createEnterPlanModeTool, createExitPlanModeTool, consumeTrustedPlanModeRequest } from "../../src/tool/builtin/planMode.js";
import { HostPermissionModeState } from "../../src/agent/modules/permission/hostPermissionModeState.js";
import type { PilotDeckToolResult, PilotDeckToolRuntimeContext } from "../../src/tool/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";

function context(mode: "default" | "plan" | "bypassPermissions", action = "execute_plan"): PilotDeckToolRuntimeContext {
  return {
    sessionId: "session", turnId: "turn", cwd: process.cwd(), workspaceRoot: process.cwd(),
    permissionMode: mode,
    permissionContext: { mode, rules: { allow: [], deny: [], ask: [] } },
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan\nImplement." },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action } }) },
  } as unknown as PilotDeckToolRuntimeContext;
}

function result(data: unknown): PilotDeckToolResult {
  return { type: "success", toolCallId: "call", toolName: "enter_plan_mode", content: [], data,
    startedAt: "now", completedAt: "now" } as PilotDeckToolResult;
}

test("W3 trusted plan interface restores bypass from host state and never trusts the public field", async () => {
  const config = { permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions" } } as AgentRuntimeConfig;
  const state = new HostPermissionModeState(config);
  const enter = await createEnterPlanModeTool().execute({}, context("bypassPermissions"));
  (enter.data as Record<string, unknown>).requestedMode = "bypassPermissions";
  state.applyCapabilityResults([result(enter.data)]);
  assert.equal(config.permissionMode, "plan");
  assert.equal(config.permissionContext.mode, "plan");
  assert.equal(config.permissionModeBeforePlan, "bypassPermissions");
  const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, context("plan"));
  state.applyCapabilityResults([result(exit.data)]);
  assert.equal(config.permissionMode, "bypassPermissions");
  assert.equal(config.permissionContext.mode, "bypassPermissions");
  assert.equal(config.permissionModeBeforePlan, undefined);
  state.applyCapabilityResults([result(enter.data), result(exit.data)]);
  assert.equal(config.permissionMode, "bypassPermissions");
});

test("W3 trusted plan interface ignores failed results and non-approved exits with one original token consumption", async () => {
  const config = { permissionMode: "default", permissionContext: { mode: "default" } } as AgentRuntimeConfig;
  const state = new HostPermissionModeState(config);
  const enter = await createEnterPlanModeTool().execute({}, context("default"));
  state.applyCapabilityResults([{ ...result(enter.data), type: "error" } as PilotDeckToolResult]);
  assert.equal(config.permissionMode, "default");
  assert.equal(consumeTrustedPlanModeRequest(structuredClone(enter.data)), undefined);
  assert.equal(consumeTrustedPlanModeRequest(enter.data), "plan");
  assert.equal(consumeTrustedPlanModeRequest(enter.data), undefined);
  for (const action of ["continue_planning", "unknown"]) {
    const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, context("plan", action));
    assert.equal(consumeTrustedPlanModeRequest(exit.data), undefined);
  }
  for (const data of [null, false, "plan", { requestedMode: "plan" }, { requestedMode: "default" }, { requestedMode: "bypassPermissions" }]) {
    assert.equal(consumeTrustedPlanModeRequest(data), undefined);
  }
});
