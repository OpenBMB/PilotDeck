import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultRequestPolicy } from "../../../src/agent/request/DefaultRequestPolicy.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { AgentLoopRequestBuilder } from "../../../src/agent/loop/model/AgentLoopRequestBuilder.js";
import { AgentLoopModelState } from "../../../src/agent/loop/model/AgentLoopModelState.js";
import { LifecycleDispatcher } from "../../../src/agent/loop/lifecycleDispatch.js";
import { createHostPlanTodoPort, createPlanTodoResultObserver } from "../../../src/agent/modules/capability/hostPlanTodoPort.js";
import { createPlanTodoSnapshot } from "../../../src/plan-todo/projection/PlanTodoProjection.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentContextPrepareInput } from "../../../src/context/ContextRuntime.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { PilotDeckToolDefinition } from "../../../src/tool/index.js";

function config(): AgentRuntimeConfig {
  return {
    provider: "anthropic", model: "test", cwd: "/workspace", permissionMode: "default",
    appendSystemPrompt: "session addendum", planModeInstructions: "plan instructions",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
  };
}
function tool(name: string, interactive = false): PilotDeckToolDefinition {
  return { name, description: name, kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => true, isConcurrencySafe: () => true, requiresUserInteraction: () => interactive,
    execute: async () => ({ content: [] }),
  };
}
function preparation(c: AgentRuntimeConfig): AgentContextPrepareInput {
  return { sessionId: "s", turnId: "t", cwd: c.cwd, provider: c.provider, model: c.model,
    permissionMode: c.permissionMode, additionalWorkingDirectories: [], messages: [], tools: [], appendSystemPrompt: c.appendSystemPrompt };
}

test("request policy preserves interaction and plan-tool gates across all capability combinations", async () => {
  const definitions = [tool("read_file"), tool("ask_user_question", true), tool("dialog", true), tool("enter_plan_mode"), tool("exit_plan_mode")];
  for (const available of [false, true]) for (const canPrompt of [false, true]) {
    for (const canElicit of [false, true]) for (const allowPlanModeTools of [false, true]) {
      const c = config();
      const policy = createDefaultRequestPolicy(c, { tools: { list: () => definitions }, interaction: { elicitationAvailable: available }, planMode: {} });
      const result = await policy.prepare(preparation(c), { canPrompt, canElicit, allowPlanModeTools });
      assert.deepEqual(result.tools.map(t => t.name), [
        "read_file",
        ...(canPrompt || (canElicit && available) ? ["ask_user_question"] : []),
        ...(canPrompt ? ["dialog"] : []),
        ...(allowPlanModeTools && canPrompt ? ["enter_plan_mode"] : []),
        ...(allowPlanModeTools ? ["exit_plan_mode"] : []),
      ]);
    }
  }
});

test("ask policy refreshes the catalog before selecting tools and leaves original schemas untouched", async () => {
  const c = config(); c.runMode = "ask";
  const definitions = [tool("read_file"), tool("write_file"), tool("bash"), tool("agent")];
  const before = definitions.map(t => ({ description: t.description, schema: t.inputSchema }));
  let refreshed = false;
  const policy = createDefaultRequestPolicy(c, {
    tools: { refresh: async () => { refreshed = true; return definitions; }, list: () => { assert.equal(refreshed, true); return definitions; } },
    interaction: {}, planMode: {},
  });
  const result = await policy.prepare(preparation(c));
  assert.deepEqual(result.tools.map(t => t.name), ["read_file", "bash", "agent"]);
  assert.match(result.tools[1].description ?? "", /ASK MODE/);
  assert.notDeepEqual(result.tools[2].inputSchema, definitions[3].inputSchema);
  assert.deepEqual(definitions.map(t => ({ description: t.description, schema: t.inputSchema })), before);
});

