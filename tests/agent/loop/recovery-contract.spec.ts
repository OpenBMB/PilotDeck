import assert from "node:assert/strict";
import test from "node:test";
import { replaceLoopContext } from "../../../src/agent/runtime/context/loopContext.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import { TurnFinalizer } from "../../../src/agent/loop/TurnFinalizer.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { RecoveryFrame } from "../../../src/agent/loop/recovery/types.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { type AgentTurnContextPort } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { ModelProviderError, type CanonicalMessage, type CanonicalModelEvent, type CanonicalModelRequest } from "../../../src/model/index.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const done: CanonicalModelEvent[] = [{ type: "text_delta", text: "done" }, { type: "message_end", finishReason: "stop" }];
const tool: CanonicalModelEvent[] = [
  { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } },
  { type: "message_end", finishReason: "tool_call" },
];

function fixture(options: {
  response: (attempt: number) => CanonicalModelEvent[];
  config?: Partial<AgentRuntimeConfig>;
  context?: Partial<AgentTurnContextPort>;
  toolResult?: (attempt: number) => Partial<PilotDeckToolResult>;
  blockStop?: boolean;
  failToolSave?: boolean;
  onStopFailure?: () => void;
  onEvent?: (event: AgentEvent) => void;
  abortSignal?: AbortSignal;
  routedMaxContextTokens?: number;
}) {
  const config: AgentRuntimeConfig = {
    agentLoop: { preset: "legacy" },
    provider: "p", model: "m", cwd: "/workspace", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }),
    ...options.config,
  };
  const requests: CanonicalModelRequest[] = [];
  const durable: CanonicalMessage[] = [];
  const order: string[] = [];
  const statusTimes: number[] = [];
  let toolAttempts = 0;
  let clock = 0;
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    now: () => new Date(clock++ * 1000),
    ports: {
      model: {
        prepare: async ({ request }) => ({ provider: "p", model: "m", request, maxContextTokens: options.routedMaxContextTokens }),
        stream: async function* ({ prepared }) {
          requests.push(structuredClone(prepared.request));
          assert.ok(requests.length <= 60, "recovery must remain bounded");
          yield* options.response(requests.length);
        },
      },
      toolExecution: { list: () => [], executeAll: async calls => {
        toolAttempts++;
        return calls.map(call => ({
          type: "success" as const, toolName: call.name, toolCallId: call.id,
          content: [{ type: "text" as const, text: "tool result" }], startedAt: "now", completedAt: "now",
          ...options.toolResult?.(toolAttempts),
        } as PilotDeckToolResult));
      } },
    },
    context: {
      prepareForModel: async request => ({ messages: request.messages, tools: request.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      captureTurn: async ({ errored }) => { order.push(`capture:${errored}`); },
      ...options.context,
    },
    lifecycle: { dispatch: async request => {
      if (request.event === "Stop" || request.event === "StopFailure") order.push(`hook:${request.event}`);
      if (request.event === "StopFailure") options.onStopFailure?.();
      return { effects: options.blockStop && request.event === "Stop" ? [{ type: "block", reason: "blocked" }] : [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    } },
  }));
  return { requests, durable, order, statusTimes, async run(policy?: AgentLoopInput["policy"]) {
    const events: AgentEvent[] = [];
    const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] }, policy, execution: { abortSignal: options.abortSignal },
      host: { persistence: { onDurableMessage: message => { if (options.failToolSave && message.content.some(b => b.type === "tool_result")) throw new Error("tool save failed"); durable.push(structuredClone(message)); order.push("durable"); } },
        status: { onAgentStatusMessage: () => { order.push("status"); statusTimes.push(clock * 1000); clock += 100; } } },
    });
    while (true) {
      const next = await iterator.next();
      if (next.done) return { ...next.value, events, toolAttempts };
      events.push(next.value);
      options.onEvent?.(next.value);
      if (["turn_failed", "turn_completed", "stop_failure", "stop_requested"].includes(next.value.type)) order.push(next.value.type);
    }
  } };
}

