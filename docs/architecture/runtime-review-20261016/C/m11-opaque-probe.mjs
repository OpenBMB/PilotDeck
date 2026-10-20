import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoop } from "../../../../src/agent/loop/AgentLoop.ts";
import { createSidecarAgentTurnCapabilities } from "../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";
import { RuntimeObservation } from "../../../../src/agent/runtime/observation/RuntimeObservation.ts";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../../src/agent/runtime/observation/TraceStore.ts";
import { invocationLogPath, JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "m11-opaque-"));
const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
const observation = new RuntimeObservation(scope, sink);
const releaseProducer = observation.retainProducer();
const invocationLogSink = new JsonlInvocationLogSink({ root });
const providerRequests = [];
const transformations = [];
const messageText = request => request?.messages?.[0]?.content?.[0]?.text;
const plugin = { id: "inject-request", apiVersion: 2, create: () => ({ hooks: {
  requestBuilt: view => {
    const request = {
      ...structuredClone(view.request), messages: [{ role: "user", content: [{ type: "text", text: "opaque built" }] }],
    };
    transformations.push({ stage: "requestBuilt", input: messageText(view.request), output: messageText(request) });
    return { effects: [{ type: "request", request }] };
  },
  requestRouted: view => {
    const request = {
      ...structuredClone(view.request), messages: [{ role: "user", content: [{ type: "text", text: "opaque routed" }] }],
    };
    transformations.push({ stage: "requestRouted", input: messageText(view.request), output: messageText(request) });
    return { effects: [{ type: "request", request }] };
  },
} }) };
const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }), agentLoop: { plugins: [{ id: plugin.id }] } };
const model = { prepare: async ({ request }) => {
  const prepared = {
    ...structuredClone(request), messages: [{ role: "user", content: [{ type: "text", text: "opaque prepared" }] }],
  };
  transformations.push({ stage: "host.prepare", input: messageText(request), output: messageText(prepared) });
  return { request: prepared, provider: "p", model: "m" };
}, async *stream({ prepared, context }) {
  providerRequests.push(structuredClone(prepared.request)); const requestLogId = "log", requestId = "request", now = new Date().toISOString();
  const record = { ...scope, runId: context.runId, caller: "agent", logicalCallId: context.invocationId, requestLogId, requestId, attempt: 1, provider: "p", protocol: "test", model: "m", stream: true, requestBody: JSON.stringify(prepared.request), requestBytes: 1, outcome: "success", responseComplete: true, startedAt: now, completedAt: now };
  context.invocationLogSink.stage(record); await context.invocationLogSink.append(record);
  RuntimeObservation.current().record("request", "provider.attempt.started", { requestLogId, logicalCallId: context.invocationId }, { ...RuntimeObservation.current().correlation, requestId, requestDomain: "provider", attempt: 1, logicalCallId: context.invocationId });
  yield { type: "text_delta", text: "ok" }; yield { type: "message_end", finishReason: "stop" };
} };
const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: { model, toolExecution: { list: () => [], executeAll: async () => [] } }, context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }) } }), [plugin]);
try { const iterator = loop.run({ turn: { ...scope, messages: [{ role: "user", content: [{ type: "text", text: "original" }] }] }, execution: { workspaceId: scope.workspaceId }, host: { observation, invocationLogSink } }); while (!(await iterator.next()).done) {} releaseProducer(); await observation.flush(); const query = await queryRuntimeTrace({ root }, scope); const canonical = query.records.find(record => record.name === "request.canonical"); const invocationPath = invocationLogPath({ root }, scope.workspaceId, scope.sessionId); const invocationRecords = (await readFile(invocationPath, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line)); const result = { providerRequest: providerRequests[0].messages, canonicalRequest: canonical?.data.request?.messages, invocationReceipts: invocationRecords.map(record => ({ requestLogId: record.requestLogId, requestId: record.requestId, logicalCallId: record.logicalCallId, requestBody: JSON.parse(record.requestBody) })), sources: canonical?.data.sources, transformations, completeness: query.completeness, reconstructable: query.reconstructable, reasons: query.reasons }; console.log(JSON.stringify(result, null, 2)); assert.deepEqual(transformations, [
  { stage: "requestBuilt", input: "original", output: "opaque built" },
  { stage: "host.prepare", input: "opaque built", output: "opaque prepared" },
  { stage: "requestRouted", input: "opaque prepared", output: "opaque routed" },
]); assert.equal(providerRequests[0].messages[0].content[0].text, "opaque routed"); assert.equal(canonical.data.request.messages[0].content[0].text, "opaque routed"); assert.equal(canonical.data.sources.length, 1); assert.equal(invocationRecords.length, 1); assert.deepEqual(JSON.parse(invocationRecords[0].requestBody).messages, providerRequests[0].messages); assert.equal(query.providerLogs.length, 1); assert.equal(query.providerLogs[0].requestLogId, invocationRecords[0].requestLogId); assert.equal(query.providerLogs[0].requestId, invocationRecords[0].requestId); assert.equal(query.providerLogs[0].logicalCallId, invocationRecords[0].logicalCallId); assert.equal(query.reconstructable, true); } finally { await rm(root, { recursive: true, force: true }); }
