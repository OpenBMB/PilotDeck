import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { applyTrustedPlanModeResults, hostAdapters } from "../../src/agent/loop/plugins/builtin/hostAdapters.js";
import { createEnterPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";

function config(): AgentRuntimeConfig {
  return { provider: "fixture", model: "fixture", cwd: "/tmp", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
}
function success(data: unknown): PilotDeckToolResult {
  return { type: "success", toolCallId: "call", toolName: "enter_plan_mode", data, content: [], startedAt: "now", completedAt: "now" };
}

test("W3 native plan transition precedes failing observer and keeps original result with one event", async () => {
  const state = config();
  const enter = await createEnterPlanModeTool().execute({}, { permissionMode: "default" } as never);
  const original = success(enter.data);
  const observations: { mode: string; contextMode: string; cloned: boolean; replay: string[] }[] = [];
  const execution = new ToolExecution({ executeAll: async () => [original] }, () => new Date(), undefined, {
    onToolResults({ results }) {
      observations.push({ mode: state.permissionMode, contextMode: state.permissionContext.mode,
        cloned: results[0] !== original, replay: applyTrustedPlanModeResults(state, results) });
      throw new Error("optional observer failed");
    },
  }, state);
  const run = async () => {
    const iterator = execution.executeToolsWithEventPump([], {} as never, { sessionId: "session", turnId: "turn", runId: "run" });
    const events = [];
    while (true) {
      const next = await iterator.next();
      if (next.done) { assert.equal(next.value[0], original); return events; }
      events.push(next.value);
    }
  };
  assert.deepEqual(await run(), [{ type: "mode_change_requested", sessionId: "session", turnId: "turn", mode: "plan" }]);
  assert.deepEqual(await run(), []);
  assert.deepEqual(observations, [
    { mode: "plan", contextMode: "plan", cloned: true, replay: [] },
    { mode: "plan", contextMode: "plan", cloned: true, replay: [] },
  ]);
  assert.equal(state.permissionMode, "plan");
});

test("W3 native failed result cannot apply a token and afterToolCommit never consumes original authority", async () => {
  const state = config();
  const enter = await createEnterPlanModeTool().execute({}, { permissionMode: "default" } as never);
  const original = success(enter.data);
  assert.deepEqual(applyTrustedPlanModeResults(state, [{ ...original, type: "error" } as PilotDeckToolResult]), []);
  const plugin = hostAdapters({ config: state } as never, []).find(entry => entry.id === "host.tool-results")!;
  const instance = await plugin.create({} as never);
  const hook = instance.hooks!.afterToolCommit!({ sessionId: "session", turnId: "turn", results: [original] } as never) as AsyncGenerator;
  const effects = [];
  for await (const effect of hook) effects.push(effect);
  assert.deepEqual(effects, []);
  assert.equal(state.permissionMode, "default");
  assert.deepEqual(applyTrustedPlanModeResults(state, [original]), ["plan"]);
  assert.deepEqual(applyTrustedPlanModeResults(state, [original]), []);
});
