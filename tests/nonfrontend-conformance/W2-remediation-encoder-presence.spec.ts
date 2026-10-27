import assert from "node:assert/strict";
import test from "node:test";
import { complete } from "../../src/model/streaming/streamModel.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../src/agent/runtime/observation/TraceStore.js";
import { JsonlInvocationLogSink, invocationLogPath } from "../../src/storage/invocationStorage.js";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

for (const protocol of ["openai", "anthropic", "openai-responses"] as const) {
  test(`${protocol} encoder paths use persisted JSON presence while preserving null false and empty values`, async () => {
    const config = parseModelConfig({ providers: { p: { protocol, apiKey: "fixture", url: "https://fixture.invalid/v1",
      models: { m: {} }, retry: { requestMaxRetries: 0 } } } });
    const records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({ sessionId: "s", logicalCallId: "call" }, { emit: record => { records.push(record); } });
    const canonical = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "task" }] }],
      systemPrompt: undefined, stream: false, tools: [], toolChoice: undefined, cachePlan: undefined, cacheBreakpoints: undefined,
      metadata: { absent: undefined, retained: null }, maxOutputTokens: undefined };
    const responses = { openai: { choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] },
      anthropic: { type: "message", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" },
      "openai-responses": { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }] } };
    let wire = "";
    await observation.run(() => complete(canonical, config, {
      invocation: { context: { workspaceId: "w", sessionId: "s", turnId: "t", runId: "r", logicalCallId: "call", caller: "agent" },
        sink: { stage() {}, async append() {} } },
      fetch: async (_url, init) => { wire = String(init?.body); return Response.json(responses[protocol]); },
    }));
    const data = JSON.parse(JSON.stringify(records.find(record => record.data.transformation === "provider-encoding")!.data));
    assert.deepEqual(data.request.input, JSON.parse(JSON.stringify(canonical)));
    assert.deepEqual(data.request.output, JSON.parse(wire));
    assert.deepEqual(data.nativeEncoding.inputPaths, Object.keys(data.request.input).map(key => `/${key}`));
    assert.ok(!data.nativeEncoding.omittedInputPaths.includes("/toolChoice"));
    assert.ok(data.nativeEncoding.inputPaths.includes("/stream"));
    assert.equal(data.request.input.stream, false);
    assert.deepEqual(data.request.input.tools, []);
    assert.deepEqual(data.request.input.metadata, { retained: null });
    for (const edge of data.nativeEncoding.edges) for (const source of edge.sources) {
      if (source.kind === "input") assert.ok(Object.hasOwn(data.request.input, source.path.slice(1)), source.path);
    }
  });
}

test("actual Loop encoder JSON paths resolve through persisted query without guessing absent canonical sources", async t => {
  const directory = await mkdtemp(join(tmpdir(), "W2-encoder-loop-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const sink = new JsonlRuntimeTraceSink({ root: directory }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  const context = new DefaultContextRuntime();
  t.after(() => context.dispose());
  const journal = new JsonlInvocationLogSink({ root: directory }), writes: Promise<void>[] = [];
  const modelConfig = parseModelConfig({ providers: { p: { protocol: "openai", apiKey: "fixture", url: "https://fixture.invalid/v1",
    models: { m: {} }, retry: { requestMaxRetries: 0 } } } });
  const config = { provider: "p", model: "m", cwd: directory, permissionMode: "default" as const, requestMaxOutputTokens: 20,
    agentLoop: { preset: "minimal" as const, plugins: [] }, permissionContext: createDefaultPermissionContext({ cwd: directory, canPrompt: false }) };
  let wire = "";
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { context, ports: { model: {
    prepare: async ({ request }) => ({ request: { ...request, stream: false, maxOutputTokens: 40 }, provider: "p", model: "m" }),
    async *stream({ prepared, context: call }) {
      await complete(prepared.request, modelConfig, {
        invocation: { context: { ...scope, runId: "r", caller: "agent", logicalCallId: call.invocationId!, runtimeCorrelation: call.runtimeCorrelation },
          sink: { stage: record => journal.stage(record), append: record => { const write = journal.append(record); writes.push(write); return write; } } },
        fetch: async (_url, init) => { wire = String(init?.body); return Response.json({ choices: [{ message: { role: "assistant", content: "done" }, finish_reason: "stop" }] }); },
      });
      yield { type: "text_delta", text: "done" };
      yield { type: "message_end", finishReason: "stop" };
    },
  }, toolExecution: { list: () => [], executeAll: async () => assert.fail("no tool") } } }));
  for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "task" }] }] },
    execution: { identity: { runId: "r" } }, host: { observation } })) {}
  observation.record("lifecycle", "producer.ended");
  await Promise.all(writes); await observation.flush(); await sink.flush();
  const result = await queryRuntimeTrace({ root: directory }, scope);
  const providerLogs = (await readFile(invocationLogPath({ root: directory }, scope.workspaceId, scope.sessionId), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.equal(providerLogs[0].requestBody, wire);
  const record = result.records.find(record => record.data.transformation === "provider-encoding")!;
  const data = record.data as any;
  assert.deepEqual(data.nativeEncoding.inputPaths, Object.keys(data.request.input).map(key => `/${key}`));
  assert.ok(!result.reasons.includes("provider_encoding_native_references_unavailable"), JSON.stringify(result.reasons));
  assert.ok(!result.reasons.includes("provider_encoding_attribution_unverified"), JSON.stringify(result.reasons));
  assert.equal(result.reconstructable, false, "unrelated upstream attribution must remain conservative");
});
