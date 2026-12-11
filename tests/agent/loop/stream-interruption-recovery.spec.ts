import assert from "node:assert/strict";
import test from "node:test";

import { createModelRuntime } from "../../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRouterRuntime, AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { CanonicalMessage, CanonicalModelEvent, CanonicalModelRequest, CanonicalToolCall } from "../../../src/model/protocol/canonical.js";
import { createOpenAIStreamState, normalizeOpenAIStreamEvent } from "../../../src/model/providers/openai/stream.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { mapAgentEvent } from "../../../src/gateway/client/InProcessGateway.js";
import { flattenCanonicalMessage } from "../../../src/web/server/readSessionMessages.js";
import { createDefaultPermissionContext } from "../../../src/permission/protocol/types.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

test("output-limit continuation preserves distinct block identities through live and durable history", async () => {
  let requests = 0;
  const durable: CanonicalMessage[] = [];
  const events: AgentEvent[] = [];
  const loop = createLoop(async function* () {
    requests++;
    yield { type: "message_start", role: "assistant" };
    yield { type: "thinking_delta", text: "Same reasoning" };
    yield { type: "text_delta", text: "Same answer" };
    yield { type: "message_end", finishReason: requests === 1 ? "length" : "stop" };
  }, () => undefined);
  for await (const event of loop.run({
    sessionId: "output-continuation", turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "continue" }] }],
    onDurableMessage: async message => { durable.push(JSON.parse(JSON.stringify(message))); },
  })) events.push(event);

  assert.equal(requests, 2);
  const live = events.flatMap(event => mapAgentEvent(event, "turn-1"))
    .filter(event => event.type === "assistant_text_delta" || event.type === "assistant_thinking_delta");
  const history = durable.flatMap((message, index) => flattenCanonicalMessage(message, { sessionKey: "output-continuation", index }));
  assert.equal(live.length, 4);
  assert.equal(new Set(live.map(event => event.blockId)).size, 4);
  assert.ok(live.every(event => typeof event.blockId === "string"));
  assert.deepEqual(history.map(message => message.blockId), live.map(event => event.blockId));
  assert.deepEqual(history.map(message => message.text), ["Same reasoning", "Same answer", "Same reasoning", "Same answer"]);
});

for (const completeFirst of [false, true]) test(`agent loop drops interrupted response tools (complete first call: ${completeFirst})`, async () => {
  const requests: CanonicalModelRequest[] = [];
  let scheduledToolCalls = 0;
  const loop = createLoop(async function* (_decision, request) {
    requests.push(request);
    if (requests.length === 1) {
      yield { type: "message_start", role: "assistant" };
      if (completeFirst) {
        yield { type: "tool_call_start", id: "complete-but-discarded", name: "write_file" };
        yield { type: "tool_call_end", toolCall: { id: "complete-but-discarded", name: "write_file", input: { path: "unused", content: "unused" } } };
      }

      yield { type: "tool_call_start", id: "call-1", name: "write_file" };
      yield { type: "tool_call_delta", id: "call-1", delta: '{"path":"deck.mjs","content":"partial"' };
      yield {
        type: "error",
        error: {
          provider: "test",
          protocol: "openai",
          code: "timeout",
          message: "Stream idle timeout",
          retryable: true,
          streamInterruption: {
            phase: "tool_call",
            activeToolCalls: [{ id: "call-1", name: "write_file", argumentChars: 39 }],
          },
        },
      };
      return;
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "recovered" };
    yield { type: "message_end", finishReason: "stop" };
  }, () => { scheduledToolCalls += 1; });

  const events: AgentEvent[] = [];
  for await (const event of loop.run({
    sessionId: "stream-interruption",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a deck builder" }] }],
  })) {
    events.push(event);
  }

  assert.equal(requests.length, 2);
  assert.equal(scheduledToolCalls, 0);
  const recoveredDelta = events.find(event => event.type === "model_event" && event.event.type === "text_delta");
  assert.ok(recoveredDelta?.timeline);
  assert.equal(recoveredDelta.timeline.previousId, undefined, "a discarded response tool must not leave a predecessor dependency");

  assert.ok(events.some((event) => event.type === "turn_continued"));
  assert.ok(!events.some((event) => event.type === "turn_failed"));
  const recoveryRequest = requests[1]!;
  const recoveryText = recoveryRequest.messages.at(-1)?.content[0];
  assert.equal(recoveryText?.type, "text");
  assert.match(recoveryText?.type === "text" ? recoveryText.text : "", /small focused write_file or edit_file calls/);
  assert.doesNotMatch(JSON.stringify(recoveryRequest.messages), /\"content\":\"partial/);
});

test("agent loop recovers an unknown finish reason before treating the turn as successful", async () => {
  const requests: CanonicalModelRequest[] = [];
  const loop = createLoop(async function* (_decision, request) {
    requests.push(request);
    if (requests.length === 1) {
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "partial" };
      yield { type: "message_end", finishReason: "unknown" };
      return;
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "recovered" };
    yield { type: "message_end", finishReason: "stop" };
  }, () => undefined);

  const events: Array<{ type: string }> = [];
  for await (const event of loop.run({
    sessionId: "unknown-finish",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write an answer" }] }],
  })) {
    events.push(event);
  }

  assert.equal(requests.length, 2);
  assert.ok(events.some((event) => event.type === "turn_continued"));
  assert.ok(!events.some((event) => event.type === "unknown_finish_reason"));
  const recoveryText = requests[1]!.messages.at(-1)?.content[0];
  assert.equal(recoveryText?.type, "text");
  assert.match(recoveryText?.type === "text" ? recoveryText.text : "", /without a recognized finish reason/);
});

