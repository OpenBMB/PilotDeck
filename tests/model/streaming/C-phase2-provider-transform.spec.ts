import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalMessage, CanonicalModelRequest, ModelProtocol } from "../../../src/model/protocol/canonical.js";
import { materializeMediaReferences } from "../../../src/model/request/materializeMediaReferences.js";
import { complete, streamModel } from "../../../src/model/streaming/streamModel.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const fixtures = {
  openai: { choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] },
  anthropic: { type: "message", role: "assistant", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" },
  "openai-responses": { object: "response", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }] },
  google: { candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }] },
};
const inlineImage = "aW1hZ2UtYnl0ZXM=";
const inlinePdf = "cGRmLWJ5dGVz";
const inlineAudio = "YXVkaW8tYnl0ZXM=";
function request(): CanonicalModelRequest {
  return { provider: "p", model: "m", systemPrompt: "system", metadata: { user_id: "user", count: 7 },
    outputSchema: { name: "answer", schema: { type: "object", properties: { value: { type: "string" } } } },
    messages: [{ role: "user", content: [
      { type: "text", text: "before" },
      { type: "image", source: "base64", mimeType: "image/png", data: inlineImage },
      { type: "image", source: "url", mimeType: "image/png", data: "https://media.invalid/image.png" },
      { type: "pdf", source: "base64", mimeType: "application/pdf", data: inlinePdf, bytes: 9 },
      { type: "audio", source: "base64", mimeType: "audio/wav", data: inlineAudio },
      { type: "media_reference", mediaType: "image", path: "/not-loaded", mimeType: "image/png",
        originalBytes: 10, hasMore: true, preview: "missing media preview" },
      { type: "text", text: "after" },
    ] }] };
}
function setup(protocol: ModelProtocol, failingSink = false) {
  const config = parseModelConfig({ providers: { p: { protocol, url: "https://example.test/v1", apiKey: "fixture",
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { m: {
      multimodal: { input: ["text", "image", "pdf", "audio"] },
    } } } } });
  const records: RuntimeRecord[] = [], staged: InvocationLogRecord[] = [], terminal: InvocationLogRecord[] = [];
  const observation = new RuntimeObservation({ projectId: "project", sessionId: "session", contextId: "context",
    contextRevision: 3, logicalCallId: "call" }, { emit(record) {
    if (failingSink) throw new Error("observation unavailable"); records.push(record);
  } });
  const invocation = { context: { workspaceId: "workspace", sessionId: "session", turnId: "turn", runId: "run",
    logicalCallId: "call", caller: "agent" as const, runtimeCorrelation: observation.correlation },
  sink: { stage(record: InvocationLogRecord) { staged.push(structuredClone(record)); },
    async append(record: InvocationLogRecord) { terminal.push(structuredClone(record)); } } };
  return { config, records, staged, terminal, observation, invocation };
}
function assertMapping(f: ReturnType<typeof setup>, protocol: ModelProtocol, input: CanonicalModelRequest) {
  const transformation = f.records.find(record => record.data.transformation === "provider-encoding")!;
  const started = f.records.find(record => record.name === "provider.attempt.started")!;
  assert.equal(transformation.name, "request.transformed"); assert.equal(transformation.data.mapping, "unavailable");
  assert.ok((transformation.data.reasons as string[]).includes("canonical_to_provider_output_mapping_unavailable"));
  assert.equal(transformation.data.outputBoundary, protocol === "google" ? "google-sdk-parameters" : "http-request-body");
  assert.deepEqual(transformation.data.request, { input, output: JSON.parse(f.staged[0]!.requestBody) });
  for (const record of [transformation, started]) {
    assert.equal(record.correlation.contextId, "context"); assert.equal(record.correlation.contextRevision, 3);
    assert.equal(record.correlation.logicalCallId, "call"); assert.equal(record.correlation.attempt, 1);
    assert.equal(record.correlation.requestId, f.staged[0]!.requestId);
    assert.equal(record.data.requestLogId, f.staged[0]!.requestLogId);
  }
  const media = f.records.find(record => record.data.transformation === "provider-media")!;
  assert.deepEqual(media.data.reasons, ["remote_media_content_unavailable", "media_reference_unmaterialized"]);
  assert.equal(media.correlation.requestId, f.staged[0]!.requestId);
  assert.equal(f.staged.length, 1); assert.equal(f.terminal.length, 1);
  assert.equal(f.staged[0]!.requestBody, f.terminal[0]!.requestBody);
}

