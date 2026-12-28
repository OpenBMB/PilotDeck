import assert from "node:assert/strict";
import test from "node:test";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalModelRequest, ModelProtocol } from "../../../src/model/protocol/canonical.js";
import type { ToolLoading } from "../../../src/model/protocol/toolLoading.js";
import { buildAnthropicRequest } from "../../../src/model/providers/anthropic/request.js";
import { buildOpenAIResponsesRequest } from "../../../src/model/providers/openai-responses/request.js";
import { parseOpenAIResponsesResponse } from "../../../src/model/providers/openai-responses/response.js";
import { createOpenAIResponsesStreamState, normalizeOpenAIResponsesStreamEvent } from "../../../src/model/providers/openai-responses/stream.js";
import { buildModelRequest } from "../../../src/model/request/buildModelRequest.js";
import { complete, streamModel } from "../../../src/model/streaming/streamModel.js";

const inputSchema = { type: "object", properties: {} };
const action = "mcp__pilotdeck-computer-use__inspect";
const args = { tools: ["inspect"] };
const request: CanonicalModelRequest = {
  provider: "fixture", model: "gpt-5.4", tools: [
    { name: "computer_use", inputSchema, description: "Load actions", isToolDirectory: true },
    { name: "other", inputSchema },
    { name: action, inputSchema, loadedBy: "load" },
  ],
  messages: [
    { role: "user", content: [{ type: "text", text: "Check the screen" }] },
    { role: "assistant", content: [
      { type: "tool_call", name: "computer_use", id: "load", input: args },
      { type: "tool_call", name: "other", id: "parallel", input: {} },
    ] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "load", content: [] }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "parallel", content: [] }] },
    { role: "assistant", content: [{ type: "tool_call", name: action, id: "use", input: {} }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "use", content: [] }] },
  ],
};

function fixture(protocol: ModelProtocol, toolLoading?: ToolLoading, url = "https://example.test/v1", id = request.model) {
  const config = parseModelConfig({ providers: { fixture: { apiKey: "fixture", protocol, url,
    models: { [id]: { capabilities: { supportsToolUse: true, toolLoading } } } } } });
  const provider = config.providers.fixture!;
  return { config, provider, model: provider.models[id]! };
}

test("compatible providers default to incremental schemas and keep metadata off the wire", () => {
  for (const protocol of ["openai", "openai-responses", "anthropic", "google"] as const) {
    const { config } = fixture(protocol);
    const body = buildModelRequest(request, config);
    const wire = JSON.stringify(body);
    assert.match(wire, /inspect/);
    assert.doesNotMatch(wire, /isToolDirectory|loadedBy|additional_tools|tool_search|defer_loading/);
    assert.match(JSON.stringify("contents" in body ? body.config?.tools : body.tools), new RegExp(action));
  }
  assert.throws(() => fixture("openai", "additional_tools"), /toolLoading/);
});

test("Responses preserves the original tools prefix and inserts definitions after the complete result batch", () => {
  const { model, provider } = fixture("openai-responses", undefined, "https://api.openai.com/v1");
  const body = buildOpenAIResponsesRequest(request, model, provider);
  const before = buildOpenAIResponsesRequest({ ...request, messages: request.messages.slice(0, 1),
    tools: request.tools!.slice(0, 2) }, model, provider);
  assert.deepEqual(body.tools, before.tools);
  assert.deepEqual(body.input.map(item => "type" in item ? item.type : item.role),
    ["user", "function_call", "function_call", "function_call_output", "function_call_output",
      "additional_tools", "function_call", "function_call_output"]);
  assert.equal((body.input[5] as { tools: { name: string }[] }).tools[0]?.name, action);
  const truncated = buildOpenAIResponsesRequest({ ...request, messages: request.messages.slice(4) }, model, provider);
  assert.match(JSON.stringify(truncated.tools), new RegExp(action));
  assert.doesNotMatch(JSON.stringify(truncated.input), /additional_tools/);
});

test("Anthropic references and DeepSeek additions preserve result ordering and reference declared tools", () => {
  for (const [origin, name] of [["https://api.anthropic.com", "claude-sonnet-4-6"], ["https://api.deepseek.com", "deepseek-flash"]] as const) {
    const { model, provider } = fixture("anthropic", undefined, origin, name);
    const body = buildAnthropicRequest({ ...request, model: name }, model, provider);
    assert.deepEqual(body.tools?.filter(t => t.defer_loading).map(t => t.name), [action]);
    if (name === "deepseek-flash") {
      assert.deepEqual(body.messages[4], { role: "system", content: [
        { type: "tool_addition", tool: { type: "tool_reference", name: action } },
      ] });
    } else {
      assert.deepEqual(body.messages[2]?.content, [{ type: "tool_result", tool_use_id: "load",
        content: [{ type: "tool_reference", tool_name: action }] }]);
    }
  }
});