test("unknown finish with literal tool syntax uses ordinary finish recovery", async () => {
  const requests: CanonicalModelRequest[] = [];
  let scheduledToolCalls = 0;
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"deck.mjs"';
  const loop = createLoop(async function* (_decision, request) {
    requests.push(request);
    if (requests.length === 1) {
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: partialToolText };
      yield { type: "message_end", finishReason: "unknown" };
      return;
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "recovered" };
    yield { type: "message_end", finishReason: "stop" };
  }, () => { scheduledToolCalls += 1; });

  for await (const _event of loop.run({
    sessionId: "unknown-partial-tool",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a deck builder" }] }],
  })) {
    // Consume the complete recovery flow.
  }

  assert.equal(requests.length, 2);
  assert.equal(scheduledToolCalls, 0);
  const recoveryText = requests[1]!.messages.at(-1)?.content[0];
  assert.equal(recoveryText?.type, "text");
  assert.match(recoveryText?.type === "text" ? recoveryText.text : "", /without a recognized finish reason/);
  assert.doesNotMatch(recoveryText?.type === "text" ? recoveryText.text : "", /deck\.mjs|partial-secret/);
  assert.ok(requests[1]!.messages.some((message) => message.role === "assistant" && message.content.some((block) => block.type === "text" && block.text === partialToolText)));
});

