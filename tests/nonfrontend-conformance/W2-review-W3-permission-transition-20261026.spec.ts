import assert from "node:assert/strict";
import test from "node:test";
import {
  HostPermissionModeState,
  applyPermissionModeTransition,
  applyTrustedPlanModeResult,
  createHostPermissionModeResultObserver,
} from "../../src/agent/modules/permission/index.js";
import { consumeTrustedPlanModeRequest, createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";

function config(mode: "default" | "plan" | "bypassPermissions"): AgentRuntimeConfig {
  return { permissionMode: mode, permissionContext: { mode } } as AgentRuntimeConfig;
}
async function enter() {
  return createEnterPlanModeTool().execute({}, { permissionMode: "default" } as never);
}
async function exit() {
  return createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
}
function result(data: unknown): PilotDeckToolResult {
  return { type: "success", toolCallId: "call", toolName: "mode", content: [], data, startedAt: "now", completedAt: "now" };
}

test("reviewer W3 trusted owner handles reentry and restores each supported base exactly once", async () => {
  for (const base of ["default", "bypassPermissions"] as const) {
    const state = config(base);
    const first = await enter(), repeated = await enter(), leave = await exit();
    assert.equal(applyTrustedPlanModeResult(state, first.data), "plan");
    assert.equal(applyTrustedPlanModeResult(state, repeated.data), "plan");
    assert.equal(state.permissionModeBeforePlan, base);
    assert.equal(applyTrustedPlanModeResult(state, leave.data), base);
    assert.equal(state.permissionContext.mode, base);
    assert.equal(state.permissionModeBeforePlan, undefined);
    assert.equal(consumeTrustedPlanModeRequest(first.data), undefined);
    assert.equal(consumeTrustedPlanModeRequest(repeated.data), undefined);
    assert.equal(consumeTrustedPlanModeRequest(leave.data), undefined);
    assert.equal(applyTrustedPlanModeResult(state, leave.data), undefined);
  }
});

test("reviewer host observer consumes original data before wire clone and failed results do not consume", async () => {
  const host = config("bypassPermissions"), kernel = config("default");
  const observer = createHostPermissionModeResultObserver(new HostPermissionModeState(host));
  const original = await enter();
  observer.onCapabilityResults([{ ...result(original.data), type: "error" } as PilotDeckToolResult]);
  assert.equal(host.permissionMode, "bypassPermissions");
  observer.onCapabilityResults([result(structuredClone(original.data)), result({ requestedMode: "plan" })]);
  assert.equal(host.permissionMode, "bypassPermissions");
  observer.onCapabilityResults([result(original.data)]);
  assert.equal(host.permissionMode, "plan");
  assert.equal(consumeTrustedPlanModeRequest(original.data), undefined);
  assert.equal(applyTrustedPlanModeResult(kernel, structuredClone(original.data)), undefined);
  assert.equal(kernel.permissionMode, "default");
  const leave = await exit();
  observer.onCapabilityResults([result(leave.data)]);
  assert.equal(host.permissionMode, "bypassPermissions");
  observer.onCapabilityResults([result(leave.data)]);
  assert.equal(host.permissionMode, "bypassPermissions");
});

test("reviewer explicit default turn policy replaces plan instead of restoring old bypass", () => {
  const host = config("bypassPermissions");
  const state = new HostPermissionModeState(host);
  state.applyTurnInput({ permissionMode: "plan", basePermissionMode: "bypassPermissions" });
  state.applyTurnInput({ permissionMode: "default" });
  assert.equal(host.permissionMode, "default", "authenticated turn policy explicitly selected default");
  assert.equal(host.permissionContext.mode, "default");
});

test("reviewer fresh trusted plan entry restores the actual preceding mode after turn policy override", async () => {
  const host = config("default");
  const state = new HostPermissionModeState(host);
  state.applyTurnInput({ permissionMode: "plan", basePermissionMode: "default" });
  state.applyTurnInput({ permissionMode: "bypassPermissions" });
  const first = await enter(), leave = await exit();
  assert.equal(applyTrustedPlanModeResult(host, first.data), "plan");
  assert.equal(applyTrustedPlanModeResult(host, leave.data), "bypassPermissions", "new plan cycle must restore its immediate pre-plan mode");
});

test("reviewer authenticated primitive updates both live mode surfaces", () => {
  const host = config("default");
  assert.equal(applyPermissionModeTransition(host, "plan"), "plan");
  assert.equal(host.permissionContext.mode, "plan");
  assert.equal(applyPermissionModeTransition(host, "default"), "default");
  assert.equal(host.permissionContext.mode, "default");
  assert.equal(host.permissionModeBeforePlan, undefined);
});
