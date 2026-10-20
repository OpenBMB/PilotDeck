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

const root = await mkdtemp(join(tmpdir(), "m11-correlation-"));
const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
const observation = new RuntimeObservation(scope, new JsonlRuntimeTraceSink({ root }, scope, "correlation"));
const releaseProducer = observation.retainProducer();
const invocationLogSink = new JsonlInvocationLogSink({ root });
const transformations = [];
const text = request => request?.messages?.[0]?.content?.[0]?.text;
const replace = (request, value) => ({
  ...structuredClone(request),
  messages: [{ role: "user", content: [{ type: "text", text: value }] }],
});
const plugin = { id: "correlation-opaque", apiVersion: 2, create: () => ({ hooks: {
  requestBuilt: view => {
    const request = replace(view.request, "opaque-built");
    transformations.push({ stage: "requestBuilt", input: text(view.request), output: text(request) });
    return { effects: [{ type: "request", request }] };
  },
  requestRouted: view => {
    const request = replace(view.request, "opaque-routed");
    transformations.push({ stage: "requestRouted", input: text(view.request), output: text(request) });
    return { effects: [{ type: "request", request }] };
  },
} }) };
const config = {
  provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
  permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
  agentLoop: { plugins: [{ id: plugin.id }] },
};
const model = {
  prepare: async ({ request }) => {
    const prepared = replace(request, "opaque-prepared");
    transformations.push({ stage: "host.prepare", input: text(request), output: text(prepared) });
    return { request: prepared, provider: "p", model: "m" };
  },
  async *stream({ prepared, context }) {
    const now = new Date().toISOString();
    const record = {
      ...scope, runId: context.runId, caller: "agent", logicalCallId: context.invocationId,
      requestLogId: "log", requestId: "request", attempt: 1, provider: "p", protocol: "test", model: "m",
      stream: true, requestBody: JSON.stringify(prepared.request), requestBytes: 1,
      outcome: "success", responseComplete: true, startedAt: now, completedAt: now,
    };
    context.invocationLogSink.stage(record);
    await context.invocationLogSink.append(record);
    RuntimeObservation.current().record("request", "provider.attempt.started", { requestLogId: "log", logicalCallId: context.invocationId }, {
      ...RuntimeObservation.current().correlation, requestId: "request", requestDomain: "provider", attempt: 1,
      logicalCallId: context.invocationId,
    });
    yield { type: "text_delta", text: "ok" };
    yield { type: "message_end", finishReason: "stop" };
  },
};
const capabilities = createSidecarAgentTurnCapabilities(config, {
  ports: { model, toolExecution: { list: () => [], executeAll: async () => [] } },
  context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }) },
});
const loop = new AgentLoop(config, capabilities, [plugin]);

try {
  const iterator = loop.run({
    turn: { ...scope, messages: [{ role: "user", content: [{ type: "text", text: "original" }] }] },
    execution: { workspaceId: scope.workspaceId },
    host: { observation, invocationLogSink },
  });
  while (!(await iterator.next()).done) {}
  releaseProducer();
  await observation.flush();
  const query = await queryRuntimeTrace({ root }, scope);
  const canonical = query.records.find(record => record.name === "request.canonical");
  const invocationRecords = (await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8"))
    .trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const result = {
    traceMode: "correlation",
    transformations,
    canonicalKeys: Object.keys(canonical?.data ?? {}).sort(),
    canonicalSources: canonical?.data.sources,
    canonicalBodyPresent: Object.prototype.hasOwnProperty.call(canonical?.data ?? {}, "request"),
    providerReceiptBody: JSON.parse(invocationRecords[0].requestBody).messages,
    providerLogs: query.providerLogs,
    completeness: query.completeness,
    reconstructable: query.reconstructable,
    reasons: query.reasons,
  };
  console.log(JSON.stringify(result, null, 2));
  assert.deepEqual(transformations, [
    { stage: "requestBuilt", input: "original", output: "opaque-built" },
    { stage: "host.prepare", input: "opaque-built", output: "opaque-prepared" },
    { stage: "requestRouted", input: "opaque-prepared", output: "opaque-routed" },
  ]);
  assert.equal(result.canonicalBodyPresent, false);
  assert.equal(result.completeness, "complete");
  assert.equal(result.reconstructable, false);
  assert.ok(result.reasons.includes("canonical_snapshot_missing"));
  assert.ok(result.reasons.includes("snapshots_disabled"));
  assert.deepEqual(result.providerReceiptBody, [{ role: "user", content: [{ type: "text", text: "opaque-routed" }] }]);
} finally {
  await rm(root, { recursive: true, force: true });
}
