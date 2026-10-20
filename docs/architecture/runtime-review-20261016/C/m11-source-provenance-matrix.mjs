import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { parseModelConfig } from "../../../../src/model/config/parseModelConfig.ts";
import { streamModel } from "../../../../src/model/streaming/streamModel.ts";
import { AgentLoop } from "../../../../src/agent/loop/AgentLoop.ts";
import { createSidecarAgentTurnCapabilities } from "../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";
import { RuntimeObservation } from "../../../../src/agent/runtime/observation/RuntimeObservation.ts";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../../src/agent/runtime/observation/TraceStore.ts";
import { invocationLogPath, JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";

const cases = [
  { name: "normal-no-transform", messages: ["alpha", "beta", "gamma"] },
  { name: "replacement", messages: ["alpha", "beta", "gamma"], requestBuilt: view => replace(view.request, ["replacement"]) },
  { name: "injection", messages: ["alpha", "beta"], requestBuilt: view => replace(view.request, ["alpha", "injected", "beta"]) },
  { name: "deletion", messages: ["alpha", "beta", "gamma"], requestBuilt: view => replace(view.request, ["alpha", "gamma"]) },
  { name: "reorder", messages: ["alpha", "beta", "gamma"], requestBuilt: view => replace(view.request, ["gamma", "alpha", "beta"]) },
  { name: "host-plugin-opaque", messages: ["alpha"], hostPrepare: request => replace(request, ["host-prepared"]), requestRouted: view => replace(view.request, ["plugin-routed"]) },
];

const realProvider = process.argv.includes("--real-provider");
let ssh, sshExit, modelConfig;
const results = [];
try {
  if (realProvider) {
    const listener = createServer();
    await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10",
      "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
    sshExit = new Promise(resolve => { ssh.once("error", error => resolve({ error: error.message }));
      ssh.once("close", (code, signal) => resolve({ code, signal })); });
    let error = "", ready = false;
    ssh.stderr.on("data", chunk => { error += String(chunk); });
    const base = `http://127.0.0.1:${port}/v1`;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
      assert.equal(ssh.exitCode, null, error);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, error);
    modelConfig = parseModelConfig({ providers: { audit: { protocol: "openai", url: base, apiKey: "not-used", timeoutMs: 45000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
      models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true, supportsToolUse: true } } } } } });
  }
  for (const testCase of cases) { const result = await runCase(testCase); results.push(result);
    if (realProvider) console.log(JSON.stringify({ realProvenanceCase: result }, null, 2)); }
  if (!realProvider) console.log(JSON.stringify({ probe: "m11-source-provenance-matrix", cases: results }, null, 2));
} finally {
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM"); const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
}

assert.equal(results.length, cases.length);
assert.deepEqual(results.map(result => result.name), cases.map(testCase => testCase.name));
assert.equal(results[0].providerBody, JSON.stringify(["alpha", "beta", "gamma"]));
assert.equal(results[0].canonicalBody, results[0].providerBody);
assert.equal(results[0].sources.length, 3);
for (const result of results) {
  assert.equal(result.invocationReceipts.length, 1);
  assert.equal(result.invocationReceipts[0].requestBody, result.providerRequestBody);
  assert.equal(result.providerIdentity.requestLogId, result.invocationReceipts[0].requestLogId);
  assert.equal(result.providerIdentity.requestId, result.invocationReceipts[0].requestId);
  assert.equal(result.providerIdentity.logicalCallId, result.invocationReceipts[0].logicalCallId);
  assert.equal(result.trace.completeness, "complete");
  assert.equal(result.trace.reconstructable, true);
  assert.deepEqual(result.trace.reasons, []);
  if (realProvider) {
    assert.equal(result.http.length, 1);
    assert.equal(result.http[0].status, 200);
    assert.equal(result.usageEvents.length, 1);
    assert.deepEqual(result.cold, result.trace);
    assert.equal(result.filesUnchanged, true);
    assert.equal(result.receiptOutcome, "success");
    assert.equal(result.responseComplete, true);
  }
}
if (realProvider) console.log(JSON.stringify({ realProvenanceMatrix: { cases: results.length,
  actualPosts: results.reduce((sum, result) => sum + result.http.length, 0), coldReaders: results.length,
  allReportedComplete: results.every(result => result.trace.completeness === "complete" && result.trace.reconstructable),
  filesUnchanged: results.every(result => result.filesUnchanged) } }));

