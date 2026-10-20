import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop, type AgentLoopRunResult } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { type AgentTurnContextPort } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { ModelInvokerPort, ToolPort } from "../../../src/agent/modules/protocol.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const initial: CanonicalMessage = { role: "user", content: [{ type: "text", text: "hello" }] };
const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };
const snapshot = new TokenBudgetManager().snapshotFromTokens(20, 1000);
const input = (): AgentLoopInput => ({ turn: { sessionId: "s", turnId: "t", messages: [structuredClone(initial)] } });

function createLoop(stream: ModelInvokerPort["stream"], context: Partial<AgentTurnContextPort> = {}, execute?: ToolPort["executeAll"]) {
  const config: AgentRuntimeConfig = {
    agentLoop: { preset: "legacy" },
    provider: "p", model: "m", cwd: "/workspace", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }),
  };
  return new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: {
      model: {
        prepare: async ({ request }) => ({ request, provider: "p", model: "m", maxContextTokens: 1000 }),
        stream,
      },
      toolExecution: {
        list: () => [],
        executeAll: execute ?? (async calls => calls.map(call => ({
          type: "success", toolCallId: call.id, toolName: call.name,
          content: [{ type: "text", text: "result" }], startedAt: "now", completedAt: "now",
        }))),
      },
    },
    context: {
      prepareForModel: async request => ({ messages: request.messages, tools: request.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      ...context,
    },
  }));
}

async function collect(iterator: AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown>) {
  const events: AgentEvent[] = [];
  while (true) {
    const next = await iterator.next();
    if (next.done) return { events, ...next.value };
    events.push(next.value);
  }
}

for (const stage of ["pre_route", "routed"] as const) {
  test(`unrecoverable ${stage} compaction returns the replacement context and exactly one terminal event`, async () => {
    let streamed = false;
    const loop = createLoop(async function* () { streamed = true; }, {
      tryAutoCompact: async request => request.budgetStage === stage
        ? { type: "compacted", tier: "emergency", messages: [summary], snapshot, error: "context_overflow_after_emergency_compaction" }
        : { type: "skipped", snapshot },
    });
    const run = await collect(loop.run(input()));
    assert.equal(streamed, false);
    assert.equal(run.result.stopReason, "prompt_too_long");
    assert.deepEqual(run.messages, [summary]);
    assert.equal(run.events.filter(event => event.type === "turn_failed").length, 1);
    assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(run.events.some(event => event.type === "model_request_started"), stage === "routed");
  });
}

test("failed compact persistence escapes request preparation without starting a model stream", async () => {
  let streamed = false;
  const loop = createLoop(async function* () { streamed = true; }, {
    tryAutoCompact: async () => ({
      type: "compacted", tier: "full", messages: [summary], snapshot,
      result: {
        compactionId: "c", trigger: "auto", preTokens: 100, messagesSummarized: 1,
        boundaryMarker: summary, messagesToKeep: [summary], attachments: [], hookResults: [], diagnostics: [],
      },
    }),
  });
  await assert.rejects(collect(loop.run({ ...input(), host: { persistence: {
    onCompactPersisted: async () => { throw new Error("disk failed"); },
  } } })), /disk failed/);
  assert.equal(streamed, false);
});

for (const stage of ["pre_route", "routed"] as const) {
  test(`B: ${stage} compaction uses the saved replacement in Context and the model request`, async () => {
    let saved: CanonicalMessage[] | undefined;
    let requested: CanonicalMessage[] | undefined;
    let streamed = 0;
    const loop = createLoop(async function* ({ prepared }) {
      streamed++;
      requested = structuredClone(prepared.request.messages);
      yield { type: "text_delta", text: "done" };
      yield { type: "message_end", finishReason: "stop" };
    }, {
      tryAutoCompact: async request => request.budgetStage === stage ? {
        type: "compacted", tier: "full", messages: [structuredClone(summary)], snapshot,
        result: { compactionId: "saved-compact", trigger: "auto", preTokens: 100, messagesSummarized: 1,
          boundaryMarker: summary, messagesToKeep: [summary], attachments: [], hookResults: [], diagnostics: [] },
      } : { type: "skipped", snapshot },
    });
    const run = await collect(loop.run({ ...input(), host: { persistence: {
      onCompactPersisted: compact => {
        compact.messages[0].metadata = { ...compact.messages[0].metadata, queueItemId: "owner-enrichment" };
        saved = structuredClone(compact.messages);
      },
    } } }));
    assert.ok(saved);
    assert.equal(streamed, 1);
    assert.equal(run.result.type, "success");
    assert.equal(saved[0].metadata?.compactSnapshotId, "saved-compact");
    assert.deepEqual(requested, saved);
    assert.deepEqual(run.messages.slice(0, saved.length), saved);
  });
}

