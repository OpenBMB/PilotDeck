import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { HostPermissionModeState, applyTrustedPlanModeResult } from "../../src/agent/modules/permission/hostPermissionModeState.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";

function config(mode: "default" | "bypassPermissions" | "plan"): AgentRuntimeConfig {
  return {
    provider: "fixture", model: "fixture", cwd: "/tmp", permissionMode: mode,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }),
  };
}

test("W3 trusted transition owner keeps native and sidecar enter/restore equivalent", async () => {
  const native = config("bypassPermissions");
  const sidecar = config("bypassPermissions");
  const nativeEnter = await createEnterPlanModeTool().execute({}, { permissionMode: "bypassPermissions" } as never);
  const sidecarEnter = await createEnterPlanModeTool().execute({}, { permissionMode: "bypassPermissions" } as never);
  const nativeExit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
  const sidecarExit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
  const state = new HostPermissionModeState(sidecar);

  assert.equal(applyTrustedPlanModeResult(native, structuredClone(nativeEnter.data)), undefined);
  assert.equal(native.permissionMode, "bypassPermissions");
  assert.equal(applyTrustedPlanModeResult(native, nativeEnter.data), "plan");
  state.applyCapabilityResults([{ type: "success", toolCallId: "enter", toolName: "enter_plan_mode", content: [], data: sidecarEnter.data, startedAt: "now", completedAt: "now" }]);
  assert.deepEqual([native.permissionMode, native.permissionContext.mode, native.permissionModeBeforePlan],
    [sidecar.permissionMode, sidecar.permissionContext.mode, sidecar.permissionModeBeforePlan]);

  assert.equal(applyTrustedPlanModeResult(native, nativeExit.data), "bypassPermissions");
  state.applyCapabilityResults([{ type: "success", toolCallId: "exit", toolName: "exit_plan_mode", content: [], data: sidecarExit.data, startedAt: "now", completedAt: "now" }]);
  assert.deepEqual([native.permissionMode, native.permissionContext.mode, native.permissionModeBeforePlan],
    [sidecar.permissionMode, sidecar.permissionContext.mode, sidecar.permissionModeBeforePlan]);
  assert.equal(applyTrustedPlanModeResult(native, nativeExit.data), undefined);
});

test("W3 authenticated default selection does not restore a trusted plan base", () => {
  const host = config("bypassPermissions");
  const state = new HostPermissionModeState(host);
  state.applyTurnInput({ permissionMode: "plan", basePermissionMode: "bypassPermissions" });
  state.applyTurnInput({ permissionMode: "default" });
  assert.equal(host.permissionMode, "default");
  assert.equal(host.permissionContext.mode, "default");
  assert.equal(host.permissionModeBeforePlan, undefined);
});

test("W3 trusted plan entry replaces stale saved base after a turn override", async () => {
  const host = config("default");
  const state = new HostPermissionModeState(host);
  state.applyTurnInput({ permissionMode: "plan", basePermissionMode: "default" });
  state.applyTurnInput({ permissionMode: "bypassPermissions" });
  const enter = await createEnterPlanModeTool().execute({}, { permissionMode: "bypassPermissions" } as never);
  const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
  assert.equal(applyTrustedPlanModeResult(host, enter.data), "plan");
  assert.equal(applyTrustedPlanModeResult(host, exit.data), "bypassPermissions");
  assert.equal(host.permissionModeBeforePlan, undefined);
});
