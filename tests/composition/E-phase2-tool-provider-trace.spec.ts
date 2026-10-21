import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../src/agent/runtime/observation/TraceStore.js";
import type { InProcessGatewayOptions } from "../../src/gateway/client/InProcessGateway.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { invocationLogPath, JsonlInvocationLogSink, type InvocationLogRecord } from "../../src/storage/invocationStorage.js";
import type { AgentLoopSidecarTransportObservation } from "../../src/agent/modules/transport/sidecarTransportObserver.js";
import { HookRuntime, type HookRuntimeRunInput } from "../../src/extension/hooks/execution/HookRuntime.js";

for (const failingSink of [false, true]) test(`default stdio natural tool joins two localhost HTTP audits and trace, failingSink=${failingSink}`,
  { timeout: 30_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-tool-provider-trace-"));
    const pilotHome = join(root, "pilot-home");
    const storageConfig = { root: join(root, "trace") };
    const sessionId = "tool-provider-session";
    const runId = "tool-provider-run";
    const toolCallId = "natural-read-call";
    const bodies: string[] = [];
    const bodyBuffers: Buffer[] = [];
    const observations: RuntimeObservation[] = [];
    const records: RuntimeRecord[] = [];
    const transport: AgentLoopSidecarTransportObservation[] = [];
    const hookInputs: HookRuntimeRunInput[] = [];
    const stages: InvocationLogRecord[] = [];
    const auditWrites: Promise<void>[] = [];
    const tools: { call: Parameters<ToolRuntime["execute"]>[0]; context: Parameters<ToolRuntime["execute"]>[1];
      correlation: RuntimeObservation["correlation"] | undefined }[] = [];
    let reads = 0, creates = 0, disposals = 0, dropped = 0;
    const server = createServer(async (request, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const rawBody = Buffer.concat(chunks);
      bodyBuffers.push(rawBody);
      const body = rawBody.toString("utf8");
      bodies.push(body);
      if (bodies.length > 2) { response.writeHead(500); response.end("unexpected retry"); return; }
      const delta = bodies.length === 1 ? { role: "assistant", tool_calls: [{ index: 0, id: toolCallId,
        type: "function", function: { name: "read_file", arguments: JSON.stringify({ file_path: "input.txt" }) } }] }
        : { role: "assistant", content: "Read complete." };
      const payload = { id: `response-${bodies.length}`, choices: [{ index: 0, delta,
        finish_reason: bodies.length === 1 ? "tool_calls" : "stop" }],
        usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } };
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(`data: ${JSON.stringify(payload)}\n\ndata: [DONE]\n\n`);
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }
router:
  enabled: true
  tokenSaver: { enabled: false }
  autoOrchestrate: { enabled: false }
  zeroUsageRetry: { enabled: false }
  stats: { enabled: true, filePath: ${JSON.stringify(join(root, "stats", "stats.json"))} }
extension:
  builtinPluginsEnabled: { funasr: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:${address.port}/v1
      apiKey: local-fixture-only
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }
      models:
        test:
          capabilities: { supportsToolUse: true, supportsStreaming: true, maxContextTokens: 32768, maxOutputTokens: 4096 }
`;
    await mkdir(pilotHome, { recursive: true });
    const registration = join(pilotHome, "projects", createProjectId(root));
    await mkdir(registration, { recursive: true });
    await writeFile(join(registration, ".cwd"), root);
    await writeFile(join(root, "pilotdeck.yaml"), config);
    await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
    const emit = JsonlRuntimeTraceSink.prototype.emit;
    t.mock.method(JsonlRuntimeTraceSink.prototype, "emit", function(this: JsonlRuntimeTraceSink, record: RuntimeRecord) {
      records.push(structuredClone(record));
      if (failingSink && record.name === "provider.attempt.started" && dropped++ === 0) throw new Error("injected trace emit failure");
      emit.call(this, record);
    });
    const deliver = JsonlRuntimeTraceSink.prototype.deliver;
    t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", function(this: JsonlRuntimeTraceSink, record: RuntimeRecord) {
      records.push(structuredClone(record));
      return deliver.call(this, record);
    });
    const execute = ToolRuntime.prototype.execute;
    const runHook = HookRuntime.prototype.run;
    t.mock.method(HookRuntime.prototype, "run", function(this: HookRuntime, input: HookRuntimeRunInput) {
      if (["PreToolUse", "PostToolUse"].includes(input.hookInput.hookEventName)) hookInputs.push(input);
      return runHook.call(this, input);
    });
    t.mock.method(ToolRuntime.prototype, "execute", function(this: ToolRuntime, ...args: Parameters<ToolRuntime["execute"]>) {
      tools.push({ call: structuredClone(args[0]), context: args[1], correlation: RuntimeObservation.current()?.correlation });
      return execute.apply(this, args);
    });
    const provider: SessionExecutionProvider = { id: "native-node-counted", contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; }, async dispose() {},
      async createSession(binding) {
        creates++;
        const workspace = binding.storage.workspace;
        await mkdir(workspace, { recursive: true });
        await writeFile(join(workspace, "input.txt"), "Natural local HTTP tool result\n");
        const native = createNodeExecutionWorldBundle({ projectRoot: workspace, sandboxMode: "danger-full-access" });
        const world = createExecutionWorldBundleWithOwner({ ...native, fs: { ...native.fs,
          async readFile(...args) { if (args[0].endsWith("input.txt")) reads++; return native.fs.readFile(...args); },
          async readFileInRange(...args) { if (args[0].endsWith("input.txt")) reads++; return native.fs.readFileInRange(...args); },
        } }, () => native.dispose());
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
          hostWorkspaceRoot: workspace, world, async stop() { await world.dispose(); },
          async dispose() { disposals++; await world.dispose(); } };
      },
    };
    const journal = new JsonlInvocationLogSink(storageConfig);
    const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      invocationLogSink: {
        stage(record) { stages.push(structuredClone(record)); journal.stage(record); },
        append(record) { const pending = journal.append(record); auditWrites.push(pending); return pending; },
      },
      env: { PILOT_HOME: pilotHome, PILOTDECK_STORAGE_ROOT: storageConfig.root, PILOTDECK_RUNTIME_TRACE_MODE: "snapshot",
        PILOTDECK_TELEMETRY_DISABLED: "1" }, permissionMode: "bypassPermissions",
      sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, "execution"),
      sessionTitleProviderFactory: () => ({ providerId: "null-title", generate: async () => null }),
      agentLoopTransportObserver: { observe: event => { transport.push(structuredClone(event)); } },
    });
    t.after(async () => {
      await local.dispose();
      await Promise.all(observations.map(observation => observation.flush()));
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      // Retain the isolated actual HTTP/audit/trace artifacts, including failed inputs.
    });
    const options = (local.gateway as unknown as { options: InProcessGatewayOptions }).options;
    const factory = options.createTurnObservation!;
    options.createTurnObservation = input => { const observation = factory(input); observations.push(observation); return observation; };
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root, channelKey: "test", runId,
      message: "Read input.txt exactly once with read_file and report the result.", allowedTools: ["read_file"],
      maxTurns: 3, timeoutMs: 15_000 })) events.push(event);
    await Promise.all(observations.map(observation => observation.flush()));
    await Promise.all(auditWrites);
    const workspaceId = observations[0].correlation.workspaceId!;
    const scope = { workspaceId, sessionId, turnId: runId };
    const trace = await queryRuntimeTrace(storageConfig, scope);
    const audit = (await readFile(invocationLogPath(storageConfig, workspaceId, sessionId), "utf8")).trim().split("\n")
      .map(line => JSON.parse(line) as InvocationLogRecord);
    const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId });
    const facts = { root, failingSink, bodies, events, stages, hooks: hookInputs.map(input => ({
      event: input.hookInput.hookEventName, execution: input.execution, input: input.hookInput })),
      tools: tools.map(({ call, context, correlation }) => ({ call,
      execution: context.execution, correlation })), transport, records, trace, audit, history: history.entries, reads, creates };
    await writeFile(join(root, "acceptance.json"), JSON.stringify(facts, null, 2));
    t.diagnostic(`artifact=${join(root, "acceptance.json")}`);
    assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(bodies.length, 2);
    assert.equal(tools.length, 1);
    assert.equal(tools[0].call.id, toolCallId);
    assert.equal(reads, 1);
    assert.equal(creates, 1);
    assert.ok(transport.some(event => event.type === "handshake_completed"));
    assert.ok(transport.some(event => event.type === "module_call_received" && event.module === "capability" && event.operation === "execute_batch"));
    assert.equal(audit.length, 2);
    assert.equal(stages.length, 2);
    assert.equal(trace.providerLogs?.length, 2);
    assert.equal(new Set(audit.map(log => log.requestLogId)).size, 2);
    assert.equal(new Set(audit.map(log => log.requestId)).size, 2);
    assert.equal(new Set(audit.map(log => log.logicalCallId)).size, 2);
    for (const [index, log] of audit.entries()) {
      assert.equal(log.requestBody, bodies[index]);
      assert.deepEqual(Buffer.from(log.requestBody, "utf8"), bodyBuffers[index]);
      assert.equal(log.requestBytes, Buffer.byteLength(bodies[index]));
      assert.equal(stages[index].requestLogId, log.requestLogId);
      assert.equal(stages[index].requestId, log.requestId);
      assert.equal(stages[index].attempt, log.attempt);
      assert.equal(stages[index].requestBody, log.requestBody);
      assert.equal(stages[index].responseComplete, false);
      assert.equal(log.outcome, "success");
      assert.equal(log.httpStatus, 200);
      assert.equal(log.responseComplete, true);
      assert.equal(log.sessionId, sessionId);
      assert.equal(log.turnId, runId);
      assert.equal(log.runId, runId);
      assert.equal(log.workspaceId, workspaceId);
      assert.equal(log.attempt, 1);
      const started = records.find(record => record.name === "provider.attempt.started" && record.data.requestLogId === log.requestLogId)!;
      assert.ok(started);
      assert.equal(started.correlation.requestId, log.requestId);
      assert.equal(started.correlation.attempt, log.attempt);
      assert.equal(started.correlation.logicalCallId, log.logicalCallId);
      assert.equal(started.correlation.traceId, observations[0].correlation.traceId);
      assert.ok(started.correlation.parentSpanId);
      const canonical = records.find(record => record.name === "request.canonical"
        && record.correlation.modelInvocationId === log.logicalCallId)!;
      assert.ok(canonical);
      assert.equal(started.correlation.spanId, canonical.correlation.spanId);
      assert.equal(started.correlation.parentSpanId, canonical.correlation.parentSpanId);
      const encoding = records.find(record => record.name === "request.transformed"
        && record.data.transformation === "provider-encoding" && record.data.requestLogId === log.requestLogId)!;
      assert.equal(encoding.data.outputBoundary, "http-request-body");
      assert.deepEqual((encoding.data.request as { output: unknown }).output, JSON.parse(bodies[index]));
      const settled = history.entries.find(entry => entry.type === "model_invocation_settled" && entry.invocationId === log.logicalCallId);
      assert.ok(settled?.type === "model_invocation_settled");
      assert.equal(settled.accounting.attempts.length, 1);
      assert.equal(settled.accounting.attempts[0].attemptId, log.requestId);
    }
    const secondBody = JSON.parse(bodies[1]) as { messages: { role: string; tool_call_id?: string; content?: string }[] };
    const result = secondBody.messages.filter(message => message.role === "tool");
    assert.equal(result.length, 1);
    assert.equal(result[0].tool_call_id, toolCallId);
    assert.match(result[0].content!, /Natural local HTTP tool result/);
    assert.equal(tools[0].context.execution?.sessionId, sessionId);
    assert.equal(tools[0].context.execution?.turnId, runId);
    assert.equal(tools[0].context.execution?.runId, runId);
    assert.equal(tools[0].context.execution?.operationId, runId);
    assert.equal(tools[0].correlation?.traceId, observations[0].correlation.traceId);
    assert.ok(tools[0].correlation?.parentSpanId);
    assert.equal(tools[0].correlation?.parentSpanId, observations[0].correlation.spanId);
    assert.equal(hookInputs.filter(input => input.hookInput.hookEventName === "PreToolUse").length, 1);
    assert.equal(hookInputs.filter(input => input.hookInput.hookEventName === "PostToolUse").length, 1);
    for (const input of hookInputs) {
      assert.deepEqual(input.execution, { sessionId, turnId: runId, runId, operationId: runId });
      assert.equal(input.hookInput.toolUseId, toolCallId);
    }
    assert.equal(events.filter(event => event.type === "tool_call_started" && event.toolCallId === toolCallId).length, 1);
    assert.equal(events.filter(event => event.type === "tool_call_finished" && event.toolCallId === toolCallId && event.ok).length, 1);
    assert.equal(trace.reconstructable, false);
    assert.equal(trace.completeness, "incomplete");
    if (failingSink) {
      assert.ok(trace.reasons.includes("sink_loss"), JSON.stringify(trace.reasons));
      assert.ok(trace.reasons.some(reason => reason.startsWith("sequence_gap:")), JSON.stringify(trace.reasons));
      assert.ok(trace.reasons.includes("provider_attempt_unobserved"));
    }
    else for (const reason of ["provider_log_reference_missing", "provider_attempt_unobserved", "provider_body_invalid"]) {
      assert.equal(trace.reasons.includes(reason), false, JSON.stringify(trace.reasons));
    }
    assert.ok(trace.reasons.includes("provider_encoding_mapping_unavailable"));
    const before = records.length;
    assert.deepEqual(await queryRuntimeTrace(storageConfig, scope), trace);
    assert.equal(records.length, before);
    assert.equal(bodies.length, 2);
    assert.equal(reads, 1);
    await local.dispose();
    assert.equal(disposals, 1);
  });