for (const withResult of [false, true]) {
  test(`B: compaction without persistence retains replacement (result=${withResult})`, async () => {
    let requested: CanonicalMessage[] | undefined;
    const loop = createLoop(async function* ({ prepared }) {
      requested = structuredClone(prepared.request.messages);
      yield { type: "text_delta", text: "done" };
      yield { type: "message_end", finishReason: "stop" };
    }, { tryAutoCompact: async request => request.budgetStage === "pre_route" ? {
      type: "compacted", tier: "full", messages: [structuredClone(summary)], snapshot,
      ...(withResult ? { result: { compactionId: "local", trigger: "auto" as const, preTokens: 100, messagesSummarized: 1,
        boundaryMarker: summary, messagesToKeep: [summary], attachments: [], hookResults: [], diagnostics: [] } } : {}),
    } : { type: "skipped", snapshot } });
    const run = await collect(loop.run(input()));
    assert.equal(run.result.type, "success");
    assert.deepEqual(requested, run.messages.slice(0, 1));
    assert.equal(requested?.[0].content[0].type, "text");
    assert.equal(requested?.[0].content[0].text, "summary");
  });
}

test("B: closing after compaction commit retains one saved replacement and starts no model", async () => {
  let saves = 0;
  let streams = 0;
  let saved: CanonicalMessage[] | undefined;
  const loop = createLoop(async function* () { streams++; }, { tryAutoCompact: async () => ({
    type: "compacted", tier: "full", messages: [structuredClone(summary)], snapshot,
    result: { compactionId: "close", trigger: "auto", preTokens: 100, messagesSummarized: 1,
      boundaryMarker: summary, messagesToKeep: [summary], attachments: [], hookResults: [], diagnostics: [] },
  }) });
  const iterator = loop.run({ ...input(), host: { persistence: { onCompactPersisted: compact => {
    saves++;
    saved = structuredClone(compact.messages);
  } } } });
  while (true) {
    const next = await iterator.next();
    assert.equal(next.done, false);
    if (!next.done && next.value.type === "turn_continued" && next.value.reason === "auto_compact") break;
  }
  await iterator.return(undefined as never);
  assert.equal(saves, 1);
  assert.equal(streams, 0);
  assert.equal(saved?.[0].metadata?.compactSnapshotId, "close");
});

test("B: recovered partial text retains the owner-saved value in the next request", async () => {
  const requests: CanonicalMessage[][] = [];
  const saved: CanonicalMessage[] = [];
  const loop = createLoop(async function* ({ prepared }) {
    requests.push(structuredClone(prepared.request.messages));
    yield { type: "text_delta", text: requests.length === 1 ? "partial" : "done" };
    yield { type: "message_end", finishReason: requests.length === 1 ? "unknown" : "stop" };
  });
  const run = await collect(loop.run({ ...input(), host: { persistence: { onDurableMessage: message => {
    message.metadata = { ...message.metadata, queueItemId: "owner-saved" };
    saved.push(structuredClone(message));
  } } } }));
  assert.equal(run.result.type, "success");
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].find(message => message.role === "assistant"), saved[0]);
  assert.deepEqual(run.messages.find(message => message.role === "assistant"), saved[0]);
});

for (const throws of [false, true]) for (const hasTool of [false, true]) {
  test(`abort preserves only safe partial text and closes the model stream (throws=${throws}, tool=${hasTool})`, async () => {
    const controller = new AbortController();
    const durable: CanonicalMessage[] = [];
    let closed = false;
    const order: string[] = [];
    const loop = createLoop(async function* () {
      try {
        yield { type: "text_delta", text: "partial" };
        if (hasTool) yield { type: "tool_call_end", toolCall: { id: "partial-call", name: "read_file", input: {} } };
        controller.abort("cancel requested");
        if (throws) throw new Error("cancelled");
      } finally { closed = true; }
    }, { captureTurn: async ({ errored }) => { assert.equal(errored, false); order.push("capture"); } });
    const run = await collect(loop.run({
      ...input(), execution: { abortSignal: controller.signal },
      host: {
        persistence: { onDurableMessage: message => { durable.push(message); order.push("durable"); } },
        status: { onAgentStatusMessage: () => { order.push("status"); } },
      },
    }));
    assert.equal(closed, true);
    assert.equal(run.result.type, "aborted");
    assert.equal(Object.hasOwn(run.result, "structuredOutput"), false);
    assert.equal(durable.length, hasTool ? 0 : 1);
    assert.deepEqual(order, [...(hasTool ? [] : ["durable"]), "status", "capture"]);
    assert.deepEqual(run.events.filter(event => event.type === "agent_status").map(event => event.event), ["turn_aborted"]);
    assert.equal(run.events.filter(event => event.type === "assistant_message").length, hasTool ? 0 : 1);
    if (!hasTool) {
      assert.equal(durable[0].content[0].type, "text");
      assert.equal(durable[0].content[0].text, "partial");
      const delta = run.events.find(event => event.type === "model_event" && event.event.type === "text_delta");
      assert.ok(delta?.timeline);
      assert.equal(durable[0].content[0].timeline?.id, delta.timeline.id);
      const event = run.events.find(event => event.type === "assistant_message");
      assert.ok(event?.type === "assistant_message");
      assert.deepEqual(event.message, durable[0]);
      assert.deepEqual(run.messages.at(-1), durable[0]);
      assert.deepEqual(run.result.finalMessage, durable[0]);
    }
    assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
  });
}