for (const exhausted of [false, true]) test(`JSON self correction preserves failed call pairing and bounded attempts (exhausted=${exhausted})`, async () => {
  let probes = 0;
  const f = fixture({ config: { jsonSelfCorrect: true }, response: n => n === 2 && !exhausted ? done : [
    tool[0], { type: "error", error: { provider: "p", protocol: "openai", retryable: false, code: "invalid_tool_arguments", message: "invalid JSON" } },
  ], context: { recoverFromModelError: async () => { probes++; return { type: "give_up", reason: "none" }; } } });
  const run = await f.run();
  assert.equal(f.requests.length, exhausted ? 4 : 2);
  assert.equal(run.result.type, exhausted ? "error" : "success");
  assert.equal(run.toolAttempts, 0);
  assert.equal(probes, exhausted ? 1 : 0, "JSON policy precedes the context recovery probe");
  assert.ok(f.requests[1].messages.some(m => m.metadata?.purpose === "json_self_correct"));
  assert.ok(f.requests[1].messages.flatMap(m => m.content).some(b => b.type === "tool_result"));
  assert.ok(f.durable.every(m => !m.metadata?.transient));
  assert.equal(run.events.filter(e => e.type === "turn_completed").length, 1);
  if (exhausted) {
    assert.deepEqual(f.order.slice(-6), ["hook:StopFailure", "stop_failure", "status", "turn_failed", "capture:true", "turn_completed"]);
    assert.equal(run.result.completedAt, new Date(5000).toISOString(), "completion time precedes the status callback");
  }
});

test("reasoning replay repair takes precedence over JSON and runs once", async () => {
  const f = fixture({ config: { jsonSelfCorrect: true }, response: n => n <= 2 ? [
    { type: "text_delta", text: "partial" },
    { type: "error", error: { provider: "p", protocol: "openai", retryable: false, code: "invalid_tool_arguments", message: "reasoning_content must be passed back in thinking mode" } },
  ] : done });
  const run = await f.run();
  assert.equal(f.requests.length, 3);
  assert.ok(f.requests[1].messages.flatMap(m => m.content).some(b => b.type === "thinking" && b.reasoningContent === ""));
  assert.ok(!f.requests[1].messages.some(m => m.metadata?.purpose === "json_self_correct"));
  assert.ok(f.requests[2].messages.some(m => m.metadata?.purpose === "json_self_correct"));
  assert.equal(run.result.type, "success");
});

for (const scope of ["attempt", "hard_cap"] as const) test(`context output adjustment consumes ${scope} cap at the next request`, async () => {
  const f = fixture({ config: { maxOutputTokens: 100 }, response: n => n === 1 ? [
    { type: "error", error: { provider: "p", protocol: "openai", retryable: false, code: "prompt_too_long", message: "too large" } },
  ] : n === 2 ? tool : done, context: {
    recoverFromModelError: async () => ({ type: "adjust_output_and_retry", maxOutputTokens: 40, reason: "test", scope }),
  } });
  const run = await f.run();
  assert.deepEqual(f.requests.map(r => r.maxOutputTokens), [100, 40, scope === "attempt" ? 100 : 40]);
  assert.equal(run.result.type, "success");
  assert.equal(run.result.turns, 2, "recovery does not increment logical turns");
});

test("max output recovery bumps once then preserves continuation prompts until success", async () => {
  const f = fixture({ config: { maxOutputTokens: 100 }, response: n => n <= 2 ? [
    { type: "text_delta", text: "partial" }, { type: "error", error: { provider: "p", protocol: "openai", retryable: false, code: "max_output_reached", message: "too long" } },
  ] : done });
  const run = await f.run();
  assert.equal(f.requests.length, 3);
  assert.deepEqual(f.requests.map(r => r.maxOutputTokens), [100, 200, 200]);
  assert.ok(f.requests[2].messages.some(m => m.metadata?.purpose === "max_output_recovery"));
  assert.ok(!run.messages.some(m => m.metadata?.transient));
  assert.equal(run.result.type, "success");
});

test("text continuation exhaustion keeps partial output and completes through Stop", async () => {
  const f = fixture({ response: () => [{ type: "text_delta", text: "partial" }, { type: "message_end", finishReason: "length" }] });
  const run = await f.run();
  assert.equal(f.requests.length, 51);
  assert.equal(run.result.type, "success");
  assert.equal(run.result.turns, 1);
  assert.equal(f.durable.length, 51);
  assert.ok(f.order.includes("hook:Stop"));
  assert.ok(!f.order.includes("turn_failed"));
});

test("Stop blocking keeps its distinct lifecycle path and failure ordering", async () => {
  const f = fixture({ response: () => done, blockStop: true });
  const run = await f.run();
  assert.equal(run.result.stopReason, "tool_error");
  assert.deepEqual(f.order.slice(-6), ["hook:Stop", "stop_requested", "status", "turn_failed", "capture:true", "turn_completed"]);
  assert.ok(!f.order.includes("hook:StopFailure"));
});