async function runCase(testCase) {
  const root = await mkdtemp(join(tmpdir(), "m11-provenance-matrix-"));
  const scope = { workspaceId: "w", sessionId: `s-${testCase.name}`, turnId: `t-${testCase.name}` };
  const observation = new RuntimeObservation(scope, new JsonlRuntimeTraceSink({ root }, scope, "snapshot"));
  const releaseProducer = observation.retainProducer();
  const invocationLogSink = new JsonlInvocationLogSink({ root });
  const providerRequests = [];
  const http = [], usageEvents = [], writes = [];
  const countedSink = { stage: record => invocationLogSink.stage(record), append: record => {
    const write = invocationLogSink.append(record); writes.push(write); return write;
  } };
  const transformationStages = [];
  const plugin = {
    id: `m11-${testCase.name}`,
    apiVersion: 2,
    create: () => ({ hooks: {
      ...(testCase.requestBuilt ? { requestBuilt: view => {
        const request = testCase.requestBuilt(view);
        transformationStages.push({ stage: "requestBuilt", input: texts(view.request), output: texts(request) });
        return { effects: [{ type: "request", request }] };
      } } : {}),
      ...(testCase.requestRouted ? { requestRouted: view => {
        const request = testCase.requestRouted(view);
        transformationStages.push({ stage: "requestRouted", input: texts(view.request), output: texts(request) });
        return { effects: [{ type: "request", request }] };
      } } : {}),
    } }),
  };
  const config = {
    provider: realProvider ? "audit" : "p", model: realProvider ? "Qwen3.5-27B" : "m", cwd: "/tmp", permissionMode: "default",
    maxOutputTokens: 16,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
    agentLoop: { plugins: [{ id: plugin.id }] },
  };
  const model = {
    prepare: async ({ request }) => {
      const prepared = testCase.hostPrepare ? testCase.hostPrepare(request) : structuredClone(request);
      if (testCase.hostPrepare) transformationStages.push({ stage: "host.prepare", input: texts(request), output: texts(prepared) });
      return { request: prepared, provider: config.provider, model: config.model };
    },
    async *stream({ prepared, context }) {
      providerRequests.push(structuredClone(prepared.request));
      if (realProvider) {
        for await (const event of streamModel({ ...prepared.request, toolChoice: "none" }, modelConfig, {
          signal: context.abortSignal,
          invocation: { sink: countedSink, context: { ...scope, runId: context.runId, caller: "agent",
            logicalCallId: context.invocationId, runtimeCorrelation: context.runtimeCorrelation } },
          fetch: async (url, init) => {
            const response = await fetch(url, init);
            const body = await response.text();
            http.push({ status: response.status, requestBody: String(init.body), responseBody: body });
            return new Response(body, { status: response.status, headers: response.headers });
          },
        })) { if (event.type === "usage") usageEvents.push(event.usage); yield event; }
        return;
      }
      const requestLogId = `log-${testCase.name}`;
      const requestId = `request-${testCase.name}`;
      const now = new Date().toISOString();
      const record = {
        ...scope, runId: context.runId, caller: "agent", logicalCallId: context.invocationId,
        requestLogId, requestId, attempt: 1, provider: "p", protocol: "test", model: "m", stream: true,
        requestBody: JSON.stringify(prepared.request), requestBytes: 1, outcome: "success", responseComplete: true,
        startedAt: now, completedAt: now,
      };
      context.invocationLogSink.stage(record);
      await context.invocationLogSink.append(record);
      RuntimeObservation.current().record("request", "provider.attempt.started", { requestLogId, logicalCallId: context.invocationId }, {
        ...RuntimeObservation.current().correlation, requestId, requestDomain: "provider", attempt: 1, logicalCallId: context.invocationId,
      });
      yield { type: "text_delta", text: "ok" };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
  const capabilities = createSidecarAgentTurnCapabilities(config, {
    ports: { model, toolExecution: { list: () => realProvider ? [{ name: "audit_unused", kind: "custom",
      description: "Unused audit tool.", inputSchema: { type: "object", properties: {} },
      isReadOnly: () => true, isConcurrencySafe: () => true }] : [], executeAll: async () => [] } },
    context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }) },
  });
  const loop = new AgentLoop(config, capabilities, [plugin]);
  try {
    const iterator = loop.run({
      turn: { ...scope, messages: testCase.messages.map(text => ({ role: "user", content: [{ type: "text", text }] })) },
      execution: { workspaceId: scope.workspaceId },
      host: { observation, invocationLogSink },
    });
    while (!(await iterator.next()).done) {}
    await Promise.all(writes);
    releaseProducer();
    await observation.flush();
    const query = await queryRuntimeTrace({ root }, scope);
    const canonical = query.records.find(record => record.name === "request.canonical");
    const invocationRecords = (await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8"))
      .trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
    const providerRequest = providerRequests[0];
    const providerIdentity = query.providerLogs[0] ?? {};
    let cold, filesUnchanged;
    if (realProvider) {
      const beforeReceipts = await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8");
      const beforeQuery = JSON.stringify(query);
      const source = `
        import { queryRuntimeTrace } from "./src/agent/runtime/observation/TraceStore.ts";
        const query = await queryRuntimeTrace({ root: process.argv[1] }, JSON.parse(process.argv[2]));
        console.log(JSON.stringify(query));
      `;
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, root, JSON.stringify(scope)],
        { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
      let output = "", error = "", timer;
      const closed = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve);
        timer = setTimeout(() => { child.kill("SIGKILL"); reject(Error("provenance cold reader timeout")); }, 60000); });
      child.stdout.on("data", chunk => { output += String(chunk); });
      child.stderr.on("data", chunk => { error += String(chunk); });
      try { assert.equal(await closed, 0, error); }
      finally { clearTimeout(timer); if (child.exitCode === null && child.signalCode === null) {
        const done = new Promise(resolve => child.once("close", resolve)); child.kill("SIGKILL"); await done;
      } }
      const disk = JSON.parse(output);
      assert.deepEqual(disk, JSON.parse(beforeQuery));
      assert.equal(await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8"), beforeReceipts);
      assert.equal(JSON.stringify(await queryRuntimeTrace({ root }, scope)), beforeQuery);
      cold = { completeness: disk.completeness, reconstructable: disk.reconstructable, reasons: disk.reasons };
      filesUnchanged = true;
      assert.equal(invocationRecords[0].requestBody, http[0].requestBody);
      assert.equal(invocationRecords[0].responseBody, http[0].responseBody);
      const wireUsage = http[0].responseBody.split("\n").filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
        .map(line => JSON.parse(line.slice(5).trim())).filter(frame => frame.usage).map(frame => frame.usage);
      assert.equal(wireUsage.length, 1);
      assert.equal(usageEvents[0].totalTokens, wireUsage[0].total_tokens);
    }
    return {
      name: testCase.name,
      providerBody: JSON.stringify(texts(providerRequest)),
      canonicalBody: JSON.stringify(texts(canonical?.data.request)),
      providerRequestBody: invocationRecords[0].requestBody,
      invocationReceipts: invocationRecords.map(record => ({
        requestLogId: record.requestLogId, requestId: record.requestId, logicalCallId: record.logicalCallId,
        requestBody: record.requestBody,
      })),
      providerIdentity: {
        requestLogId: providerIdentity.requestLogId,
        requestId: providerIdentity.requestId,
        logicalCallId: providerIdentity.logicalCallId,
      },
      sources: canonical?.data.sources,
      ...(realProvider ? { http: http.map(call => ({ status: call.status, messageTexts: JSON.parse(call.requestBody).messages.map(message => message.content) })),
        usageEvents, receiptOutcome: invocationRecords[0].outcome, responseComplete: invocationRecords[0].responseComplete,
        cold, filesUnchanged, provenance: canonical?.data.provenance,
        initialContext: query.records.find(record => record.name === "context.initialized")?.data.snapshot.messages } : {}),
      transformations: transformationStages,
      trace: { completeness: query.completeness, reconstructable: query.reconstructable, reasons: query.reasons },
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function replace(request, values) {
  return { ...structuredClone(request), messages: values.map(text => ({ role: "user", content: [{ type: "text", text }] })) };
}

function texts(request) {
  return (request?.messages ?? []).map(message => message?.content?.[0]?.text);
}