test("stream interruption preserves incomplete tool examples as text", async () => {
  const requests: CanonicalModelRequest[] = [];
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"secret.mjs"';
  const loop = createLoop(async function* (_decision, request) {
    requests.push(request);
    if (requests.length === 1) {
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: partialToolText };
      yield {
        type: "error",
        error: {
          provider: "test",
          protocol: "openai",
          code: "timeout",
          message: "Stream idle timeout",
          retryable: true,
          streamInterruption: { phase: "text" },
        },
      };
      return;
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "recovered" };
    yield { type: "message_end", finishReason: "stop" };
  }, () => undefined);

  for await (const _event of loop.run({
    sessionId: "interrupted-partial-tool",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    // Consume the complete recovery flow.
  }

  assert.equal(requests.length, 2);
  assert.ok(requests[1]!.messages.some((message) => message.role === "assistant" && message.content.some((block) => block.type === "text" && block.text === partialToolText)));
  const recoveryText = requests[1]!.messages.at(-1)?.content[0];
  assert.equal(recoveryText?.type, "text");
  assert.match(recoveryText?.type === "text" ? recoveryText.text : "", /Continue exactly where the visible response ended/);
  assert.doesNotMatch(recoveryText?.type === "text" ? recoveryText.text : "", /deck\.mjs|partial-secret/);
});

test("cancelling stream interruption recovery preserves literal tool syntax", async () => {
  const controller = new AbortController();
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"secret.mjs"';
  const loop = createLoop(async function* (_decision, _request, context) {
    if (context.abortSignal?.aborted) {
      throw new Error("aborted");
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: partialToolText };
    yield {
      type: "error",
      error: {
        provider: "test",
        protocol: "openai",
        code: "timeout",
        message: "Stream idle timeout",
        retryable: true,
        streamInterruption: { phase: "text" },
      },
    };
  }, () => undefined);

  const events: Array<{ type: string; result?: { finalMessage?: CanonicalMessage } }> = [];
  for await (const event of loop.run({
    sessionId: "cancel-interrupted-partial-tool",
    turnId: "turn-1",
    abortSignal: controller.signal,
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    events.push(event as typeof events[number]);
    if (event.type === "turn_continued") {
      controller.abort();
    }
  }

  const completed = events.find((event) => event.type === "turn_completed");
  assert.equal(completed?.result?.finalMessage?.content.find((block) => block.type === "text")?.text, partialToolText);
});

test("incomplete tool syntax with stop completes without recovery", async () => {
  const controller = new AbortController();
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"secret.mjs"';
  const loop = createLoop(async function* (_decision, _request, context) {
    if (context.abortSignal?.aborted) {
      throw new Error("aborted");
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: partialToolText };
    yield { type: "message_end", finishReason: "stop" };
  }, () => undefined);

  const events: Array<{ type: string; result?: { finalMessage?: CanonicalMessage } }> = [];
  for await (const event of loop.run({
    sessionId: "cancel-partial-tool-recovery",
    turnId: "turn-1",
    abortSignal: controller.signal,
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    events.push(event as typeof events[number]);
    if (event.type === "turn_continued") {
      controller.abort();
    }
  }

  const completed = events.find((event) => event.type === "turn_completed");
  assert.equal(completed?.result?.finalMessage?.content.find((block) => block.type === "text")?.text, partialToolText);
  assert.equal(events.some((event) => event.type === "turn_continued"), false);
});

test("stream interruption preserves complete tool examples as text", async () => {
  const requests: CanonicalModelRequest[] = [];
  const completeToolText = 'Prefix <tool_call>{"name":"write_file","arguments":{"path":"safe.mjs","content":"secret"}}</tool_call>';
  const loop = createLoop(async function* (_decision, request) {
    requests.push(request);
    if (requests.length === 1) {
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: completeToolText };
      yield {
        type: "error",
        error: {
          provider: "test",
          protocol: "openai",
          code: "timeout",
          message: "Stream idle timeout",
          retryable: true,
          streamInterruption: { phase: "text" },
        },
      };
      return;
    }
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "recovered" };
    yield { type: "message_end", finishReason: "stop" };
  }, () => undefined);

  for await (const _event of loop.run({
    sessionId: "interrupted-complete-tool",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    // Consume the complete recovery flow.
  }

  assert.equal(requests.length, 2);
  assert.ok(requests[1]!.messages.some((message) => message.role === "assistant" && message.content.some((block) => block.type === "text" && block.text === completeToolText)));
  const recoveryText = requests[1]!.messages.at(-1)?.content[0];
  assert.equal(recoveryText?.type, "text");
  assert.match(recoveryText?.type === "text" ? recoveryText.text : "", /Continue exactly where the visible response ended/);
  assert.doesNotMatch(recoveryText?.type === "text" ? recoveryText.text : "", /safe\.mjs|secret/);
});

test("stream interruption exhaustion persists the final safe text fragment", async () => {
  const durable: string[] = [];
  let attempt = 0;
  const loop = createLoop(async function* (_decision, request) {
    attempt++;
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "final-fragment-" + attempt };
    yield {
      type: "error",
      error: {
        provider: "test",
        protocol: "openai",
        code: "timeout",
        message: "Stream idle timeout",
        retryable: true,
        streamInterruption: { phase: "text" },
      },
    };
  }, () => undefined);

  for await (const _event of loop.run({
    sessionId: "interrupted-exhausted",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "answer" }] }],
    onDurableMessage: async (message) => {
      durable.push(message.content.filter((block) => block.type === "text").map((block) => block.text).join(""));
    },
  })) {
    // Consume the complete recovery flow.
  }

  assert.equal(attempt, 6);
  assert.equal(durable.at(-1), "final-fragment-6");
});