test("structured output completes after tool persistence without a Stop hook", async () => {
  const f = fixture({ config: { stopOnStructuredOutput: true }, response: () => tool,
    toolResult: () => ({ type: "success", data: { answer: 42 }, metadata: { structuredOutput: true } }),
  });
  const run = await f.run();
  assert.equal(f.requests.length, 1);
  assert.deepEqual(run.result.structuredOutput, { answer: 42 });
  assert.ok(Date.parse(run.result.completedAt) < f.statusTimes.at(-1)!, "structured result precedes status callback");
  assert.deepEqual(f.order.slice(-4), ["durable", "status", "capture:false", "turn_completed"]);
  assert.ok(!f.order.includes("hook:Stop"));
});

test("maxTurns preserves next-turn count and capture flag after tool completion", async () => {
  const f = fixture({ response: () => tool });
  const run = await f.run({ maxTurns: 1 });
  assert.equal(f.requests.length, 1);
  assert.equal(run.result.type, "max_turns");
  assert.equal(run.result.turns, 2);
  assert.deepEqual(f.order.slice(-4), ["durable", "status", "capture:false", "turn_completed"]);
});

test("invalid tool batches grant one grace prompt before stopping", async () => {
  const f = fixture({ response: () => tool, toolResult: () => ({ type: "error", error: { code: "invalid_tool_input", message: "missing path" } }) });
  const run = await f.run();
  assert.equal(f.requests.length, 4);
  assert.equal(run.result.stopReason, "tool_error");
  assert.ok(f.requests[3].messages.some(m => m.metadata?.purpose === "circuit_breaker_grace"));
  assert.ok(f.durable.every(m => !m.metadata?.transient));
  assert.equal(run.events.filter(e => e.type === "turn_failed").length, 1);
});

test("repaired truncated tool calls exhaust recovery without execution or durable calls", async () => {
  const f = fixture({ config: { maxOutputTokens: 100 }, response: () => [
    { type: "tool_call_end", wasRepaired: true, toolCall: { id: "call", name: "read_file", input: {} } },
    { type: "message_end", finishReason: "length" },
  ] });
  const run = await f.run();
  assert.equal(f.requests.length, 52);
  assert.equal(run.toolAttempts, 0);
  assert.equal(f.durable.length, 0);
  assert.equal(run.result.type, "error");
  assert.equal(run.events.filter(e => e.type === "turn_failed").length, 1);
});

test("large-file repaired truncation takes priority and bounded no-tool repair stops", async () => {
  const f = fixture({ response: n => n === 1 ? [
    { type: "tool_call_end", wasRepaired: true, toolCall: { id: "call", name: "write_file", input: { path: "a.txt", content: "partial" } } },
    { type: "message_end", finishReason: "length" },
  ] : done });
  const run = await f.run();
  assert.equal(f.requests.length, 7);
  assert.equal(run.toolAttempts, 0);
  assert.equal(run.result.stopReason, "tool_error");
  assert.ok(f.requests[1].messages.some(m => m.metadata?.purpose === "large_file_repaired_truncation"));
  assert.ok(f.requests[2].messages.some(m => m.metadata?.purpose === "large_file_no_tool_call"));
  assert.ok(f.durable.every(m => !m.metadata?.transient));
});

const writeTool: CanonicalModelEvent[] = [
  { type: "tool_call_end", toolCall: { id: "call", name: "write_file", input: {} } },
  { type: "message_end", finishReason: "tool_call" },
];

for (const blocked of [false, true]) test(`large-file recovery cannot bypass lifecycle block (${blocked})`, async () => {
  const f = fixture({ response: () => writeTool, toolResult: () => ({
    type: "error", error: { code: "invalid_tool_input", message: "large file truncated" },
    ...(blocked ? { metadata: { lifecycle: { blocked: { reason: "blocked" } } } } : {}),
  }) });
  const run = await f.run();
  assert.equal(f.requests.length, blocked ? 1 : 6);
  assert.match(run.result.errors![0].message, blocked ? /blocked/ : /Large file repair failed/);
  assert.ok(!f.requests.some(r => r.messages.some(m => m.metadata?.purpose === "circuit_breaker_grace")));
  assert.equal(f.durable.filter(m => m.content.some(b => b.type === "tool_result")).length, blocked ? 1 : 6);
});

