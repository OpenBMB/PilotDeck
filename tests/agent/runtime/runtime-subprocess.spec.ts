import assert from "node:assert/strict";
import test from "node:test";
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../src/cli/AgentLoopDeploymentProfile.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { JsonlInvocationLogSink } from "../../../src/storage/invocationStorage.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { streamModel } from "../../../src/model/streaming/streamModel.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";

const exec = promisify(execFile);
for (const transport of ["stdio", "tcp"] as const) {
  test(`${transport} built subprocess links actual provider attempts, owner receipts, Context and CLI queries`, { timeout: 30_000 }, async t => {
    const output = process.env.PILOTDECK_RUNTIME_ACCEPTANCE_OUTPUT;
    const root = output ? join(output, transport) : await mkdtemp(join(tmpdir(), `runtime-${transport}-`));
    await mkdir(root, { recursive: true });
    if (!output) t.after(() => rm(root, { recursive: true, force: true }));
    const sidecar = resolve("dist/src/cli/pilotdeck-agent-loop-sidecar.js");
    let child: ChildProcess | undefined;
    let port = 0;
    if (transport === "tcp") {
      const listener = createServer();
      listener.listen(0, "127.0.0.1"); await once(listener, "listening");
      port = (listener.address() as { port: number }).port;
      await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
      child = spawn(process.execPath, [sidecar], { env: { ...process.env, PILOTDECK_AGENT_LOOP_TCP_PORT: String(port), PILOTDECK_AGENT_LOOP_TCP_HOST: "127.0.0.1" }, stdio: "ignore" });
      t.after(async () => { if (child && child.exitCode === null) { child.kill(); await once(child, "exit"); } });
      const connect = createTcpAgentLoopSidecarConnectionFactory({ host: "127.0.0.1", port, connectTimeoutMs: 100 });
      for (let attempt = 0; ; attempt++) {
        try { const ready = await connect({} as never); await ready.close?.("ready"); break; }
        catch (error) { if (attempt >= 100) throw error; await new Promise(resolve => setTimeout(resolve, 20)); }
      }
    }
    const profile = resolveAgentLoopDeploymentProfile({ env: { ...process.env,
      PILOTDECK_AGENT_LOOP_TRANSPORT: transport, PILOTDECK_AGENT_LOOP_SIDECAR_PATH: sidecar,
      PILOTDECK_AGENT_LOOP_TCP_HOST: "127.0.0.1", PILOTDECK_AGENT_LOOP_TCP_PORT: String(port) } });
    const scope = { workspaceId: `runtime-${transport}`, sessionId: `runtime-${transport}`, turnId: "turn" };
    const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
    const observation = new RuntimeObservation(scope, sink);
    const invocationSink = new JsonlInvocationLogSink({ root });
    const writes: Promise<void>[] = [];
    const modelConfig = parseModelConfig({ providers: { test: { protocol: "openai", url: "https://fixture.invalid/v1", apiKey: "fixture",
      retry: { streamMaxRetries: 1, baseDelayMs: 1 }, models: { fixture: {} } } } });
    let sends = 0;
    const model: ModelInvokerPort = {
      async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
      async *stream({ prepared, context }) {
        yield* streamModel(prepared.request, modelConfig, { signal: context.abortSignal,
          retryPolicy: { decide: () => ({ maxRetries: 1, delayMs: 0 }) },
          invocation: { context: { ...scope, runId: "run", logicalCallId: context.invocationId!, caller: "agent", runtimeCorrelation: context.runtimeCorrelation },
            sink: { stage: record => invocationSink.stage(record), append: record => {
              const writing = invocationSink.append(record); writes.push(writing); return writing;
            } } },
          fetch: async () => {
            sends++;
            if (sends === 1) return new Response('{"error":{"message":"retry fixture"}}', { status: 503 });
            return new Response('data: {"choices":[{"delta":{"content":"done"},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
              { headers: { "content-type": "text/event-stream" } });
          } });
      },
    };
    const transcript = new JsonlTranscriptWriter({ path: join(root, "transcript.jsonl") });
    const session = createAgentSession({ sessionId: scope.sessionId, transcript,
      config: { agentLoop: { preset: "minimal" }, provider: "test", model: "fixture", cwd: root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default", canPrompt: false }) },
      dependencies: { router: {} as never, ports: { model, tools: { list: () => [], executeAll: async () => [] } },
        tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never } },
      agentLoopFactory: createAgentLoopDeploymentFactory(profile) });
    t.after(async () => { await session.dispose(); await transcript.close(); });
    const events = [];
    for await (const event of new AgentHandle(session).submit({ type: "text", text: "hello" }, { ...scope, observation, execution: { runId: "run", operationId: "operation" } })) events.push(event);
    await Promise.all(writes);
    await observation.flush();
    const trace = await queryRuntimeTrace({ root }, scope);
    assert.equal(trace.completeness, "complete", JSON.stringify(trace.reasons));
    assert.equal(trace.reconstructable, true, JSON.stringify(trace.reasons));
    assert.equal(sends, 2);
    assert.equal(trace.providerLogs?.length, 2);
    assert.ok(new Set(trace.records.map(record => record.producerId)).size >= 2);
    const hostRecords = trace.records.filter(record => record.correlation.spanId === observation.correlation.spanId);
    assert.ok(hostRecords.some(record => record.name === "turn.settled"));
    assert.ok(hostRecords.findIndex(record => record.name === "producer.ended") > hostRecords.findIndex(record => record.name === "turn.settled"));
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    const entries = (await readFile(join(root, "transcript.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(entries.filter(entry => entry.type === "accepted_input").length, 1);
    assert.equal(entries.filter(entry => entry.type === "assistant_message").length, 1);
    assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    for (const entry of entries.filter(entry => ["accepted_input", "assistant_message", "turn_result"].includes(entry.type))) {
      assert.ok(entry.runtimeCommit?.receiptId);
      assert.ok(trace.records.some(record => (record.data.receipt as { receiptId?: string })?.receiptId === entry.runtimeCommit.receiptId));
    }
    const canonical = trace.records.find(record => record.name === "request.canonical")!;
    const initial = trace.records.find(record => record.name === "context.initialized")!;
    const messageId = (initial.data.snapshot as { messages: Array<{ messageId: string }> }).messages[0].messageId;
    for (const args of [["--turn", "turn"], ["--model-call", canonical.correlation.modelInvocationId!], ["--message", messageId]]) {
      const output = await exec(process.execPath, [resolve("dist/src/cli/pilotdeck.js"), "trace", "query", "--session", scope.sessionId,
        "--workspace", scope.workspaceId, ...args, "--format", "json"], { env: { ...process.env, PILOTDECK_STORAGE_ROOT: root } });
      const queried = JSON.parse(output.stdout);
      assert.equal(queried.reconstructable, true, JSON.stringify(queried.reasons));
      if (output) await writeFile(join(root, `query-${args[0].slice(2)}.json`), output.stdout);
    }
    if (output) await writeFile(join(root, "acceptance.json"), JSON.stringify({ transport, sends, entries: entries.map(({ type, entryId, runtimeCommit }) => ({ type, entryId, runtimeCommit })),
      completeness: trace.completeness, reconstructable: trace.reconstructable, reasons: trace.reasons, eventTypes: events.map(event => event.type) }, null, 2));
  });
}
