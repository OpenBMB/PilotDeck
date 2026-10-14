import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import { parseHooksConfig } from "../../../src/extension/hooks/config/parseHooksConfig.js";
import { HookRuntime } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime, emptyLifecycleDispatchResult, type LifecycleDispatchInput, type LifecycleDispatchResult } from "../../../src/lifecycle/index.js";
import type { CanonicalMessage, CanonicalModelEvent } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const message = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }] });
const done: CanonicalModelEvent[] = [{ type: "text_delta", text: "done" }, { type: "message_end", finishReason: "stop" }];
function fixture(hook?: (input: LifecycleDispatchInput) => Promise<LifecycleDispatchResult>, response = (_attempt: number): CanonicalModelEvent[] => done) {
  const order: string[] = [];
  const prepared: CanonicalMessage[][] = [];
  const compacted: CanonicalMessage[][] = [];
  let attempt = 0;
  const config: AgentRuntimeConfig = {
    agentLoop: { preset: "legacy" },
    provider: "p", model: "m", cwd: "/workspace", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    lifecycle: hook ? { dispatch: async input => {
      order.push(input.event);
      return input.event === "BeforeRequestPreparation" ? hook(input) : emptyLifecycleDispatchResult();
    } } : undefined,
    context: {
      prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      tryAutoCompact: async input => {
        order.push("compact");
        compacted.push(structuredClone(input.messages));
        return { type: "skipped", snapshot: new TokenBudgetManager().snapshotFromTokens(20, 1000) };
      },
    },
    ports: {
      model: {
        prepare: async ({ request }) => {
          order.push("prepare");
          prepared.push(structuredClone(request.messages));
          return { provider: "p", model: "m", request };
        },
        stream: async function* () { yield* response(++attempt); },
      },
      toolExecution: { list: () => [], executeAll: async calls => calls.map(call => ({
        type: "success", toolName: call.name, toolCallId: call.id,
        content: [{ type: "text", text: "tool result" }], startedAt: "now", completedAt: "now",
      })) },
    },
  }));
  return { order, prepared, compacted, async run(overrides: Partial<AgentLoopInput> = {}) {
    const events: AgentEvent[] = [];
    const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [message("hello")] }, ...overrides });
    while (true) {
      const next = await iterator.next();
      if (next.done) return { ...next.value, events };
      events.push(next.value);
    }
  } };
}

test("configured BeforeRequestPreparation dispatches through lifecycle and translates additional context", async () => {
  const parsed = parseHooksConfig({ BeforeRequestPreparation: [{ hooks: [{ type: "command", command: "echo context" }] }] });
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.settings.BeforeRequestPreparation?.length, 1);
  const hooks = new HookRuntime({ BeforeRequestPreparation: [{ hooks: [{ type: "callback", name: "prepare" }] }] });
  hooks.getCallbackExecutor().register("prepare", ({ hookInput: input }) => {
    assert.equal(input.hookEventName, "BeforeRequestPreparation");
    return JSON.stringify({ hookSpecificOutput: { hookEventName: "BeforeRequestPreparation", additionalContext: "injected" } });
  });
  const lifecycle = new LifecycleRuntime(hooks);
  try {
    const result = await lifecycle.dispatch({ event: "BeforeRequestPreparation", baseInput: { sessionId: "s", cwd: "/workspace", transcriptPath: "" }, payload: { turnId: "t", messages: [] } });
    assert.match(JSON.stringify(result.messages), /injected/);
  } finally { await lifecycle.dispose(); }
});

test("steer precedes awaited hook; isolated snapshot and injected context reach compaction and model", async () => {
  const f = fixture(async input => {
    assert.equal(input.payload?.turnId, "t");
    assert.equal(input.baseInput.sessionId, "s");
    assert.deepEqual(input.payload?.messages, [message("hello"), message("steer")]);
    const snapshot = input.payload!.messages as CanonicalMessage[];
    snapshot[0].content[0] = { type: "text", text: "mutated" };
    snapshot.pop();
    await Promise.resolve();
    f.order.push("hook_done");
    return { ...emptyLifecycleDispatchResult(), messages: [message("injected")] };
  });
  const result = await f.run({ host: { steer: {
    drainSteerMessages: () => [{ itemId: "i", message: message("steer") }],
    persistSteerMessage: () => { f.order.push("persist"); },
    onSteerApplied: () => { f.order.push("applied"); },
  } } });
  assert.equal(result.result.type, "success");
  assert.deepEqual(f.order.slice(0, 4), ["persist", "BeforeRequestPreparation", "hook_done", "compact"]);
  assert.deepEqual(f.compacted[0], [message("hello"), message("steer"), message("injected")]);
  assert.deepEqual(f.prepared[0], f.compacted[0]);
  assert.ok(f.order.indexOf("PreModelRequest") > f.order.indexOf("compact"));
});

test("block stops before compaction/model and completes once with lifecycle status", async () => {
  const f = fixture(async () => ({ ...emptyLifecycleDispatchResult(), effects: [{ type: "block", reason: "denied" }] }));
  const result = await f.run();
  assert.equal(result.result.type, "error");
  assert.equal(result.result.errors?.[0].message, "denied");
  assert.equal(f.compacted.length, 0);
  assert.equal(f.prepared.length, 0);
  assert.equal(result.events.filter(e => e.type === "turn_failed").length, 1);
  assert.equal(result.events.filter(e => e.type === "turn_completed").length, 1);
  assert.match(JSON.stringify(result.events.find(e => e.type === "agent_status")), /before_request_preparation/);
});

test("cancellation while awaiting hook takes aborted path before preparation", async () => {
  const controller = new AbortController();
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const f = fixture(async input => {
    assert.equal(input.signal, controller.signal);
    entered();
    await gate;
    return { ...emptyLifecycleDispatchResult(), effects: [{ type: "block", reason: "late block" }] };
  });
  const running = f.run({ execution: { abortSignal: controller.signal } });
  await started;
  controller.abort();
  release();
  const result = await running;
  assert.equal(result.result.type, "aborted");
  assert.equal(f.compacted.length, 0);
  assert.equal(f.prepared.length, 0);
  assert.equal(result.events.filter(e => e.type === "turn_completed").length, 1);
});

for (const mode of ["tool", "retry"] as const) test(`hook repeats after ${mode}`, async () => {
  let calls = 0;
  const f = fixture(async () => { calls++; return emptyLifecycleDispatchResult(); }, attempt => attempt > 1 ? done : mode === "tool" ? [
    { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } },
    { type: "message_end", finishReason: "tool_call" },
  ] : [ { type: "text_delta", text: "partial" }, { type: "message_end", finishReason: "length" } ]);
  const result = await f.run();
  assert.equal(result.result.type, "success");
  assert.equal(calls, 2);
  assert.equal(f.prepared.length, 2);
});

test("absent lifecycle preserves normal preparation", async () => {
  const f = fixture();
  assert.equal((await f.run()).result.type, "success");
  assert.deepEqual(f.prepared[0], [message("hello")]);
});

test("dispatch exception becomes one plugin failure terminal", async () => {
  const f = fixture(async () => { throw new Error("hook failed"); });
  const run = await f.run();
  assert.equal(run.result.type, "error");
  assert.match(run.result.errors![0].message, /hook failed/);
  assert.equal(run.events.filter(e => e.type === "turn_completed").length, 1);
  assert.equal(f.compacted.length, 0);
  assert.equal(f.prepared.length, 0);
});
