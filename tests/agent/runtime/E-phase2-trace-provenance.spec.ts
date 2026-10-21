import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { complete } from "../../../src/model/streaming/streamModel.js";
import { JsonlInvocationLogSink, type InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

async function fixture(t: test.TestContext, options: { dropStage?: string; badBytes?: boolean; badIdentity?: boolean } = {}) {
  const root = await mkdtemp(join(tmpdir(), "E-provenance-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "workspace", sessionId: "session", turnId: "turn" };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation(scope, { emit(record) {
    records.push(record);
    if (record.data.transformation !== options.dropStage || record.name !== "request.transformed") sink.emit(record);
  } });
  const modelConfig = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://fixture.test/v1", apiKey: "fixture",
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { m: {} } } } });
  const journal = new JsonlInvocationLogSink({ root });
  const terminalWrites: Promise<void>[] = [];
  const sends: string[] = [];
  const config = { provider: "p", model: "m", cwd: root, permissionMode: "default" as const,
    agentLoop: { preset: "minimal" as const, plugins: [] },
    permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    context: { prepareForModel: async input => ({ messages: [...input.messages].reverse(), tools: input.tools,
      systemPromptParts: [], diagnostics: [], boundaries: [] }) },
    ports: { model: {
      prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream({ prepared, context }) {
        await complete(prepared.request, modelConfig, {
          invocation: { context: { ...scope, runId: "run", caller: "agent", logicalCallId: context.invocationId!,
            runtimeCorrelation: context.runtimeCorrelation }, sink: {
            stage: record => journal.stage(record),
            append: async record => {
              const stored: InvocationLogRecord = { ...record,
                ...(options.badBytes ? { requestBytes: 0 } : {}),
                ...(options.badIdentity ? { requestId: "wrong-id" } : {}) };
              // Negative fixtures bypass pending identity validation to exercise the query boundary.
              const write = options.badBytes || options.badIdentity
                ? import("node:fs/promises").then(fs => fs.appendFile(join(root, "workspaces/workspace/sessions/session/llm/invocations.jsonl"), `${JSON.stringify(stored)}\n`))
                : journal.append(stored);
              terminalWrites.push(write); await write;
            },
          } },
          fetch: async (_url, init) => {
            sends.push(String(init?.body));
            return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "done" }, finish_reason: "stop" }] }),
              { headers: { "content-type": "application/json" } });
          },
        });
        yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" };
      },
    }, toolExecution: { list: () => [], executeAll: async () => assert.fail("unexpected tool") } },
  }));
  for await (const _event of loop.run({ turn: { sessionId: scope.sessionId, turnId: scope.turnId, messages: [
    { role: "user", content: [{ type: "text", text: "first" }] },
    { role: "user", content: [{ type: "text", text: "second" }] },
  ] }, execution: { identity: { runId: "run", operationId: "operation" } }, host: { observation } })) {}
  await Promise.all(terminalWrites);
  await observation.flush();
  await sink.flush();
  return { result: await queryRuntimeTrace({ root }, scope), records, sends };
}

test("real B preparation and C HTTP audit retain explicit provenance gaps in TraceStore", async t => {
  const { result, records, sends } = await fixture(t);
  assert.equal(sends.length, 1);
  assert.equal(result.providerLogs?.length, 1);
  assert.ok(result.providerLogs?.every(log => "requestBody" in log && log.requestBody === sends[0]));
  assert.ok(records.some(record => record.name === "provider.attempt.started"));
  assert.equal(result.completeness, "incomplete");
  assert.equal(result.reconstructable, false);
  assert.ok(result.reasons.includes("canonical_source_mapping_unavailable"));
  assert.ok(result.reasons.includes("context_preparation_output_mapping_unavailable"));
  assert.ok(result.reasons.includes("provider_encoding_mapping_unavailable"));
  assert.ok(!result.reasons.some(reason => reason.startsWith("request_transform_missing:") || reason.includes("context_mismatch")
    || reason.includes("order_") || reason === "provider_log_reference_missing"), JSON.stringify(result.reasons));
});

test("missing B transformation remains a named gap despite canonical baseline refs", async t => {
  const { result } = await fixture(t, { dropStage: "context-preparation" });
  assert.equal(result.reconstructable, false);
  assert.ok(result.reasons.includes("request_transform_missing:context-preparation"));
});

test("missing C encoding is explicit even when the actual attempt audit is present", async t => {
  const { result } = await fixture(t, { dropStage: "provider-encoding" });
  assert.equal(result.providerLogs?.length, 1);
  assert.equal(result.reconstructable, false);
  assert.ok(result.reasons.includes("provider_encoding_snapshot_missing"));
  assert.ok(!result.reasons.includes("provider_log_reference_missing"));
});

test("actual attempt identity and exact body length must both match audit", async t => {
  for (const options of [{ badBytes: true }, { badIdentity: true }]) {
    const { result } = await fixture(t, options);
    assert.equal(result.reconstructable, false);
    assert.ok(result.reasons.includes("provider_log_reference_missing"));
    assert.ok(result.reasons.includes(options.badBytes ? "provider_body_invalid" : "provider_attempt_unobserved"));
  }
});