test("lifecycle block terminates after saved results when no repair takes priority", async () => {
  const f = fixture({ response: () => tool, toolResult: () => ({ metadata: { lifecycle: { blocked: { reason: "blocked" } } } }) });
  const run = await f.run();
  assert.equal(f.requests.length, 1);
  assert.equal(run.result.errors![0].code, "agent_unsupported_feature");
  assert.deepEqual(f.order.slice(-5), ["durable", "status", "turn_failed", "capture:true", "turn_completed"]);
});

test("repeated failure annotation reaches events, durable messages and next request", async () => {
  const f = fixture({ response: n => n <= 2 ? tool : done, toolResult: () => ({ type: "error", error: { code: "invalid_tool_input", message: "missing path" } }) });
  const run = await f.run();
  const results = run.events.filter(e => e.type === "tool_result");
  assert.match(JSON.stringify(results[1]), /Repeated failure:/);
  assert.match(JSON.stringify(f.durable), /Repeated failure:/);
  assert.match(JSON.stringify(f.requests[2].messages), /Repeated failure:/);
});

test("tool persistence failure prevents repair prompt and further model requests", async () => {
  const f = fixture({ response: () => writeTool, failToolSave: true,
    toolResult: () => ({ type: "error", error: { code: "invalid_tool_input", message: "large file truncated" } }),
  });
  await assert.rejects(f.run(), /tool save failed/);
  assert.equal(f.requests.length, 1);
  assert.ok(!f.order.includes("turn_completed"));
  assert.ok(f.durable.every(m => !m.metadata?.transient));
});

test("changed invalid fingerprint earns a new single grace period", async () => {
  const f = fixture({ response: () => tool, toolResult: n => ({ type: "error", error: { code: "invalid_tool_input", message: n <= 3 ? "missing path" : "missing range" } }) });
  const run = await f.run();
  assert.equal(f.requests.length, 7);
  assert.equal(f.requests.filter(r => r.messages.some(m => m.metadata?.purpose === "circuit_breaker_grace")).length, 2);
  assert.equal(run.result.errors![0].code, "agent_tool_error_loop");
});

test("large-file recovery state is isolated across runs of the same loop", async () => {
  const f = fixture({ response: () => writeTool, toolResult: () => ({ type: "error", error: { code: "invalid_tool_input", message: "large file truncated" } }) });
  const first = await f.run();
  const second = await f.run();
  assert.equal(f.requests.length, 12);
  assert.equal(first.result.errors![0].message, second.result.errors![0].message);
});

test("large-file attempts span repaired response, invalid tools and natural stop", async () => {
  const f = fixture({ response: n => n === 1 ? [
    { type: "tool_call_end", wasRepaired: true, toolCall: { id: "call", name: "write_file", input: {} } },
    { type: "message_end", finishReason: "length" },
  ] : n <= 3 ? tool : done,
    toolResult: () => ({ type: "error", error: { code: "invalid_tool_input", message: "missing path" } }),
  });
  const run = await f.run();
  assert.equal(f.requests.length, 7);
  assert.equal(run.toolAttempts, 2);
  assert.match(run.result.errors![0].message, /after 5 attempts/);
  assert.ok(f.requests[1].messages.some(m => m.metadata?.purpose === "large_file_repaired_truncation"));
  assert.ok(f.requests[2].messages.some(m => m.metadata?.purpose === "large_file_invalid_input"));
  assert.ok(f.requests[4].messages.some(m => m.metadata?.purpose === "large_file_no_tool_call"));
});

test("successful tool progress enables empty-output retry again", async () => {
  const f = fixture({ response: n => n === 1 || n === 3 ? [{ type: "message_end", finishReason: "stop" }] : n === 2 ? tool : done });
  const run = await f.run();
  assert.equal(f.requests.length, 4);
  assert.ok(f.requests[1].messages.some(m => m.metadata?.purpose === "empty_response_retry"));
  assert.ok(f.requests[3].messages.some(m => m.metadata?.purpose === "empty_response_retry"));
  assert.equal(run.result.type, "success");
});