test("unknown finish exhaustion persists the final safe text fragment", async () => {
  const durable: string[] = [];
  let attempt = 0;
  const loop = createLoop(async function* (_decision, request) {
    attempt++;
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: "unknown-fragment-" + attempt };
    yield { type: "message_end", finishReason: "unknown" };
  }, () => undefined);

  for await (const _event of loop.run({
    sessionId: "unknown-exhausted",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "answer" }] }],
    onDurableMessage: async (message) => {
      durable.push(message.content.filter((block) => block.type === "text").map((block) => block.text).join(""));
    },
  })) {
    // Consume the complete recovery flow.
  }

  assert.equal(attempt, 6);
  assert.equal(durable.at(-1), "unknown-fragment-6");
});

test("literal tool syntax without message_end does not trigger tool recovery", async () => {
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"secret.mjs","content":"partial-secret"';
  let attempt = 0;
  const loop = createLoop(async function* () {
    attempt++;
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: partialToolText };
  }, () => undefined);

  const events: Array<{ type: string; result?: { finalMessage?: CanonicalMessage } }> = [];
  for await (const event of loop.run({
    sessionId: "partial-tool-exhausted",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    events.push(event as typeof events[number]);
  }

  assert.equal(attempt, 1);
  const completed = events.find((event) => event.type === "turn_completed");
  assert.equal(completed?.result?.finalMessage?.content.find((block) => block.type === "text")?.text, partialToolText);
});

test("stream interruption exhaustion preserves literal tool syntax", async () => {
  const partialToolText = '<tool_call>{"name":"write_file","arguments":{"path":"secret.mjs","content":"partial-secret-3"';
  const loop = createLoop(async function* () {
    yield { type: "message_start", role: "assistant" };
    yield { type: "text_delta", text: partialToolText };
    yield {
      type: "error",
      error: {
        provider: "test",
        protocol: "openai",
        code: "timeout",
        message: "Stream idle timeout",
        retryable: true,
        streamInterruption: { phase: "text" },
      },
    };
  }, () => undefined);

  const events: Array<{ type: string; result?: { finalMessage?: CanonicalMessage } }> = [];
  for await (const event of loop.run({
    sessionId: "interrupted-unsafe-final",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "write a file" }] }],
  })) {
    events.push(event as typeof events[number]);
  }

  const completed = events.find((event) => event.type === "turn_completed");
  assert.equal(completed?.result?.finalMessage?.content.find((block) => block.type === "text")?.text, partialToolText);
});

const literalToolExamples = {
  think: '<think>I considered <tool_call>{"name":"read_file","arguments":{"path":"README.md"}}</tool_call> but do not need it.</think>Answer without using tools.',
  bare: '<tool_call>{"name":"read_file","arguments":{"path":"README.md"}}</tool_call>',
  fenced: '```xml\n<tool_call>{"name":"read_file","arguments":{"path":"README.md"}}</tool_call>\n```',
  inline: 'Example: `<tool_call>{"name":"read_file","arguments":{"path":"README.md"}}</tool_call>`.',
  incomplete: '<think>The opening tag is <tool_call>.</think>Answer without using tools.',
  malformed: '<tool_call>{invalid json}</tool_call>',
  qwen: '<tool_call><function=read_file><parameter=path>README.md</parameter></function></tool_call>',
  deepseek: '<｜DSML｜tool_calls><｜DSML｜invoke name="read_file"><｜DSML｜parameter name="path" string="true">README.md</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜tool_calls>',
  mistral: '[TOOL_CALLS] [{"name":"read_file","arguments":{"path":"README.md"}}]',
  llama: '<|python_tag|>{"name":"read_file","parameters":{"path":"README.md"}}',
};

