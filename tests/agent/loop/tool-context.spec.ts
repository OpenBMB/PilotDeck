import assert from "node:assert/strict";
import test from "node:test";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import type { AgentTurnCapabilities } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

function config(): AgentRuntimeConfig {
  return { provider: "p", model: "m", cwd: "/workspace", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
  };
}
const now = () => new Date(0);
const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [] } };
function builder(c: AgentRuntimeConfig, services: Partial<AgentTurnCapabilities> = {}) {
  return new ToolContextBuilder(c, {
    planMode: services.planMode, interaction: services.interaction, subagent: services.subagent,
    events: services.events, goal: services.goal, auxiliary: services.model?.auxiliary,
    auditRecorder: services.toolExecution?.auditRecorder, fileHistory: services.toolExecution?.fileHistory,
    fileUpdateNotifier: services.toolExecution?.fileUpdateNotifier,
  }, now);
}

test("minimal tool context preserves defaults without injecting runtime-owned fields", () => {
  const c = config();
  const ctx = builder(c).build(input);
  assert.equal(ctx.sessionId, "s"); assert.equal(ctx.turnId, "t"); assert.equal(ctx.messageId, "t");
  assert.equal(ctx.cwd, c.cwd); assert.equal(ctx.permissionMode, "default");
  assert.equal(ctx.permissionContext.canPrompt, false); assert.equal(ctx.canElicit, false);
  assert.equal(ctx.runMode, "agent"); assert.equal(ctx.subagentDepth, 0); assert.equal(ctx.now, now);
  for (const key of ["model", "subagent", "planTodo", "planDirectory", "goal", "progress", "outputTruncated", "currentToolCallId", "currentPermissionDecision", "executeTool", "readFileState", "writeSnapshots"]) {
    assert.equal(key in ctx, false, key);
  }
});

test("context rebuild reads live config and policy overrides without mutating permission context", () => {
  const c = config(); const b = builder(c, { interaction: { elicitationAvailable: true } });
  const first = b.build(input);
  c.permissionMode = "plan"; c.permissionContext.mode = "plan";
  c.permissionContext.canPrompt = true; c.cwd = "/next"; c.env = { TEST_ENV: "value" };
  const signal = new AbortController().signal;
  const next = b.build({ ...input, execution: { abortSignal: signal }, policy: { canPrompt: false, canElicit: true } });
  assert.equal(first.permissionMode, "default"); assert.equal(first.permissionContext.mode, "default");
  assert.equal(next.permissionMode, "plan"); assert.equal(next.permissionContext.mode, "plan");
  assert.equal(next.cwd, "/next"); assert.equal(next.permissionContext.cwd, "/next");
  assert.equal(next.permissionContext.canPrompt, false); assert.equal(c.permissionContext.canPrompt, true);
  assert.equal(next.canElicit, true); assert.equal(next.abortSignal, signal); assert.equal(next.env?.TEST_ENV, "value");
  assert.equal(b.build(input).permissionContext.canPrompt, true);
});

test("services bind anew for every batch and turn in the original order", () => {
  const calls: unknown[] = []; const events: unknown[] = [];
  const c = config(); c.includeToolProgress = true;
  const services = {
    planMode: {
      planFileManager: { getPlanDirectoryPath: () => { calls.push("directory"); return "/plans"; }, resolvePlanFilePath: (p: string, cwd: string) => `${cwd}/${p}`, readPlanFile: () => "plan" },
      planTodoManager: { forSession: (id: string) => { calls.push(["todo", id]); return { id }; } },
    },
    model: { auxiliary: { forTurn: (binding: unknown) => { calls.push(["model", binding]); return { binding }; } } },
    subagent: { oneShot: { createForkApi: (binding: unknown) => { calls.push(["fork", binding]); return { binding }; } } },
    goal: { forSession: (id: string) => { calls.push(["goal", id]); return { id }; } },
    events: { emit: (e: unknown) => { events.push(e); } },
  } as unknown as Partial<AgentTurnCapabilities>;
  const b = builder(c, services);
  assert.deepEqual(calls, [], "construction must not bind turn services");
  const first = b.build(input); const second = b.build(input);
  const third = b.build({ ...input, turn: { ...input.turn, turnId: "next" }, execution: { workspaceId: "w", storageConfigVersion: "v" } });
  assert.notEqual(first.model, second.model); assert.notEqual(second.model, third.model);
  assert.equal(calls.length, 15);
  assert.deepEqual(calls.slice(10), ["directory", ["todo", "s"], ["model", { sessionId: "s", turnId: "next", projectPath: "/workspace" }], ["fork", { sessionId: "s", turnId: "next", workspaceId: "w", storageConfigVersion: "v", invocationLogSink: undefined }], ["goal", "s"]]);
  assert.equal(first.planDirectory?.resolve("a"), "/workspace/a");
  assert.equal(first.planDirectory?.read("a"), "plan");
  third.progress?.({ type: "tool_progress", sessionId: "tool-session", turnId: "tool-turn", toolCallId: "call", toolName: "read_file", message: "reading", createdAt: "now" });
  assert.deepEqual(events, [{ type: "tool_progress", sessionId: "s", turnId: "next", toolCallId: "call", toolName: "read_file", message: "reading", createdAt: "now" }]);
});

test("context construction errors propagate and optional progress requires opt-in", () => {
  const failure = new Error("binding failed");
  const c = config();
  assert.throws(() => builder(c, { goal: { forSession: () => { throw failure; } } }).build(input), error => error === failure);
  assert.equal(builder(c, { events: { emit: () => {} } }).build(input).progress, undefined);
  c.includeToolProgress = true;
  assert.equal(builder(c).build(input).progress, undefined);
  assert.equal(builder(c).build({ ...input, policy: { canElicit: true } }).canElicit, false);
});

test("optional host services and model hints pass through without cloning or runtime state", () => {
  const c = config();
  c.maxResultBytes = 2048; c.maxOutputTokens = 4096; c.subagentDepth = 2; c.subagentTimeoutMs = 1234;
  c.toolAliases = { read: "read_file" };
  const services = {
    toolExecution: { auditRecorder: {}, fileHistory: {}, fileUpdateNotifier: {} },
    interaction: { elicitation: {}, userDialog: {}, elicitationAvailable: true },
    model: { auxiliary: {} },
  } as unknown as Partial<AgentTurnCapabilities>;
  const ctx = builder(c, services).build(input);
  assert.equal(ctx.auditRecorder, services.toolExecution!.auditRecorder);
  assert.equal(ctx.fileHistory, services.toolExecution!.fileHistory);
  assert.equal(ctx.fileUpdateNotifier, services.toolExecution!.fileUpdateNotifier);
  assert.equal(ctx.elicitation, services.interaction!.elicitation);
  assert.equal(ctx.userDialog, services.interaction!.userDialog);
  assert.equal(ctx.model, services.model!.auxiliary, "unbound auxiliary is the original fallback");
  assert.equal(ctx.canElicit, false, "channel availability alone does not grant elicitation");
  assert.equal(ctx.toolAliases, c.toolAliases);
  assert.equal(ctx.maxResultBytes, 2048); assert.equal(ctx.maxOutputTokens, 4096);
  assert.equal(ctx.subagentDepth, 2); assert.equal(ctx.subagentTimeoutMs, 1234);
});