for (const protocol of ["openai", "anthropic", "openai-responses"] as const) {
  test(`${protocol} records canonical input, exact HTTP output, original attempt IDs and explicit media gaps`, async () => {
    const f = setup(protocol), input = request();
    let sent = "", calls = 0;
    await f.observation.run(() => complete(input, f.config, { invocation: f.invocation, fetch: async (_url, init) => {
      sent = String(init?.body); calls++; return Response.json(fixtures[protocol]);
    } }));
    assertMapping(f, protocol, { ...input, stream: false });
    assert.equal(sent, f.staged[0]!.requestBody); assert.equal(calls, 1);
    const payload = JSON.parse(sent);
    if (protocol === "openai") {
      assert.equal(payload.messages[0].content, "system");
      assert.deepEqual(payload.messages[1].content.map((block: { type: string }) => block.type),
        ["text", "image_url", "image_url", "image_url", "input_audio", "text", "text"]);
      assert.equal(payload.messages[1].content[1].image_url.url, `data:image/png;base64,${inlineImage}`);
      assert.equal(payload.messages[1].content[3].image_url.url, `data:application/pdf;base64,${inlinePdf}`);
      assert.equal(payload.messages[1].content[4].input_audio.data, inlineAudio);
      assert.equal(payload.metadata.count, "7"); assert.equal(payload.response_format.type, "json_schema");
    } else if (protocol === "anthropic") {
      assert.equal(payload.system, "system");
      assert.deepEqual(payload.messages[0].content.map((block: { type: string }) => block.type),
        ["text", "image", "image", "document", "audio", "text", "text"]);
      assert.equal(payload.messages[0].content[1].source.data, inlineImage);
      assert.equal(payload.messages[0].content[3].source.data, inlinePdf);
      assert.equal(payload.messages[0].content[4].source.data, inlineAudio);
      assert.deepEqual(payload.metadata, { user_id: "user" });
      assert.equal(payload.tools[0].name, "__output__"); assert.equal(payload.tool_choice.name, "__output__");
    } else {
      assert.equal(payload.instructions, "system");
      assert.deepEqual(payload.input[0].content.map((block: { type: string }) => block.type),
        ["input_text", "input_image", "input_image", "input_file", "input_text", "input_text", "input_text"]);
      assert.equal(payload.input[0].content[1].image_url, `data:image/png;base64,${inlineImage}`);
      assert.equal(payload.input[0].content[3].file_data, `data:application/pdf;base64,${inlinePdf}`);
      assert.equal(payload.input[0].content[4].text, "[Audio content omitted]");
      assert.equal(sent.includes(inlineAudio), false);
      assert.equal(payload.metadata.count, "7"); assert.equal(payload.text.format.type, "json_schema");
    }
    assert.equal(input.messages[0]!.content.at(-1)?.type, "text");
  });
}

for (const mode of ["complete", "stream"] as const) {
  test(`Google ${mode} freezes SDK parameters and HttpOptions extraBody separately, while retaining the wire gap`, async () => {
    const f = setup("google"), input = request(), controller = new AbortController();
    const extraBody = { generationConfig: { temperature: 0.9, topP: 0.7 }, custom: "original" };
    f.config.providers.p!.extraBody = extraBody;
    const stage = f.invocation.sink.stage;
    f.invocation.sink.stage = record => {
      stage(record);
      input.messages[0]!.content = [{ type: "text", text: "mutated after stage" }];
      extraBody.custom = "mutated after stage";
      f.config.providers.p!.extraBody = { custom: "replacement" };
    };
    const original = structuredClone(input);
    let sdkBody: unknown, sdkExtraBody: unknown, signal: AbortSignal | undefined, calls = 0;
    const options = { signal: controller.signal, invocation: f.invocation, googleClientFactory: (provider: typeof f.config.providers.p) => {
      sdkExtraBody = provider!.extraBody;
      const capture = (body: import("../../../src/model/providers/google/request.js").GoogleRequestBody) => {
        signal = body.config?.abortSignal;
        const { abortSignal: _excluded, ...config } = body.config!;
        sdkBody = { ...body, config }; calls++;
      };
      return { models: {
        async generateContent(body: import("../../../src/model/providers/google/request.js").GoogleRequestBody) { capture(body); return fixtures.google as never; },
        async generateContentStream(body: import("../../../src/model/providers/google/request.js").GoogleRequestBody) {
          capture(body); return (async function* () { yield fixtures.google as never; })();
        },
      } };
    } };
    await f.observation.run(async () => {
      if (mode === "complete") await complete(input, f.config, options);
      else for await (const _event of streamModel(input, f.config, options)) {}
    });
    assertMapping(f, "google", { ...original, stream: mode === "stream" });
    assert.equal(calls, 1); assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(sdkBody, JSON.parse(f.staged[0]!.requestBody));
    assert.deepEqual(sdkExtraBody, { generationConfig: { topP: 0.7 }, custom: "original" });
    const transformed = f.records.find(record => record.data.transformation === "provider-encoding")!;
    assert.deepEqual(transformed.data.sdkExtraBody, sdkExtraBody);
    assert.ok((transformed.data.reasons as string[]).includes("google_sdk_wire_unavailable"));
    assert.equal(f.staged[0]!.requestBody.includes("abortSignal"), false);
    const payload = sdkBody as { contents: Array<{ parts: Array<Record<string, unknown>> }>; config: Record<string, unknown> };
    assert.deepEqual(payload.contents[0]!.parts.map(part => Object.keys(part)[0]),
      ["text", "inlineData", "fileData", "inlineData", "inlineData", "text", "text"]);
    assert.deepEqual(payload.contents[0]!.parts[1], { inlineData: { data: inlineImage, mimeType: "image/png" } });
  });
}