for (const [name, text] of Object.entries(literalToolExamples)) {
  for (const chunked of [false, true]) {
    test(`OpenAI ${name} text stays literal through assembler and AgentLoop (${chunked ? "character chunks" : "whole chunk"})`, async () => {
      let requests = 0;
      const scheduled: CanonicalToolCall[] = [];
      const durable: CanonicalMessage[] = [];
      const reasoning = `Native reasoning can quote examples too: ${literalToolExamples.bare}`;
      const loop = createLoop(async function* () {
        requests++;
        // Bound failures if a future regression starts retrying this example.
        assert.equal(requests, 1, "literal text must not trigger another model request");
        const state = createOpenAIStreamState();
        if (chunked) {
          yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { reasoning_content: reasoning } }] }, state);
        }
        for (const content of chunked ? [...text] : [text]) {
          yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { content } }] }, state);
        }
        yield* normalizeOpenAIStreamEvent({ choices: [{ delta: {}, finish_reason: "stop" }] }, state);
      }, (calls) => { scheduled.push(...calls); });

      const events = [];
      for await (const event of loop.run({
        sessionId: `literal-${name}`,
        turnId: "turn-1",
        messages: [{ role: "user", content: [{ type: "text", text: "Explain special tokens and tool-call formats." }] }],
        onDurableMessage: async (message) => { durable.push(message); },
      })) events.push(event);

      assert.equal(requests, 1);
      assert.deepEqual(scheduled, []);
      assert.equal(events.some((event) => ["turn_continued", "turn_failed", "warning", "tool_result_message"].includes(event.type)), false);
      assert.equal(events.find((event) => event.type === "turn_completed")?.result.type, "success");
      assert.equal(durable.length, 1);
      const blockIds = [...new Set(events.flatMap(event =>
        event.type === "model_event" && event.blockId ? [event.blockId] : []))];
      assert.equal(blockIds.length, chunked ? 2 : 1);
      assert.ok(durable[0]!.content.every(block => block.timeline?.version === 1));
      assert.deepEqual(durable[0]!.content.map(({ timeline: _timeline, ...block }) => block), [
        ...(chunked ? [{ type: "thinking", text: reasoning, reasoningContent: reasoning, blockId: blockIds[0] }] : []),
        { type: "text", text, blockId: blockIds.at(-1) },
      ]);
    });
  }
}

test("native OpenAI tool calls still dispatch exactly once alongside literal examples", async () => {
  let requests = 0;
  const scheduled: CanonicalToolCall[] = [];
  const durable: CanonicalMessage[] = [];
  const loop = createLoop(async function* () {
    requests++;
    assert.ok(requests <= 2);
    const state = createOpenAIStreamState();
    if (requests === 1) {
      yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { content: literalToolExamples.think } }] }, state);
      yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { tool_calls: [{
        index: 0, id: "native-read", type: "function", function: { name: "read_file", arguments: '{"path":' },
      }] } }] }, state);
      yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { tool_calls: [{
        index: 0, function: { arguments: '"actual.txt"}' },
      }] }, finish_reason: "tool_calls" }] }, state);
    } else {
      yield* normalizeOpenAIStreamEvent({ choices: [{ delta: { content: "Done." }, finish_reason: "stop" }] }, state);
    }
  }, (calls) => { scheduled.push(...calls); });

  const events = [];
  for await (const event of loop.run({
    sessionId: "native-with-example",
    turnId: "turn-1",
    messages: [{ role: "user", content: [{ type: "text", text: "Read actual.txt." }] }],
    onDurableMessage: async (message) => { durable.push(message); },
  })) events.push(event);

  assert.equal(requests, 2);
  assert.deepEqual(scheduled.map(({ id, name, input }) => ({ id, name, input })), [
    { id: "native-read", name: "read_file", input: { path: "actual.txt" } },
  ]);
  assert.equal(durable[0]!.content.find((block) => block.type === "text")?.text, literalToolExamples.think);
  assert.equal(events.find((event) => event.type === "turn_completed")?.result.type, "success");
});

// Drive the real router and provider stream with synthetic HTTP responses.
function providerRouter(fetch: typeof globalThis.fetch, streamMaxRetries?: number, protocol = "openai") {
  const config = parseModelConfig({ providers: { test: {
    protocol, url: "https://example.test/v1", apiKey: "test",
    retry: { baseDelayMs: 0, maxDelayMs: 0, streamMaxRetries }, models: { "test-model": {} },
  } } });
  return createRouterRuntime({
    scenarios: { default: { id: "test/test-model", provider: "test", model: "test-model" } },
    stats: { enabled: false },
  }, { modelRuntime: createModelRuntime(config, { fetch }) });
}

function sse(delta: object, finish_reason?: string) {
  const frame = JSON.stringify({ choices: [{ delta, finish_reason }] });
  return new Response("data: " + frame + "\r\n\r\n", { headers: { "content-type": "text/event-stream" } });
}

function fileDelta(args: string) {
  return { tool_calls: [{ index: 0, id: "file-call", type: "function", function: { name: "write_file", arguments: args } }] };
}