for (const projection of ["remote", "supplemental", "reference", "failed"] as const) {
  test(`tool result projection (${projection}) is durable before the next request and retains timeline identity`, async () => {
    const durable: CanonicalMessage[] = [];
    let requests = 0;
    const loop = createLoop(async function* ({ prepared }) {
      requests++;
      if (requests === 1) {
        yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: { path: "a.txt" } } };
        yield { type: "message_end", finishReason: "tool_call" };
      } else {
        assert.equal(requests, 2);
        const saved = durable.flatMap(message => message.content).find(block => block.type === "tool_result" || block.type === "tool_result_reference");
        const inRequest = prepared.request.messages.flatMap(message => message.content).find(block => block.type === "tool_result" || block.type === "tool_result_reference");
        assert.ok(saved?.timeline, "result must be saved with timeline before the next request");
        assert.deepEqual(inRequest?.timeline, saved.timeline);
        if (projection === "supplemental") {
          assert.equal(prepared.request.messages.filter(message => message.content.some(block => block.type === "text" && block.text === "supplement")).length, 1);
          assert.equal(durable.filter(message => message.content.some(block => block.type === "text" && block.text === "supplement")).length, 1);
        }
        yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      }
    }, {
      applyToolResults: async request => {
        if (projection === "failed") throw new Error("result budget unavailable");
        const supplemental: CanonicalMessage[] = projection === "supplemental" ? [{ role: "user", content: [{ type: "text", text: "supplement" }] }] : [];
        const result: CanonicalMessage = projection === "reference" ? { role: "user", content: [{
          type: "tool_result_reference", toolCallId: "call", path: "/tmp/result.txt", originalBytes: 100, preview: "preview", hasMore: true,
        }] } : request.toolResultMessage;
        // A transport separately decodes the full window and its appended messages.
        return {
          messages: structuredClone([...request.messages, result, ...supplemental]),
          appendedMessages: structuredClone([result, ...supplemental]), diagnostics: [],
        };
      },
    });
    const run = await collect(loop.run({ ...input(), host: { persistence: {
      onDurableMessage: message => { durable.push(structuredClone(message)); },
    } } }));
    assert.equal(requests, 2);
    assert.equal(run.result.type, "success");
    assert.equal(run.events.filter(event => event.type === "tool_result").length, 1);
    if (projection === "reference") {
      assert.equal(durable.flatMap(message => message.content).filter(block => block.type === "tool_result_reference").length, 1);
      assert.equal(durable.flatMap(message => message.content).filter(block => block.type === "tool_result").length, 0);
    }
  });
}

test("tool result persistence failure prevents a new model request", async () => {
  let requests = 0;
  const loop = createLoop(async function* () {
    requests++;
    yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
    yield { type: "message_end", finishReason: "tool_call" };
  });
  await assert.rejects(collect(loop.run({ ...input(), host: { persistence: {
    onDurableMessage: async message => {
      if (message.content.some(block => block.type === "tool_result")) throw new Error("result persistence failed");
    },
  } } })), /result persistence failed/);
  assert.equal(requests, 1);
});

test("empty response exhaustion preserves success with errored capture and status-before-completion", async () => {
  let attempts = 0;
  const order: string[] = [];
  const loop = createLoop(async function* () {
    attempts++;
    yield { type: "message_end", finishReason: "stop" };
  }, { captureTurn: async ({ errored }) => { order.push(`capture:${errored}`); } });
  const iterator = loop.run({ ...input(), host: { persistence: {
    onDurableMessage: () => { order.push("durable"); },
  }, status: { onAgentStatusMessage: () => { order.push("status"); } } } });
  const events: AgentEvent[] = [];
  let next = await iterator.next();
  while (!next.done) {
    events.push(next.value);
    if (next.value.type === "turn_completed") order.push("completed");
    next = await iterator.next();
  }
  assert.equal(attempts, 4);
  assert.equal(next.value.result.type, "success");
  assert.equal(next.value.result.finalMessage, undefined);
  assert.deepEqual(order, ["status", "capture:true", "completed"]);
  assert.equal(events.filter(event => event.type === "turn_failed").length, 0);
});