test("client search round-trips the directory call ID and structured arguments, including streamed items", () => {
  const { model, provider } = fixture("openai-responses", "tool_search");
  const body = buildOpenAIResponsesRequest(request, model, provider);
  assert.equal(body.tools?.[0]?.type, "tool_search");
  assert.equal(body.tools?.length, 2);
  const item = { type: "tool_search_call", execution: "client", call_id: "load", arguments: args };
  assert.deepEqual(body.input[1], item);
  assert.deepEqual(body.input[3], { type: "tool_search_output", execution: "client", call_id: "load",
    tools: [{ type: "function", name: action, description: undefined, parameters: inputSchema, strict: false }] });
  const parsed = parseOpenAIResponsesResponse({ status: "completed", output: [item] });
  assert.equal(parsed.finishReason, "tool_call");
  assert.deepEqual(parsed.content[0], { type: "tool_call", id: "load", name: "computer_use", input: args, raw: item });
  const state = createOpenAIResponsesStreamState();
  const events = ["added", "done"].flatMap(suffix =>
    normalizeOpenAIResponsesStreamEvent({ type: "response.output_item." + suffix, item }, state));
  const end = events.find(event => event.type === "tool_call_end");
  assert.equal(end?.toolCall.name, "computer_use");
  assert.equal(end?.toolCall.id, "load");
  assert.deepEqual(end?.toolCall.input, args);
  assert.equal(events.filter(e => e.type === "tool_call_start").length, 1);
});

test("explicit native rejection falls back once per model, without retrying unrelated validation errors", async () => {
  const { config } = fixture("openai-responses", "additional_tools");
  const payloads: string[] = [];
  const fetch = async (_: unknown, options?: RequestInit) => {
    payloads.push(String(options?.body));
    return payloads.length === 1
      ? Response.json({ error: { message: "unsupported additional_tools" } }, { status: 400 })
      : Response.json({ status: "completed", output: [], output_text: "ok" });
  };
  config.providers.fixture!.cacheAffinity = { enabled: true, methods: { [request.model]: "prompt_cache_key" } };
  const cacheAffinity = { mode: "session" as const, keyFor: async () => "fixture-route" };
  await complete(request, config, { fetch, cacheAffinity });
  await complete(request, config, { fetch, cacheAffinity });
  assert.equal(payloads.length, 3);
  for (const body of payloads) assert.equal(JSON.parse(body).prompt_cache_key, "fixture-route");
  assert.match(payloads[0]!, /additional_tools/);
  for (const body of payloads.slice(1)) {
    assert.doesNotMatch(body, /additional_tools/);
    assert.equal(JSON.parse(body).tools.at(-1).name, action);
  }
  let attempts = 0;
  await assert.rejects(complete(request, fixture("openai-responses", "additional_tools").config, {
    fetch: async () => { attempts++; return Response.json({ error: { message: "unsupported parameter: other" } }, { status: 400 }); },
  }));
  assert.equal(attempts, 1);
});

test("streaming negotiation removes rejected search items and preserves ordinary calls and results", async () => {
  const { config } = fixture("openai-responses", "tool_search");
  const payloads: string[] = [];
  const events = [];
  for await (const event of streamModel(request, config, {
    fetch: async (_url, init) => {
      payloads.push(String(init?.body));
      if (payloads.length === 1) return Response.json({ error: "tool_search is not supported" }, { status: 422 });
      const chunks = [
        { type: "response.output_text.delta", delta: "ok" },
        { type: "response.completed", response: { status: "completed" } },
      ];
      return new Response(chunks.map(chunk => "data: " + JSON.stringify(chunk) + "\n\n").join(""),
        { headers: { "content-type": "text/event-stream" } });
    },
  })) events.push(event);
  assert.equal(payloads.length, 2);
  assert.match(payloads[0]!, /tool_search_output/);
  assert.doesNotMatch(payloads[1]!, /tool_search/);
  assert.equal(JSON.parse(payloads[1]!).input[1].name, "computer_use");
  assert.equal(JSON.parse(payloads[1]!).input[3].type, "function_call_output");
  assert.ok(events.some(e => e.type === "text_delta" && e.text === "ok"));
  assert.equal(events.at(-1)?.type, "message_end");
});