for (const recover of [true, false]) {
  test(`five retries across transport, tool interruption and malformed arguments (recover: ${recover})`, async t => {
    let requests = 0;
    const requestsAfterWrite: string[] = [];
    const router = providerRouter(async (_url, init) => {
      requests++;
      if (requests === 1) return sse(fileDelta('{"content":"complete"}'), "tool_calls");
      requestsAfterWrite.push(String(init?.body));
      switch (requests) {
        case 2: case 5: return new Response('{"error":{"message":"Server unavailable"}}', { status: 503 });
        case 3: return sse(fileDelta('{"content":"partial-secret'));
        case 4: return sse(fileDelta('{"content":"partial-secret'), "length");
        case 6: return sse(fileDelta('{"content":"partial-secret'), "tool_calls");
        case 7: return recover ? sse({ content: "finished" }, "stop") : sse(fileDelta('{"content":"partial-secret'), "tool_calls");
        default: assert.fail("Retry limit exceeded");
      }
    });
    t.after(() => router.shutdown());
    const scheduled: CanonicalToolCall[] = [];
    const durable: CanonicalMessage[] = [];
    const events: AgentEvent[] = [];
    for await (const event of createLoop(router.execute, calls => scheduled.push(...calls)).run({
      sessionId: "mixed-retry", turnId: "turn-1",
      messages: [{ role: "user", content: [{ type: "text", text: "Create and check a file" }] }],
      onDurableMessage: async message => { durable.push(message); },
    })) events.push(event);
    assert.equal(requests, 7, "one completed work step, then one initial attempt and five retries");
    assert.deepEqual(scheduled.map(call => call.input), [{ content: "complete" }]);
    assert.equal(durable.flatMap(m => m.content).filter(block => block.type === "tool_call").length, 1);
    assert.doesNotMatch(JSON.stringify(durable), /partial-secret/);
    assert.ok(requestsAfterWrite.every(body => !body.includes("partial-secret")));
    assert.deepEqual(events.filter(e => e.type === "retry_progress").map(e => e.detail.attempt), [2, 3, 5]);
    const result = events.find(e => e.type === "turn_completed")?.result;
    assert.equal(result?.type, recover ? "success" : "error");
    if (!recover) {
      assert.equal(result?.finalMessage, undefined);
      const status = events.find(e => e.type === "agent_status" && e.event === "tool_call_recovery_exhausted");
      assert.ok(status);
    }
  });
}

for (const [kind, retries, expected] of [
  ["unavailable", undefined, 6], ["output-limit", undefined, 6], ["unauthorized", undefined, 1],
  ["truncated", 0, 1], ["incomplete-frame", 2, 3], ["empty", 2, 3],
] as const) {
  test(`the complete agent respects the configured retry limit for ${kind}`, async t => {
    let requests = 0;
    const router = providerRouter(async () => {
      assert.ok(++requests <= expected, "retry limit exceeded");
      if (kind === "unavailable") return new Response("temporarily unavailable", { status: 503 });
      if (kind === "output-limit") return new Response('{"error":{"message":"maximum output tokens exceeded"}}', { status: 400 });
      if (kind === "unauthorized") return new Response("invalid api key", { status: 401 });
      if (kind === "empty") return sse({ reasoning_content: "thinking only" }, "stop");
      if (kind === "incomplete-frame") return new Response('data: {"choices": [');
      return sse(fileDelta('{"content":"partial'), "tool_calls");
    }, retries);
    t.after(() => router.shutdown());
    const events: AgentEvent[] = [];
    for await (const event of createLoop(router.execute, () => assert.fail("Unexpected tool execution")).run({
      sessionId: "model-error", turnId: "turn-1", messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
    })) events.push(event);
    assert.equal(requests, expected);
    assert.equal(events.find(e => e.type === "turn_completed")?.result.type, "error");
  });
}

