import assert from "node:assert/strict";
import test from "node:test";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent, CanonicalModelRequest, ModelProtocol } from "../../../src/model/protocol/canonical.js";
import { streamModel } from "../../../src/model/streaming/streamModel.js";
import { applyModelEventToAssembler, assembleAssistantMessage, createModelMessageAssemblerState } from "../../../src/model/streaming/assembleModelMessage.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const request: CanonicalModelRequest = { provider: "test", model: "model", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
const fixtures = {
  openai: { choices: [{ message: { role: "assistant", content: "hello", reasoning_content: "think", tool_calls: [{ id: "call_1", type: "function", function: { name: "lookup", arguments: '{"q":"x"}' } }] }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 10, completion_tokens: 4, cost: 0.02 } },
  anthropic: { type: "message", role: "assistant", content: [{ type: "thinking", thinking: "think", signature: "sig" }, { type: "text", text: "hello" }, { type: "tool_use", id: "call_1", name: "lookup", input: { q: "x" } }], stop_reason: "tool_use", usage: { input_tokens: 10, output_tokens: 4 } },
  "openai-responses": { object: "response", status: "completed", output: [{ type: "reasoning", summary: [{ type: "summary_text", text: "think" }] }, { type: "message", content: [{ type: "output_text", text: "hello" }] }, { type: "function_call", call_id: "call_1", name: "lookup", arguments: '{"q":"x"}' }], usage: { input_tokens: 10, output_tokens: 4, cost: 0.02 } },
  google: { candidates: [{ content: { parts: [{ thought: true, text: "think", thoughtSignature: "sig" }, { text: "hello" }, { functionCall: { id: "call_1", name: "lookup", args: { q: "x" } } }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4 } },
};
function config(protocol: ModelProtocol, supportsStreaming = true) {
  return parseModelConfig({ providers: { test: { protocol, url: "https://example.test/v1", apiKey: "key", timeoutMs: 30, retry: { requestMaxRetries: 0, streamMaxRetries: 0, streamIdleTimeoutMs: 30 }, models: { model: { capabilities: { supportsStreaming } } } } } });
}
async function collect(iterable: AsyncIterable<CanonicalModelEvent>) {
  const events: CanonicalModelEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}
function assertAssembled(events: CanonicalModelEvent[], protocol: ModelProtocol) {
  const state = createModelMessageAssemblerState();
  for (const event of events) applyModelEventToAssembler(state, event);
  const result = assembleAssistantMessage(state);
  assert.equal(result.hasMessageEnd, true);
  assert.equal(result.error, undefined);
  assert.equal(result.message.content?.find(b => b.type === "text")?.text, "hello");
  const thinking = result.message.content?.find(b => b.type === "thinking");
  assert.equal(thinking?.text, "think");
  if (protocol === "anthropic" || protocol === "google") assert.equal(thinking?.signature, "sig");
  if (protocol === "openai") assert.equal(thinking?.reasoningContent, "think");
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0]?.name, "lookup");
  assert.deepEqual(result.toolCalls[0]?.input, { q: "x" });
  assert.equal(result.usage?.inputTokens, 10);
  assert.equal(result.usage?.outputTokens, 4);
  if (protocol === "openai" || protocol === "openai-responses") assert.equal(result.usage?.nativeCost, 0.02);
  assert.equal(result.finishReason, protocol === "google" ? "stop" : "tool_call");
  assert.equal(events.filter(e => e.type === "message_end").length, 1);
  assert.equal(events.filter(e => e.type === "text_delta").length, 1);
  assert.equal(events[0]?.type, "request_started");
}

for (const protocol of ["openai", "anthropic", "openai-responses"] as const) {
  test(`${protocol}: capability disables HTTP streaming even when requested`, async () => {
    let calls = 0;
    const events = await collect(streamModel({ ...request, stream: true }, config(protocol, false), {
      fetch: async (_url, init) => {
        calls++;
        const body = JSON.parse(String(init?.body));
        assert.equal(body.stream, false);
        assert.equal(body.stream_options, undefined);
        return Response.json(fixtures[protocol]);
      },
    }));
    assert.equal(calls, 1);
    assertAssembled(events, protocol);
  });
  for (const contentType of ["application/json; charset=utf-8", "application/vnd.provider+json"]) {
    test(`${protocol}: streaming request accepts ${contentType} without another request`, async () => {
      let calls = 0;
      const events = await collect(streamModel(request, config(protocol), {
        fetch: async (_url, init) => {
          calls++;
          assert.equal(JSON.parse(String(init?.body)).stream, true);
          return new Response(JSON.stringify(fixtures[protocol]), { headers: { "content-type": contentType } });
        },
      }));
      assert.equal(calls, 1);
      assertAssembled(events, protocol);
    });
  }
}

test("explicit stream:false uses complete for a streaming-capable model", async () => {
  const events = await collect(streamModel({ ...request, stream: false }, config("openai"), {
    fetch: async (_url, init) => {
      assert.equal(JSON.parse(String(init?.body)).stream, false);
      return Response.json(fixtures.openai);
    },
  }));
  assertAssembled(events, "openai");
});

test("Google non-streaming capability uses generateContent", async () => {
  let calls = 0;
  const events = await collect(streamModel({ ...request, stream: true }, config("google", false), {
    googleClientFactory: () => ({ models: {
      generateContent: async () => { calls++; return fixtures.google as never; },
      generateContentStream: async () => { throw new Error("must not stream"); },
    } }),
  }));
  assert.equal(calls, 1);
  assertAssembled(events, "google");
});

for (const stream of [false, true]) {
  for (const raw of ["not-json", "{}", '{"choices":[]}', '{"choices":[{"delta":{"content":"not a completion"}}]}', JSON.stringify({ error: { message: "invalid API key", type: "authentication_error" } })]) {
    test(`stream=${stream}: rejects invalid completion ${raw}`, async () => {
      const events: CanonicalModelEvent[] = [];
      await assert.rejects(async () => {
        for await (const event of streamModel({ ...request, stream }, config("openai"), {
          fetch: async () => new Response(raw, { headers: { "content-type": "application/json" } }),
        })) events.push(event);
      });
      assert.equal(events.some(e => e.type === "message_start" || e.type === "message_end" || e.type === "text_delta"), false);
    });
  }
  for (const failure of ["abort", "timeout"] as const) {
    test(`stream=${stream}: ${failure} while reading JSON cannot succeed`, async () => {
      const controller = new AbortController();
      let cancelled = false;
      const events: CanonicalModelEvent[] = [];
      const timer = setTimeout(() => { if (failure === "abort") controller.abort(); }, failure === "abort" ? 5 : 1000);
      try {
        try {
          for await (const event of streamModel({ ...request, stream }, config("openai"), {
            signal: controller.signal,
            fetch: async () => new Response(new ReadableStream({ cancel() { cancelled = true; } }), { headers: { "content-type": "application/json" } }),
          })) events.push(event);
          assert.equal(failure, "timeout");
          assert.equal(events.at(-1)?.type, "error");
        } catch (error) {
          assert.match(String(error), failure === "abort" ? /abort/i : /timeout/i);
        }
        assert.equal(events.some(e => e.type === "message_start" || e.type === "message_end"), false);
        assert.equal(cancelled, true);
      } finally { clearTimeout(timer); }
    });
  }
}

for (const stream of [false, true]) {
  for (const valid of [false, true]) {
    test(`stream=${stream}: audit finalization records completion success only for valid=${valid}`, async () => {
      const staged: InvocationLogRecord[] = [];
      const appended: InvocationLogRecord[] = [];
      const raw = valid ? fixtures.openai : { error: { message: "invalid API key" } };
      const operation = collect(streamModel({ ...request, stream }, config("openai"), {
        invocation: {
          context: { workspaceId: "w", sessionId: "s", turnId: "t", runId: "r", logicalCallId: "c", caller: "agent" },
          sink: { stage: record => { staged.push(record); }, append: async record => { appended.push(record); } },
        },
        fetch: async () => Response.json(raw),
      }));
      if (valid) await operation;
      else await assert.rejects(operation);
      assert.equal(staged.length, 1);
      assert.equal(appended.length, 1);
      assert.equal(appended[0]?.stream, stream);
      assert.equal(appended[0]?.responseComplete, valid);
      assert.equal(appended[0]?.outcome === "success", valid);
      assert.deepEqual(JSON.parse(appended[0]!.responseBody!), raw);
    });
  }
}
