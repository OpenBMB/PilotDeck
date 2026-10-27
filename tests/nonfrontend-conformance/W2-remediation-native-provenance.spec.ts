import assert from "node:assert/strict";
import test from "node:test";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { readNativeContextPreparation } from "../../src/context/ContextRuntime.js";
import { PromptContributionRegistry } from "../../src/context/prompt/PromptContributionRegistry.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { complete } from "../../src/model/streaming/streamModel.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { InvocationLogRecord } from "../../src/storage/invocationStorage.js";
import { createDurableContextRuntime } from "../../src/agent/modules/context/durableContextRuntime.js";

test("native Context captures complete serializable boundaries and original producer snapshots without changing the result DTO", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "s", turnId: "t" }, { emit: record => { records.push(record); } });
  const runtime = new DefaultContextRuntime({ now: () => new Date("2026-10-23T00:00:00Z"),
    instructionDiscovery: { async discover() { return [{ scope: "project", path: "/fixture/PILOTDECK.md", content: "instruction" }]; } } as never });
  const input = { sessionId: "s", turnId: "t", cwd: "/fixture", provider: "p", model: "m", permissionMode: "default",
    additionalWorkingDirectories: [], messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "task" }] }],
    tools: [{ name: "fixture_tool", description: "tool", inputSchema: { type: "object" } }],
    customSystemPrompt: "system", appendSystemPrompt: "append", abortSignal: new AbortController().signal };
  try {
    const output = await observation.run(() => runtime.prepareForModel(input));
    const evidence = readNativeContextPreparation(output)! as any;
    const { abortSignal: _excluded, ...expectedInput } = input;
    assert.deepEqual(evidence.request.input, expectedInput);
    assert.deepEqual(evidence.request.output, output);
    assert.equal(evidence.mapping, "complete");
    assert.deepEqual(evidence.localExecutionControlsExcluded, ["abortSignal"]);
    assert.equal(evidence.inputBoundary, "context-prepare-input"); assert.equal(evidence.outputBoundary, "model-context");
    assert.deepEqual(evidence.snapshots.instructions, [{ scope: "project", path: "/fixture/PILOTDECK.md", content: "instruction" }]);
    assert.deepEqual(evidence.snapshots.cache.input.tools, input.tools);
    assert.ok(evidence.request.output.systemPromptParts.includes("append"));
    assert.equal("provenance" in output, false);
    assert.equal(records.filter(record => record.name === "context.prepared").length, 1);
    evidence.request.output.tools[0].name = "changed";
    assert.equal((readNativeContextPreparation(output) as any).request.output.tools[0].name, "fixture_tool");
    assert.equal(readNativeContextPreparation(structuredClone(output)), undefined);
  } finally { runtime.dispose(); }
});

test("opaque contribution provenance stays unavailable while exact named producer output and preview boundaries remain available", async () => {
  const contributions = new PromptContributionRegistry();
  contributions.registerSection({ name: "fixture", order: 1, text: "original contribution" });
  const runtime = new DefaultContextRuntime({ promptContributions: contributions });
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "s" }, { emit: record => { records.push(record); } });
  try {
    const output = await observation.run(() => runtime.prepareForModel({ sessionId: "s", turnId: "t", cwd: "/fixture",
      provider: "p", model: "m", permissionMode: "default", additionalWorkingDirectories: [], messages: [], tools: [], previewOnly: true }));
    const evidence = readNativeContextPreparation(output) as any;
    assert.equal(evidence.mapping, "unavailable");
    assert.ok(evidence.reasons.includes("contribution_upstream_attribution_unavailable"));
    assert.equal(evidence.snapshots.contributions.sections[0].name, "fixture");
    assert.equal(evidence.snapshots.contributions.sections[0].text, "original contribution");
    assert.equal(records.length, 0);
  } finally { runtime.dispose(); }
});