for (const protocol of ["anthropic", "openai-responses"] as const) {
  test(`${protocol} refusal discards complete and malformed sibling tool calls without retrying`, async t => {
    const frames: object[] = [];
    for (const [index, args] of ['{"content":"complete"}', '}'].entries()) {
      const id = `call-${index}`;
      if (protocol === "anthropic") {
        frames.push(
          { type: "content_block_start", index, content_block: { type: "tool_use", id, name: "write_file", input: {} } },
          { type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: args } },
          { type: "content_block_stop", index },
        );
      } else {
        frames.push(
          { type: "response.output_item.added", item: { id, type: "function_call", name: "write_file" } },
          { type: "response.function_call_arguments.done", item_id: id, arguments: args },
          { type: "response.output_item.done", item: { id, type: "function_call", arguments: args } },
        );
      }
    }
    frames.push(protocol === "anthropic"
      ? { type: "message_delta", delta: { stop_reason: "refusal" } }
      : { type: "response.incomplete", response: { incomplete_details: { reason: "content_filter" } } });
    let requests = 0;
    const router = providerRouter(async () => {
      requests++;
      return new Response(frames.map(frame => `data: ${JSON.stringify(frame)}\n\n`).join(""));
    }, 1, protocol);
    t.after(() => router.shutdown());
    const scheduled: CanonicalToolCall[] = [];
    const durable: CanonicalMessage[] = [];
    const events: AgentEvent[] = [];
    for await (const event of createLoop(router.execute, calls => scheduled.push(...calls), { jsonSelfCorrect: true }).run({
      sessionId: "filtered-call", turnId: "turn", messages: [{ role: "user", content: [{ type: "text", text: "Write a section" }] }],
      onDurableMessage: async message => { durable.push(message); },
    })) events.push(event);
    assert.equal(requests, 1);
    assert.ok(events.some(e => e.type === "model_event" && e.event.type === "message_end" && e.event.finishReason === "content_filter"));
    assert.deepEqual(scheduled, []);
    assert.ok(durable.every(message => message.content.every(block => block.type !== "tool_call")));
    assert.ok(events.every(e => e.type !== "retry_progress" && e.type !== "turn_failed"));
  });
}

for (const reason of ["MALFORMED_FUNCTION_CALL", "UNEXPECTED_TOOL_CALL", "prompt_block"]) {
  test(`Google ${reason} discards sibling calls and reports the correct recovery`, async t => {
    const config = parseModelConfig({ providers: { test: {
      protocol: "google", url: "https://example.test", apiKey: "synthetic",
      retry: { streamMaxRetries: 1, baseDelayMs: 0 }, models: { "test-model": {} },
    } } });
    let attempts = 0;
    const modelRuntime = createModelRuntime(config, { googleClientFactory: () => ({ models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => (async function* () {
        attempts++;
        if (attempts === 1) {
          if (reason === "prompt_block") {
            yield { promptFeedback: { blockReason: "SAFETY" } } as never;
          } else {
            yield { candidates: [{ content: { parts: [{ functionCall: {
              id: "unexecuted", name: "write_file", args: { content: "incomplete batch" },
            } }] } }] } as never;
            yield { candidates: [{ finishReason: reason }] } as never;
          }
        } else if (reason !== "prompt_block" && attempts === 2) {
          yield { candidates: [{ content: { parts: [{ functionCall: {
            id: "finished", name: "write_file", args: { content: "valid" },
          } }] }, finishReason: "STOP" }] } as never;
        } else {
          yield { candidates: [{ content: { parts: [{ text: "Recovered." }] }, finishReason: "STOP" }] } as never;
        }
      })(),
    } }) });
    const router = createRouterRuntime({ scenarios: { default: {
      id: "test/test-model", provider: "test", model: "test-model",
    } }, stats: { enabled: false } }, { modelRuntime });
    t.after(() => router.shutdown());
    const durable: CanonicalMessage[] = [];
    const scheduled: CanonicalToolCall[] = [];
    const events: AgentEvent[] = [];
    for await (const event of createLoop(router.execute, calls => scheduled.push(...calls), { jsonSelfCorrect: true }).run({
      sessionId: "google-finish", turnId: "turn",
      messages: [{ role: "user", content: [{ type: "text", text: "Write a section" }] }],
      onDurableMessage: async message => { durable.push(message); },
    })) events.push(event);
    assert.deepEqual(scheduled.map(call => call.id), reason === "prompt_block" ? [] : ["finished"]);
    assert.doesNotMatch(JSON.stringify(durable), /incomplete batch/);
    assert.equal(attempts, reason === "prompt_block" ? 1 : 3);
    assert.equal(events.find(e => e.type === "turn_completed")?.result.type, "success");
    if (reason === "prompt_block") {
      assert.ok(events.some(e => e.type === "model_event" && e.event.type === "message_end" && e.event.finishReason === "content_filter"));
    } else {
      assert.ok(events.some(e => e.type === "model_event" && e.event.type === "error" && e.event.error.code === "invalid_tool_arguments"));
      assert.equal(events.filter(e => e.type === "retry_progress").length, 1);
    }
  });
}

