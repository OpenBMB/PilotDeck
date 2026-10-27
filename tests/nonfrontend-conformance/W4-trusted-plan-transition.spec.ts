import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";

for (const baseMode of ["default", "bypassPermissions"] as const) {
  test(`W4 native tool boundary consumes trusted plan authority before clone and restores ${baseMode}`, async () => {
    const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: baseMode,
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: baseMode, bypassAvailable: true, canPrompt: false }) };
    let result: PilotDeckToolResult;
    const observed: string[] = [];
    const execution = new ToolExecution({ executeAll: async () => [result] }, () => new Date(), undefined, {
      onToolResults({ results }) {
        observed.push(config.permissionMode);
        assert.notEqual(results[0], result);
        if (results[0].type === "success" && result.type === "success") assert.notEqual(results[0].data, result.data);
      },
    }, config);
    const success = (data: unknown): PilotDeckToolResult => ({ type: "success", toolCallId: "call", toolName: "enter_plan_mode",
      data, content: [], startedAt: "now", completedAt: "now" });
    const run = async () => {
      const events = [];
      const iterator = execution.executeToolsWithEventPump([], {} as never, { sessionId: "s", turnId: "t", runId: "r" });
      for await (const event of iterator) events.push(event);
      return events;
    };
    const enter = await createEnterPlanModeTool().execute({}, { permissionMode: baseMode } as never);
    result = success(structuredClone(enter.data));
    assert.deepEqual(await run(), []);
    result = success({ requestedMode: "plan" });
    assert.deepEqual(await run(), []);
    assert.equal(config.permissionMode, baseMode);
    result = success(enter.data);
    assert.deepEqual((await run()).map(event => event.type), ["mode_change_requested"]);
    assert.equal(config.permissionMode, "plan");
    assert.equal(config.permissionModeBeforePlan, baseMode);
    const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
      permissionMode: "plan", turnId: "t", cwd: "/tmp",
      planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan\nImplement." },
      elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) },
    } as never);
    result = success(exit.data);
    await run();
    assert.equal(config.permissionMode, baseMode);
    assert.equal(config.permissionContext.mode, baseMode);
    assert.equal(config.permissionModeBeforePlan, undefined);
    result = success(enter.data);
    assert.deepEqual(await run(), []);
    result = success({ requestedMode: "bypassPermissions" });
    assert.deepEqual(await run(), []);
    assert.equal(config.permissionMode, baseMode);
    assert.deepEqual(observed, [baseMode, baseMode, "plan", baseMode, baseMode, baseMode]);
  });
}

for (const baseMode of ["default", "bypassPermissions"] as const) {
  test(`W4 actual native Loop applies original enter exit once and ignores forged cloned mode (${baseMode})`, async () => {
    const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: baseMode,
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: baseMode, bypassAvailable: true, canPrompt: false }) };
    let calls = 0;
    const before: string[] = [];
    const observed: string[] = [];
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
      model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; },
        async *stream() {
          calls++;
          if (calls <= 4) {
            yield { type: "tool_call_end", toolCall: { id: `call-${calls}`, name: calls === 2 ? "exit_plan_mode" : "enter_plan_mode", input: {} } };
            yield { type: "message_end", finishReason: "tool_call" };
          } else { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; }
        } },
      toolExecution: { list: () => [], async executeAll(toolCalls) {
        before.push(config.permissionMode);
        const output = calls === 2
          ? await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, { permissionMode: "plan", turnId: "t", cwd: "/tmp",
              planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan\nImplement." },
              elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) } } as never)
          : await createEnterPlanModeTool().execute({}, { permissionMode: baseMode } as never);
        const data = calls === 3 ? structuredClone(output.data) : calls === 4 ? { requestedMode: "bypassPermissions" } : output.data;
        return toolCalls.map(call => ({ type: "success" as const, toolCallId: call.id, toolName: call.name,
          content: output.content, data, startedAt: "now", completedAt: "now" }));
      } },
    }, toolResultObserver: { onToolResults() { observed.push(config.permissionMode); } } }));
    const modes: string[] = [];
    for await (const event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "run" }] }] } })) {
      if (event.type === "mode_change_requested") modes.push(event.mode);
    }
    assert.equal(calls, 5);
    assert.deepEqual(before, [baseMode, "plan", baseMode, baseMode]);
    assert.deepEqual(observed, ["plan", baseMode, baseMode, baseMode]);
    assert.deepEqual(modes, ["plan", baseMode]);
    assert.equal(config.permissionMode, baseMode);
    assert.equal(config.permissionModeBeforePlan, undefined);
  });
}
