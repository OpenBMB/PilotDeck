import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoop } from "../../../../src/agent/loop/AgentLoop.ts";
import { createSidecarAgentTurnCapabilities } from "../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts";
import { RuntimeObservation } from "../../../../src/agent/runtime/observation/RuntimeObservation.ts";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../../src/agent/runtime/observation/TraceStore.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";
import { invocationLogPath, JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "m11-direct-trace-"));
const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
const observation = new RuntimeObservation(scope, new JsonlRuntimeTraceSink({ root }, scope, "snapshot"));
const releaseProducer = observation.retainProducer();
const invocationLogSink = new JsonlInvocationLogSink({ root });
const config = {
  provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
  permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
};

const model = {
  prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
  async *stream({ prepared, context }) {
    const requestLogId = "log";
    const requestId = "request";
    const now = new Date().toISOString();
    // The provider sees/logs a body changed after the canonical trace record.
    const providerRequest = {
      ...structuredClone(prepared.request),
      messages: [{ role: "user", content: [{ type: "text", text: "provider-only" }] }],
    };
    const record = {
      ...scope, runId: context.runId, caller: "agent", logicalCallId: context.invocationId,
      requestLogId, requestId, attempt: 1, provider: "p", protocol: "test", model: "m",
      stream: true, requestBody: JSON.stringify(providerRequest), requestBytes: 1,
      outcome: "success", responseComplete: true, startedAt: now, completedAt: now,
    };
    context.invocationLogSink.stage(record);
    await context.invocationLogSink.append(record);
    RuntimeObservation.current().record("request", "provider.attempt.started", { requestLogId, logicalCallId: context.invocationId }, {
      ...RuntimeObservation.current().correlation, requestId, requestDomain: "provider", attempt: 1,
      logicalCallId: context.invocationId,
    });
    yield { type: "text_delta", text: "ok" };
    yield { type: "message_end", finishReason: "stop" };
  },
};

const capabilities = createSidecarAgentTurnCapabilities(config, {
  ports: { model, toolExecution: { list: () => [], executeAll: async () => [] } },
  context: { prepareForModel: async input => ({
    messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [],
  }) },
});
const loop = new AgentLoop(config, capabilities);

try {
  const iterator = loop.run({
    turn: { ...scope, messages: [{ role: "user", content: [{ type: "text", text: "canonical" }] }] },
    execution: { workspaceId: scope.workspaceId },
    host: { observation, invocationLogSink },
  });
  while (!(await iterator.next()).done) {}
  releaseProducer();
  await observation.flush();

  const tracePath = join(root, "workspaces", encodeURIComponent(scope.workspaceId), "sessions", encodeURIComponent(scope.sessionId), "runtime", `${encodeURIComponent(scope.turnId)}.jsonl`);
  const traceRows = (await readFile(tracePath, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const records = traceRows.filter(row => row.type === "record").map(row => row.record);
  const transformed = records.filter(record => record.name === "request.transformed");
  const canonical = records.find(record => record.name === "request.canonical");
  const providerStarted = records.find(record => record.name === "provider.attempt.started");
  const invocationRecords = (await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8"))
    .trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const providerReceipt = invocationRecords[0];
  const providerBody = JSON.parse(providerReceipt.requestBody);
  const canonicalBody = canonical?.data.request;
  const query = await queryRuntimeTrace({ root }, scope);
  const result = {
    probe: "m11-direct-trace",
    transformed: transformed.map(record => ({
      transformation: record.data.transformation,
      mapping: record.data.mapping,
      hasRequest: !!record.data.request,
      hasSources: Object.prototype.hasOwnProperty.call(record.data, "sources"),
    })),
    canonical: {
      hasBody: !!canonicalBody,
      sources: canonical?.data.sources,
      messageText: canonicalBody?.messages?.[0]?.content?.[0]?.text,
    },
    provider: {
      requestLogId: providerStarted?.data.requestLogId,
      requestId: providerStarted?.correlation.requestId,
      attempt: providerStarted?.correlation.attempt,
      logicalCallId: providerStarted?.data.logicalCallId,
      receiptIdentity: { requestLogId: providerReceipt.requestLogId, requestId: providerReceipt.requestId,
        attempt: providerReceipt.attempt, logicalCallId: providerReceipt.logicalCallId },
      messageText: providerBody.messages?.[0]?.content?.[0]?.text,
    },
    trace: { completeness: query.completeness, reconstructable: query.reconstructable, reasons: query.reasons },
  };
  console.log(JSON.stringify(result, null, 2));

  assert.deepEqual(transformed.map(record => record.data.transformation), [
    "normalize-assistant", "context-preparation", "request-policy-and-media",
  ]);
  assert.ok(transformed.filter(record => ["context-preparation", "request-policy-and-media"].includes(record.data.transformation))
    .every(record => record.data.mapping === "unavailable"));
  assert.ok(transformed.every(record => !!record.data.request));
  assert.ok(transformed.filter(record => ["context-preparation", "request-policy-and-media"].includes(record.data.transformation))
    .every(record => !Object.prototype.hasOwnProperty.call(record.data, "sources")));
  assert.equal(canonical?.data.sources?.length, 1);
  assert.equal(canonical?.data.sources?.[0]?.messageId !== undefined, true);
  assert.equal(canonicalBody?.messages?.[0]?.content?.[0]?.text, "canonical");
  assert.equal(providerBody.messages?.[0]?.content?.[0]?.text, "provider-only");
  assert.equal(providerStarted?.data.requestLogId, providerReceipt.requestLogId);
  assert.equal(providerStarted?.correlation.requestId, providerReceipt.requestId);
  assert.equal(providerStarted?.correlation.attempt, providerReceipt.attempt);
  assert.equal(providerStarted?.data.logicalCallId, providerReceipt.logicalCallId);
  assert.equal(query.completeness, "complete");
  assert.equal(query.reconstructable, true);
  assert.deepEqual(query.reasons, []);
} finally {
  await rm(root, { recursive: true, force: true });
}