test("media materialization captures file contents in order without mutating the reference input; missing files become diagnostic previews", async () => {
  const directory = mkdtempSync(join(tmpdir(), "C-media-transform-"));
  try {
    const messages: CanonicalMessage[] = [{ role: "user", content: [] }];
    for (const [mediaType, mimeType, data] of [["image", "image/png", inlineImage], ["pdf", "application/pdf", inlinePdf],
      ["audio", "audio/wav", inlineAudio]] as const) {
      const path = join(directory, mediaType); writeFileSync(path, data);
      messages[0]!.content.push({ type: "media_reference", mediaType, mimeType, path, originalBytes: 9,
        hasMore: true, preview: `${mediaType} preview` });
    }
    messages[0]!.content.push({ type: "media_reference", mediaType: "image", mimeType: "image/png",
      path: join(directory, "missing"), originalBytes: 9, hasMore: true, preview: "fallback preview" });
    const original = structuredClone(messages);
    const materialized = await materializeMediaReferences(messages);
    assert.deepEqual(messages, original);
    assert.deepEqual(materialized.messages[0]!.content.map(block => block.type), ["image", "pdf", "audio", "text"]);
    assert.deepEqual(materialized.messages[0]!.content.slice(0, 3).map(block => "data" in block ? block.data : undefined),
      [inlineImage, inlinePdf, inlineAudio]);
    assert.deepEqual(materialized.messages[0]!.content[3], { type: "text", text: "fallback preview" });
    assert.equal(materialized.diagnostics[0]?.code, "media_reference_materialization_failed");
    writeFileSync(join(directory, "image"), "later-file-change");
    assert.equal((materialized.messages[0]!.content[0] as { data: string }).data, inlineImage);
    const f = setup("openai");
    let wire = "";
    await f.observation.run(() => complete({ provider: "p", model: "m", messages: materialized.messages }, f.config,
      { invocation: f.invocation, fetch: async (_url, init) => { wire = String(init?.body); return Response.json(fixtures.openai); } }));
    assert.equal(wire, f.staged[0]!.requestBody);
    assert.ok(wire.includes(inlineImage)); assert.ok(!wire.includes("later-file-change"));
    assert.equal(f.records.some(record => record.data.transformation === "provider-media"), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("a proven-unsent retry retains separate canonical and body snapshots on each original attempt", async () => {
  const f = setup("openai"), input = request();
  f.config.providers.p!.retry = { requestMaxRetries: 1, baseDelayMs: 0, jitter: 0 };
  const stage = f.invocation.sink.stage;
  f.invocation.sink.stage = record => {
    stage(record);
    if (record.attempt === 1) input.messages[0]!.content = [{ type: "text", text: "retry input" }];
  };
  const sent: string[] = [];
  await f.observation.run(() => complete(input, f.config, { invocation: f.invocation, fetch: async (_url, init) => {
    sent.push(String(init?.body));
    if (sent.length === 1) throw Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" });
    return Response.json(fixtures.openai);
  } }));
  assert.equal(sent.length, 2); assert.notEqual(sent[0], sent[1]);
  assert.deepEqual(f.staged.map(row => row.requestBody), sent);
  assert.deepEqual(f.staged.map(row => row.attempt), [1, 2]);
  assert.notEqual(f.staged[0]!.requestId, f.staged[1]!.requestId);
  assert.notEqual(f.staged[0]!.requestLogId, f.staged[1]!.requestLogId);
  const transforms = f.records.filter(record => record.data.transformation === "provider-encoding");
  for (const [index, transform] of transforms.entries()) {
    assert.equal(transform.correlation.logicalCallId, "call");
    assert.equal(transform.correlation.attempt, index + 1);
    assert.equal(transform.correlation.requestId, f.staged[index]!.requestId);
    assert.deepEqual((transform.data.request as { output: unknown }).output, JSON.parse(sent[index]!));
  }
  assert.equal(transforms.length, 2);
});

test("observation delivery failures do not prevent the original HTTP call or its audit", async () => {
  const f = setup("openai", true);
  await f.observation.run(() => complete(request(), f.config, { invocation: f.invocation,
    fetch: async () => Response.json(fixtures.openai) }));
  assert.equal(f.staged.length, 1); assert.equal(f.terminal[0]?.outcome, "success");
  assert.ok(f.observation.droppedRecords > 0);
});