for (const stage of ["pre_route", "routed", "recovery"] as const) test(`emergency overflow at ${stage} preserves failure order and completion time`, async () => {
  const snapshot = new TokenBudgetManager().snapshotFromTokens(20, 1000);
  const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "compacted" }] };
  const f = fixture({ routedMaxContextTokens: stage === "routed" ? 1000 : undefined, response: () => [
    { type: "error", error: { provider: "p", protocol: "openai", retryable: false, code: "prompt_too_long", message: "too large" } },
  ], context: {
    recoverFromModelError: async () => ({ type: "compact_and_retry", reason: "test" }),
    tryAutoCompact: async request => request.budgetStage === stage
      ? { type: "compacted", tier: "emergency", messages: [summary], snapshot, error: "context_overflow_after_emergency_compaction" }
      : { type: "skipped", snapshot },
  } });
  const run = await f.run();
  assert.equal(f.requests.length, stage === "recovery" ? 1 : 0);
  assert.equal(run.result.type, "error");
  assert.equal(run.result.stopReason, "prompt_too_long");
  assert.equal(run.result.errors?.[0].code, "agent_context_recovery_failed");
  assert.equal(run.result.errors?.[0].message, "context_overflow_after_emergency_compaction");
  assert.deepEqual(run.messages, [summary]);
  assert.deepEqual(f.order.slice(-6), ["hook:StopFailure", "stop_failure", "status", "turn_failed", "capture:true", "turn_completed"]);
  assert.equal(f.order.filter(event => event === "hook:StopFailure").length, 1);
  assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
  assert.ok(Date.parse(run.result.completedAt) < f.statusTimes.at(-1)!, "completion time precedes the slow status callback");
});

for (const includeStructuredOutput of [false, true]) test(`turn stop finalization preserves output policy (include=${includeStructuredOutput})`, async () => {
  const finalizer = new TurnFinalizer(
    { turn: { sessionId: "s", turnId: "t", messages: [] } },
    undefined,
    () => { throw new Error("turn completion must use its recorded time"); },
  );
  const structuredOutput = { answer: 42 };
  const iterator = finalizer.completeStop({
    type: "stop", messages: [], captureErrored: true,
    termination: { type: "error", stopReason: "prompt_too_long", completedAt: "2026-10-10T00:00:00.000Z", includeStructuredOutput },
  }, { usage: { inputTokens: 12 }, permissionDenials: [], turns: 3, startedAt: "2026-10-09T23:59:00.000Z", structuredOutput });
  let next = await iterator.next();
  while (!next.done) next = await iterator.next();
  const { result } = next.value;
  assert.equal(Object.hasOwn(result, "structuredOutput"), includeStructuredOutput);
  if (includeStructuredOutput) assert.deepEqual(result.structuredOutput, structuredOutput);
  assert.equal(result.completedAt, "2026-10-10T00:00:00.000Z");
  assert.deepEqual(result.usage, { inputTokens: 12 });
  assert.equal(result.turns, 3);
});

for (const thrown of [
  new Error("stream failed"),
  new ModelProviderError({ provider: "p", protocol: "openai", code: "prompt_too_long", message: "too large", retryable: true, userHint: "reduce context" }),
  "non-Error failure",
]) test(`thrown model failure preserves details and never retries: ${String(thrown)}`, async () => {
  let probes = 0;
  const f = fixture({ response: () => { throw thrown; }, context: {
    recoverFromModelError: async () => { probes++; return { type: "compact_and_retry", reason: "must not run" }; },
  } });
  const run = await f.run();
  const error = run.result.errors![0];
  assert.equal(f.requests.length, 1);
  assert.equal(probes, 0);
  assert.equal(run.result.type, "error");
  assert.equal(run.result.stopReason, "model_error");
  assert.equal(error.code, "agent_model_error");
  assert.equal(error.message, thrown instanceof Error ? thrown.message : String(thrown));
  assert.deepEqual(error.details, thrown instanceof ModelProviderError ? thrown.error : undefined);
  assert.equal(error.userHint, thrown instanceof ModelProviderError ? thrown.error.userHint : undefined);
  assert.equal(Object.hasOwn(run.result, "structuredOutput"), false);
  assert.deepEqual(f.order.slice(-6), ["hook:StopFailure", "stop_failure", "status", "turn_failed", "capture:true", "turn_completed"]);
  assert.equal(f.order.filter(event => event === "hook:StopFailure").length, 1);
  assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
  assert.ok(Date.parse(run.result.completedAt) < f.statusTimes.at(-1)!);
});