test("request and budget preview share live plan projection without committing state or duplicating reminders", async () => {
  const c = config(); c.permissionMode = "plan"; c.permissionContext.mode = "plan";
  const approved = { ...createPlanTodoSnapshot(), approvedPlan: "Inspect then implement", requiresInitialization: true };
  let snapshot: ReturnType<typeof createPlanTodoSnapshot> = approved;
  let hostReads = 0;
  const todos = createHostPlanTodoPort(async request => {
    assert.equal(request.payload.method, "read", "request construction must never write plan state");
    hostReads++;
    return { kind: "response", messageId: "snapshot", inReplyTo: request.requestId, ok: true, payload: { snapshot } };
  }, { runId: "r", operationId: "o" });
  await todos.initialize("s", "t");
  const previews: Array<boolean | undefined> = [];
  const events: unknown[] = [];
  const capabilities = createSidecarAgentTurnCapabilities(c, {
    ports: { model: { prepare: async ({ request }) => ({ provider: request.provider, model: request.model, request }), stream: async function* () {} },
      toolExecution: { list: () => [tool("read_file")], executeAll: async () => [] } },
    planTodoManager: todos,
    eventEmitter: event => { events.push(event); },
    context: { async prepareForModel(input) {
      previews.push(input.previewOnly);
      return { messages: input.messages, tools: input.tools, systemPrompt: input.appendSystemPrompt,
        systemPromptParts: [], boundaries: [], diagnostics: [], cacheBreakpoints: [99],
        cachePlan: { provider: c.provider, model: c.model, system: true, tools: false, messages: [99], fingerprint: "old", generation: 1 } };
    } },
  });
  const requests = new AgentLoopRequestBuilder(c, { requestPolicy: capabilities.requestPolicy,
    contextPreparation: capabilities.contextPreparation, model: capabilities.model,
    modelState: new AgentLoopModelState(c, capabilities.model.metadata), lifecycle: new LifecycleDispatcher(c, undefined), events: capabilities.events });
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "inspect" }] }] } };
  const history = structuredClone(input.turn.messages);
  const actual = await requests.createModelRequest(history, input);
  const preview = await requests.createBudgetRequest(input, history, { reservedOutputTokens: 0 });
  assert.deepEqual(actual, preview);
  assert.match(actual.systemPrompt ?? "", /^session addendum\n\nplan instructions\n\n/);
  assert.match(actual.systemPrompt ?? "", /Before using any non-read-only tool/);
  assert.equal(actual.messages.filter(m => m.metadata?.purpose === "plan_mode_reminder").length, 1);
  assert.deepEqual(actual.cacheBreakpoints, [0, 1]);
  assert.deepEqual(history, input.turn.messages);
  assert.deepEqual(previews, [undefined, true]);
  assert.equal(events.length, 1);
  const budgetPreparation = await requests.createBudgetPreparation(history, input);
  assert.equal(budgetPreparation.previewOnly, true);
  assert.equal("abortSignal" in budgetPreparation, false);
  assert.equal(budgetPreparation.messages.some(m => m.metadata?.purpose === "plan_mode_reminder"), false);
  assert.equal(hostReads, 1);
  assert.deepEqual(todos.forSession("s").getSnapshot(), approved);

  snapshot = createPlanTodoSnapshot();
  await createPlanTodoResultObserver({ planTodo: todos, sessionId: "s", turnId: "t" }).onToolResults({ sessionId: "s", turnId: "t", results: [] });
  c.permissionMode = "default"; c.permissionContext.mode = "default";
  const next = await requests.createBudgetRequest(input, history, { reservedOutputTokens: 0 });
  assert.equal(next.systemPrompt, "session addendum");
  assert.deepEqual(next.messages, history);
  assert.equal(events.length, 1);
  assert.equal(capabilities.toolContext.build(input).permissionMode, "default");
  assert.notEqual(capabilities.toolContext.build(input).planTodo, capabilities.toolContext.build({ turn: { ...input.turn, sessionId: "other" } }).planTodo);
});