for (const phase of ["before dispatch", "after execution"] as const) {
  test(`cancellation ${phase} pairs durable tool calls with their actual outcome`, async t => {
    const abort = new AbortController();
    let requests = 0, executions = 0;
    const router = providerRouter(async () => {
      assert.equal(++requests, 1);
      return sse(fileDelta('{"content":"complete"}'), "tool_calls");
    });
    t.after(() => router.shutdown());
    const loop = createLoop(router.execute, () => {
      executions++;
      if (phase === "after execution") abort.abort();
    });
    const durable: CanonicalMessage[] = [];
    const events: AgentEvent[] = [];
    for await (const event of loop.run({
      sessionId: "cancel-tool", turnId: "turn", abortSignal: abort.signal,
      messages: [{ role: "user", content: [{ type: "text", text: "Run a tool" }] }],
      onDurableMessage: async message => { durable.push(message); },
    })) {
      events.push(event);
      if (event.type === "tool_calls_detected" && phase === "before dispatch") abort.abort();
    }
    assert.equal(executions, phase === "after execution" ? 1 : 0);
    const result = events.find(e => e.type === "turn_completed")?.result;
    assert.equal(result?.type, "aborted");
    assert.equal(result.stopReason, "aborted_tools");
    const blocks = durable.flatMap(message => message.content);
    assert.deepEqual(blocks.filter(b => b.type === "tool_call").map(b => b.id), ["file-call"]);
    assert.deepEqual(blocks.filter(b => b.type === "tool_result").map(b => [b.toolCallId, !!b.isError]),
      [["file-call", phase === "before dispatch"]]);
    const outcome = events.find(e => e.type === "tool_result")?.result;
    if (phase === "before dispatch") {
      assert.equal(outcome?.type, "error");
      assert.equal(outcome.error.code, "tool_aborted");
    } else {
      assert.equal(outcome?.type, "success");
    }
  });
}

function createLoop(
  execute: AgentRouterRuntime["execute"],
  onSchedule: (calls: CanonicalToolCall[]) => void,
  overrides: Partial<AgentRuntimeConfig> = {},
): AgentLoop {
  const router: AgentRouterRuntime = {
    invalidateSticky: () => ({ orchestrating: false }),
    decide: async ({ request }) => ({
      provider: request.provider,
      model: request.model,
      scenarioType: "default",
      isSubagent: false,
      orchestrating: false,
      resolvedFrom: "explicit",
      mutations: {},
    }),
    execute,
    stream: async function* (): AsyncIterable<CanonicalModelEvent> {
      yield { type: "message_end", finishReason: "stop" };
    },
    materializeRequest: (decision, request) => ({ ...request, provider: decision.provider, model: decision.model }),
    observeUsage: () => undefined,
  };
  const config: AgentRuntimeConfig = {
    provider: "test",
    model: "test-model",
    cwd: "/workspace/project",
    maxContextTokens: 32_768,
    permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({
      cwd: "/workspace/project",
      mode: "bypassPermissions",
      canPrompt: false,
      bypassAvailable: true,
    }),
    ...overrides,
  };
  const context: AgentRuntimeDependencies["context"] = {
    prepareForModel: async (input) => ({
      messages: input.messages,
      systemPrompt: undefined,
      systemPromptParts: [],
      tools: input.tools,
      diagnostics: [],
      boundaries: [],
    }),
    applyToolResults: async (input) => ({ messages: input.messages, diagnostics: [] }),
    recoverFromModelError: async () => ({ type: "give_up", reason: "test" }),
    captureTurn: async () => undefined,
  };
  return new AgentLoop(config, {
    router,
    tools: {
      registry: new ToolRegistry(),
      scheduler: {
        async executeAll(calls) {
          onSchedule(calls);
          return calls.map((call) => ({
            type: "success" as const,
            toolCallId: call.id,
            toolName: call.name,
            content: [{ type: "text" as const, text: "fixture tool result" }],
            startedAt: new Date(0).toISOString(),
            completedAt: new Date(0).toISOString(),
          }));
        },
      },
    },
    context,
  });
}