test("capture failure does not change a successful result", async () => {
  const loop = createLoop(async function* () {
    yield { type: "text_delta", text: "done" };
    yield { type: "message_end", finishReason: "stop" };
  }, { captureTurn: async () => { throw new Error("capture unavailable"); } });
  const run = await collect(loop.run(input()));
  assert.equal(run.result.type, "success");
  assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
});

test("thrown model failure emits failure before capture and a single completion", async () => {
  const order: string[] = [];
  const loop = createLoop(async function* () { throw new Error("stream failed"); }, {
    captureTurn: async ({ errored }) => { order.push(`capture:${errored}`); },
  });
  const iterator = loop.run(input());
  let next = await iterator.next();
  while (!next.done) {
    if (["stop_failure", "agent_status", "turn_failed", "turn_completed"].includes(next.value.type)) order.push(next.value.type);
    next = await iterator.next();
  }
  assert.equal(next.value.result.type, "error");
  assert.deepEqual(order, ["stop_failure", "agent_status", "turn_failed", "capture:true", "turn_completed"]);
});


for (const boundary of ["before", "after"] as const) test(`tool cancellation ${boundary} execution preserves result pairing`, async () => {
  const controller = new AbortController();
  let executed = 0;
  const durable: CanonicalMessage[] = [];
  const loop = createLoop(async function* () {
    yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
    yield { type: "message_end", finishReason: "tool_call" };
  }, {}, async () => { executed++; controller.abort(); return []; });
  const iterator = loop.run({ ...input(), execution: { abortSignal: controller.signal }, host: {
    persistence: { onDurableMessage: m => { durable.push(m); } },
  } });
  const events: AgentEvent[] = [];
  while (true) {
    const next = await iterator.next();
    if (next.done) { assert.equal(next.value.result.type, "aborted"); break; }
    events.push(next.value);
    if (boundary === "before" && next.value.type === "tool_calls_detected") controller.abort();
  }
  assert.equal(executed, boundary === "before" ? 0 : 1);
  assert.equal(events.filter(e => e.type === "turn_completed").length, 1);
  assert.ok(events.some(e => e.type === "tool_results_projected"));
  assert.ok(durable.some(m => m.content.some(b => b.type === "tool_result" && b.toolCallId === "call")));
});

test("run initialization applies overrides before clock and execution identity", async () => {
  const order: string[] = [];
  const config: AgentRuntimeConfig = {
    agentLoop: { preset: "legacy" },
    provider: "p", model: "m", cwd: "/workspace", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
  };
  const controller = new AbortController(); controller.abort();
  const capabilities = createSidecarAgentTurnCapabilities(config, {
    now: () => { assert.equal(config.permissionMode, "plan"); order.push("now"); return new Date(0); },
    uuid: () => { order.push("uuid"); return "run-id"; },
    ports: {
      model: { prepare: async () => { throw new Error("unexpected request"); }, stream: async function* () {} },
      toolExecution: { list: () => [], executeAll: async () => [] },
    },
  });
  const loop = new AgentLoop(config, capabilities);
  assert.deepEqual(order, [], "construction does not initialize a run");
  const original = input();
  const run = await collect(loop.run({ ...original, policy: { permissionMode: "plan" }, execution: { abortSignal: controller.signal } }));
  assert.deepEqual(order.slice(0, 2), ["now", "uuid"]);
  assert.notEqual(run.messages, original.turn.messages);
  assert.deepEqual(run.messages[0], original.turn.messages[0]);
  assert.notEqual(run.messages[0], original.turn.messages[0], "Context isolates nested message values");
  assert.equal(run.result.turns, 1);
});


for (const boundary of ["persistence_failure", "consumer_close"] as const) {
  test(`assistant commit stops downstream work at ${boundary}`, async () => {
    let executions = 0;
    let captures = 0;
    let persisted = 0;
    const loop = createLoop(async function* () {
      yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
      yield { type: "message_end", finishReason: "tool_call" };
    }, { captureTurn: async () => { captures++; } }, async () => { executions++; return []; });
    const iterator = loop.run({ ...input(), host: { persistence: { onDurableMessage: () => {
      persisted++;
      if (boundary === "persistence_failure") throw new Error("assistant save failed");
    } } } });
    if (boundary === "consumer_close") {
      while (true) {
        const next = await iterator.next();
        assert.equal(next.done, false);
        if (!next.done && next.value.type === "assistant_message") break;
      }
      assert.equal(persisted, 1, "persistence precedes the committed assistant event");
      await iterator.return(undefined as never);
    } else {
      await assert.rejects(collect(iterator), /assistant save failed/);
      assert.equal(persisted, 1);
    }
    assert.equal(executions, 0);
    assert.equal(captures, 0);
    assert.equal((await iterator.next()).done, true);
  });
}