for (const cancelAt of ["throw", "StopFailure", "stop_failure"] as const) test(`thrown model cancellation at ${cancelAt} preserves precedence and late status selection`, async () => {
  const controller = new AbortController();
  const cancel = () => controller.abort("cancel requested");
  const f = fixture({
    abortSignal: controller.signal,
    response: () => { if (cancelAt === "throw") cancel(); throw new Error("stream failed"); },
    onStopFailure: () => { if (cancelAt === "StopFailure") cancel(); },
    onEvent: event => { if (cancelAt === "stop_failure" && event.type === "stop_failure") cancel(); },
  });
  const run = await f.run();
  assert.equal(f.requests.length, 1);
  assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
  if (cancelAt === "throw") {
    assert.equal(run.result.type, "aborted");
    assert.ok(!f.order.includes("hook:StopFailure"));
    assert.ok(!run.events.some(event => event.type === "turn_failed" || event.type === "stop_failure"));
    assert.ok(f.order.includes("capture:false"));
  } else {
    assert.equal(run.result.type, "aborted");
    assert.equal(run.result.stopReason, "aborted_streaming");
    const statuses = run.events.filter(event => event.type === "agent_status");
    assert.deepEqual(statuses.map(event => event.event), ["turn_aborted"]);
    assert.deepEqual(f.order.slice(-3), ["status", "capture:false", "turn_completed"]);
  }
});


test("natural completion reads the clock after the finish status callback", async () => {
  const f = fixture({ response: () => [
    { type: "text_delta", text: "filtered answer" }, { type: "message_end", finishReason: "content_filter" },
  ] });
  const run = await f.run();
  assert.equal(run.result.type, "success");
  assert.ok(Object.hasOwn(run.result, "structuredOutput"));
  assert.equal(f.statusTimes.length, 1);
  assert.ok(Date.parse(run.result.completedAt) >= f.statusTimes[0] + 100_000);
  assert.deepEqual(f.order.slice(-3), ["status", "capture:false", "turn_completed"]);
});

test("assistant event, Context and final result retain the saved timeline", async () => {
  const f = fixture({ response: () => done });
  const run = await f.run();
  const event = run.events.find(event => event.type === "assistant_message");
  assert.ok(event?.type === "assistant_message");
  assert.ok(f.durable[0].content[0].timeline);
  assert.deepEqual(event.message, f.durable[0]);
  assert.deepEqual(run.messages.at(-1), f.durable[0]);
  assert.deepEqual(run.result.finalMessage, f.durable[0]);
});

test("recovery stages consume replacement windows and the latest final message", async t => {
  const first: CanonicalMessage = { role: "user", content: [{ type: "text", text: "first replacement" }] };
  const second: CanonicalMessage = { role: "assistant", content: [{ type: "text", text: "second replacement" }] };
  const window: CanonicalMessage[] = [first];
  const stages: string[] = [];
  const original = LoopPluginRuntime.prototype.dispatch;
  t.mock.method(LoopPluginRuntime.prototype, "dispatch", async function* (this: LoopPluginRuntime, stage: Parameters<typeof original>[0], frame: Parameters<typeof original>[1]) {
    if (stage === "beforeMessageCommit") {
    stages.push("before");
    replaceLoopContext(frame.input, window, "test.beforeMessageCommit");
    return { type: "proceed", messages: window, finalMessage: first };
    }
    if (stage === "afterMessageCommit") {
    stages.push("after");
    assert.notEqual(frame.messages, window, "Context snapshots do not expose candidate aliases");
    assert.deepEqual(frame.messages.slice(0, 1), window);
    assert.deepEqual(frame.messages.at(-1), frame.assistantMessage, "commit uses the replacement window");
    assert.equal(frame.finalMessage, first);
    replaceLoopContext(frame.input, [second], "test.afterMessageCommit");
    return { type: "proceed", messages: [second], finalMessage: second };
    }
    if (stage === "beforeStop") {
    stages.push("stop");
    assert.deepEqual(frame.messages, [second]);
    assert.equal(frame.finalMessage, second);
    return { type: "proceed", messages: frame.messages, finalMessage: frame.finalMessage };
    }
    return yield* original.call(this, stage, frame);
  });
  const f = fixture({ response: () => done });
  const run = await f.run();
  assert.deepEqual(stages, ["before", "after", "stop"]);
  assert.deepEqual(run.messages, [second]);
  assert.equal(run.result.finalMessage, second);
  assert.equal(f.durable.length, 1);
});