test("durable Context preserves native companion evidence across admission step projection", async () => {
  const delegate = new DefaultContextRuntime();
  let materialization: unknown;
  const runtime = createDurableContextRuntime(delegate, { peekAdmissionStep: () => 7,
    recordContextMaterialization: async (_session: string, _turn: string, value: unknown) => { materialization = value; } } as never);
  try {
    const input = { sessionId: "s", turnId: "t", cwd: "/fixture", provider: "p", model: "m", permissionMode: "default",
      additionalWorkingDirectories: [], messages: [], tools: [] };
    const output = await runtime.prepareForModel(input);
    const evidence = readNativeContextPreparation(output) as any;
    assert.deepEqual(evidence.request.input, input); assert.deepEqual(evidence.request.output, output);
    assert.equal(evidence.snapshots.delegate.request.input.stepId, 7);
    assert.equal(evidence.snapshots.admissionStep, 7);
    assert.deepEqual(output.materialization, materialization);
    assert.equal(evidence.mapping, "complete");
  } finally { delegate.dispose(); }
});

test("optional native evidence failure preserves the original Context business result", async () => {
  const runtime = new DefaultContextRuntime();
  try {
    const output = await runtime.prepareForModel({ sessionId: "s", turnId: "t", cwd: "/fixture", provider: "p", model: "m",
      permissionMode: "default", additionalWorkingDirectories: [], messages: [], tools: [],
      customSystemPrompt: "still prepared", unsupportedLocalExtension: () => {} } as never);
    assert.match(output.systemPrompt!, /still prepared/);
    const evidence = readNativeContextPreparation(output) as any;
    assert.equal(evidence.mapping, "unavailable");
    assert.ok(evidence.reasons.includes("native_snapshot_unserializable"));
  } finally { runtime.dispose(); }
});

for (const protocol of ["openai", "anthropic", "openai-responses"] as const) {
  test(`${protocol} encoder attributes actual attempt body to canonical/config and final extraBody override`, async () => {
    const config = parseModelConfig({ providers: { p: { protocol, url: "https://fixture.invalid/v1", apiKey: "fixture",
      extraBody: { model: "overridden-model", custom: { nested: true }, temperature: 0.4 },
      models: { m: {} }, retry: { requestMaxRetries: 0 } } } });
    config.providers.p!.extraBody!.temperature = 0.4;
    const records: RuntimeRecord[] = [], staged: InvocationLogRecord[] = [];
    const observation = new RuntimeObservation({ sessionId: "s", logicalCallId: "call" }, { emit: record => { records.push(record); } });
    let wire = "";
    const responses = { openai: { choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] },
      anthropic: { type: "message", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" },
      "openai-responses": { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }] } };
    await observation.run(() => complete({ provider: "p", model: "m", systemPrompt: "system",
      messages: [{ role: "user", content: [{ type: "text", text: "task" }] }], tools: [] }, config, {
      invocation: { context: { workspaceId: "w", sessionId: "s", turnId: "t", runId: "r", logicalCallId: "call", caller: "agent" },
        sink: { stage: record => { staged.push(structuredClone(record)); }, async append() {} } },
      fetch: async (_url, init) => { wire = String(init?.body); return Response.json(responses[protocol]); },
    }));
    const record = records.find(record => record.data.transformation === "provider-encoding")!;
    const evidence = record.data as any;
    assert.equal(evidence.mapping, "unavailable");
    assert.deepEqual(evidence.reasons, ["provider_encoding_native_evidence_requires_query_validation"]);
    assert.equal(evidence.nativeEncoding.status, "complete");
    assert.deepEqual(evidence.request.output, JSON.parse(wire)); assert.equal(wire, staged[0]!.requestBody);
    assert.equal(record.correlation.requestId, staged[0]!.requestId); assert.equal(record.correlation.attempt, 1);
    assert.deepEqual(evidence.nativeEncoding.edges.find((edge: any) => edge.outputPath === "/model").sources,
      [{ kind: "config", path: "/extraBody/model" }]);
    assert.deepEqual(evidence.nativeEncoding.edges.find((edge: any) => edge.outputPath === "/custom").sources,
      [{ kind: "config", path: "/extraBody/custom" }]);
    assert.deepEqual(evidence.nativeEncoding.removedConfigPaths, ["/extraBody/temperature"]);
    assert.equal(evidence.request.output.model, "overridden-model"); assert.equal("temperature" in evidence.request.output, false);
    assert.deepEqual(evidence.nativeEncoding.edges.map((edge: any) => edge.outputPath).sort(),
      Object.keys(JSON.parse(wire)).map(key => `/${key}`).sort());
    assert.equal(JSON.stringify(evidence.nativeEncoding).includes("apiKey"), false);
  });
}
