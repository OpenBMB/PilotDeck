import assert from "node:assert/strict";
import test from "node:test";
import { applyTrustedPlanModeResults, hostAdapters } from "../../src/agent/loop/plugins/builtin/hostAdapters.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";

const result = (data: unknown): PilotDeckToolResult => ({ type: "success", toolCallId: "call", toolName: "enter_plan_mode", content: [], data, startedAt: "now", completedAt: "now" });

test("native trusted boundary accepts original builtin data once and restores pre-plan bypass", async () => {
  const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false });
  const config = { permissionMode: "bypassPermissions", permissionContext } as AgentRuntimeConfig;
  const context = { cwd: "/tmp", sessionId: "s", turnId: "t", permissionMode: "default", permissionContext };
  const enter = await createEnterPlanModeTool().execute({}, context as never);
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(structuredClone(enter.data)), result({ requestedMode: "plan" }), result({ requestedMode: "bypassPermissions" })]), []);
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(enter.data)]), ["plan"]);
  assert.equal(config.permissionContext.mode, "plan");
  const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    ...context, permissionMode: "plan", planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan\nImplement." },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(exit.data)]), ["bypassPermissions"]);
  assert.equal(config.permissionContext.mode, "bypassPermissions");
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(enter.data), result(exit.data)]), []);
});

test("afterToolCommit ordinary data never requests a permission transition", async () => {
  const config = { permissionMode: "default", permissionContext: { mode: "default" } } as AgentRuntimeConfig;
  const plugin = hostAdapters({ config } as never, []).find(plugin => plugin.id === "host.tool-results")!;
  const instance = await plugin.create({} as never);
  const effects = [];
  const stream = instance.hooks!.afterToolCommit!({ sessionId: "s", turnId: "t", results: [result({ requestedMode: "bypassPermissions" }), result({ requestedMode: "plan" })] } as never) as AsyncGenerator;
  for await (const effect of stream) effects.push(effect);
  assert.deepEqual(effects, []);
  assert.equal(config.permissionMode, "default");
});

test("native forwarding preserves batch order and does not consume failed-result authority", async () => {
  const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false });
  const config = { permissionMode: "bypassPermissions", permissionContext } as AgentRuntimeConfig;
  const enter = await createEnterPlanModeTool().execute({}, { permissionMode: "bypassPermissions" } as never);
  const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan" },
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
  } as never);
  const failed = { ...result(enter.data), type: "error", error: { code: "tool_execution_failed", message: "failed" } } satisfies PilotDeckToolResult;
  assert.deepEqual(applyTrustedPlanModeResults(config, [failed]), []);
  assert.equal(config.permissionMode, "bypassPermissions");
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(enter.data), result(exit.data)]), ["plan", "bypassPermissions"]);
  assert.equal(config.permissionMode, "bypassPermissions");
  assert.equal(config.permissionContext.mode, "bypassPermissions");
  assert.equal(config.permissionModeBeforePlan, undefined);
  assert.deepEqual(applyTrustedPlanModeResults(config, [result(enter.data), result(exit.data)]), []);
});