test("reused call IDs keep each directory result and later device output in their own turn", () => {
  const click = "mcp__pilotdeck-computer-use__click";
  const reused: CanonicalModelRequest = {
    ...request, tools: [...request.tools!, { name: click, inputSchema, loadedBy: "load" }],
    messages: [
      ...request.messages,
      { role: "assistant", content: [{ type: "tool_call", id: "load", name: "computer_use", input: { tools: ["click"] } }] },
      { role: "user", content: [{ type: "tool_result", toolCallId: "load", content: [] }] },
      { role: "assistant", content: [{ type: "tool_call", id: "load", name: click, input: {} }] },
      { role: "user", content: [{ type: "tool_result", toolCallId: "load", content: [{ type: "text", text: "clicked" }] }] },
    ],
  };
  for (const mode of ["additional_tools", "tool_search"] as const) {
    const { model, provider } = fixture("openai-responses", mode);
    const { input } = buildOpenAIResponsesRequest(reused, model, provider);
    const additions = input.flatMap((item, index) => "tools" in item ? [[index, item.tools.map(t => t.name)]] : []);
    assert.deepEqual(additions, mode === "tool_search" ? [[3, [action]], [8, [click]]] : [[5, [action]], [10, [click]]]);
    assert.deepEqual(input.at(-1), { type: "function_call_output", call_id: "load", output: "clicked" });
  }
  for (const mode of ["tool_reference", "tool_addition"] as const) {
    const { model, provider } = fixture("anthropic", mode);
    const { messages } = buildAnthropicRequest(reused, model, provider);
    const refs = messages.flatMap((m, index) => JSON.stringify(m).includes("tool_reference") ? [index] : []);
    assert.deepEqual(refs, mode === "tool_reference" ? [2, 7] : [4, 9]);
    assert.doesNotMatch(JSON.stringify(messages[refs[0]!]!), /click/);
    assert.match(JSON.stringify(messages.at(-1)), /clicked/);
  }
});

test("an explicit extension rejection is negotiated at the working endpoint before URL fallback", async () => {
  const { config } = fixture("openai-responses", "additional_tools", "https://example.test");
  const calls: string[] = [];
  const result = await complete(request, config, { fetch: async (url, init) => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    if (path !== "/v1/responses") return new Response("Not found", { status: 404 });
    if (String(init?.body).includes("additional_tools")) {
      return Response.json({ error: { message: "Unsupported input type: additional_tools" } }, { status: 400 });
    }
    return Response.json({ status: "completed", output: [], output_text: "ok" });
  } });
  assert.equal(result.finishReason, "stop");
  assert.deepEqual(calls, ["/v1/responses", "/v1/responses"]);
});

test("a validation error echoing the request does not disable native tool loading", async () => {
  const { config } = fixture("openai-responses", "tool_search");
  let calls = 0;
  await assert.rejects(complete(request, config, { fetch: async (_url, init) => {
    calls++;
    return Response.json({ detail: [{ type: "extra_forbidden", loc: ["body", "reasoning"], input: JSON.parse(String(init?.body)) }] },
      { status: 422 });
  } }));
  assert.equal(calls, 1);
  assert.match(JSON.stringify(buildModelRequest(request, config)), /tool_search/);
});

test("Messages negotiates a rejected deferred schema and keeps the original result text", async () => {
  for (const mode of ["tool_reference", "tool_addition"] as const) {
    const { config } = fixture("anthropic", mode, "https://example.test");
    const payloads: string[] = [];
    const messages = request.messages.slice(0, 4);
    messages[2] = { role: "user", content: [{ type: "tool_result", toolCallId: "load",
      content: [{ type: "text", text: "Loaded inspect" }] }] };
    await complete({ ...request, messages }, config, { fetch: async (_url, init) => {
      payloads.push(String(init?.body));
      if (payloads.length === 1) return Response.json({ detail: [{
        type: "extra_forbidden", loc: ["body", "tools", 2, "defer_loading"], msg: "Extra inputs are not permitted",
      }] }, { status: 422 });
      return Response.json({ type: "message", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" });
    } });
    assert.equal(payloads.length, 2);
    assert.match(payloads[0]!, /defer_loading/);
    assert.doesNotMatch(payloads[1]!, /defer_loading|tool_reference|tool_addition|toolSelections/);
    assert.match(payloads[1]!, /Loaded inspect/);
    assert.equal(JSON.parse(payloads[1]!).tools.at(-1).name, action);
  }
});
