import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { ModelInvokerPort } from "../../src/agent/modules/protocol.js";
import type { CanonicalMessage } from "../../src/model/index.js";

for (const profile of ["receipt", "ack-loss", "legacy-callback"] as const) test(`A-R3-07 current built stdio compaction ${profile} uses original native replacement`, { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-sidecar-compact-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "compact" });
  await storage.restore();
  let saves = 0;
  const save = storage.transcript.recordCompactionReplacement!.bind(storage.transcript);
  storage.transcript.recordCompactionReplacement = async (...args) => { saves++; await save(...args); };
  const subscription = profile === "ack-loss" ? storage.events.subscribe(entry => {
    if (entry.type === "control_boundary" && entry.boundary.kind === "compact") throw new Error("injected original compact append acknowledgement loss");
  }, { failureMode: "propagate" }) : undefined;
  const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "original compact summary" }] };
  const snapshot = { tokens: 20, maxContextTokens: 1000, warningRatio: 0.8, blockingRatio: 0.9, ratio: 0.02, state: "ok" as const };
  let compactCalls = 0;
  let streams = 0;
  const methods: string[] = [];
  const responses: any[] = [];
  const pidPath = join(root, "child.pid");
  const nativeConnect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
    args: ["--import", "tsx", resolve("dist/src/cli/pilotdeck-agent-loop-sidecar.js")], cwd: process.cwd(),
    env: { ...process.env, PILOTDECK_AGENT_LOOP_FACTORY: new URL("./A-sidecar-factory.ts", import.meta.url).pathname,
      A_SIDECAR_PID_PATH: pidPath, A_SIDECAR_LEGACY_COMPACT: profile === "legacy-callback" ? "1" : "0" }, killTimeoutMs: 1000 });
  const created = createAgentSessionWithStorage({ sessionId: "compact", storage,
    config: { provider: "test", model: "test", cwd: root, agentLoop: { preset: "legacy" }, maxContextTokens: 1000,
      permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() },
      context: {
        async prepareForModel(input) { return { messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }; },
        async tryAutoCompact() {
          compactCalls++;
          if (compactCalls > 1) return { type: "skipped" as const, snapshot };
          return { type: "compacted" as const, tier: "full" as const, messages: [structuredClone(summary)], snapshot,
            result: { compactionId: "original-compact", trigger: "auto" as const, preTokens: 100, messagesSummarized: 1,
              summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [summary], attachments: [], hookResults: [], diagnostics: [] } };
        },
      },
      ports: { model: {
        async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
        async *stream({ prepared }) {
          streams++;
          assert.equal(saves, 1, "original compact writer must confirm before model stream");
          assert.equal(prepared.request.messages[0].metadata?.compactSnapshotId, "original-compact");
          yield { type: "text_delta", text: "after compact" }; yield { type: "message_end", finishReason: "stop" };
        },
      }, tools: { list: () => [], executeAll: async () => [] } } },
    agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect: async input => {
      const connection = await nativeConnect(input);
      return { receive: () => connection.receive(), close: reason => connection.close?.(reason),
        send: message => { responses.push(structuredClone(message)); return connection.send(message); } };
    }, transportObserver: { observe(event) { if (event.type === "module_call_received") methods.push(`${event.module}:${event.operation}`); } } }),
  });
  try {
    const events: any[] = [];
    const collect = async () => { for await (const event of created.handle.submit({ type: "text", text: "compact original input" },
      { turnId: "compact-turn", execution: { runId: "compact-run", operationId: "compact-operation" } })) events.push(event); };
    if (profile === "ack-loss") await assert.rejects(collect(), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
    else await collect();
    assert.notEqual(Number(await readFile(pidPath, "utf8")), process.pid);
    assert.equal(saves, 1);
    const method = profile === "legacy-callback" ? "persist_compaction" : "commit_compaction";
    assert.equal(methods.filter(value => value === `turn:${method}`).length, 1);
    const before = await readFile(storage.transcriptPath, "utf8");
    const loaded = await storage.persistence.load();
    const boundaries = loaded.entries.filter(entry => entry.type === "control_boundary" && entry.boundary.kind === "compact");
    assert.equal(boundaries.length, 1);
    const boundary = boundaries[0] as Extract<typeof loaded.entries[number], { type: "control_boundary" }>;
    assert.equal((boundary.boundary as any).compactMetadata.compactionId, "original-compact");
    assert.equal(boundary.runtimeCommit?.operationId !== undefined, true);
    const committed = await storage.transcript.queryCommitEntries!(boundary.runtimeCommit!.operationId);
    assert.equal(committed.filter(entry => entry.type === "control_boundary").length, 1);
    assert.equal(committed.length, 1, "boundary embeds the complete replacement in one original durable entry");
    assert.equal((boundary.boundary as any).snapshot.version, 1);
    assert.equal((boundary.boundary as any).snapshot.messages[0].metadata.compactSnapshotId, "original-compact");
    assert.deepEqual((boundary.boundary as any).snapshot.messages[0].content, summary.content);
    assert.equal(streams, profile === "ack-loss" ? 0 : 1);
    assert.equal(loaded.entries.filter(entry => entry.type === "compaction_completed").length, profile === "ack-loss" ? 0 : 1);
    assert.equal(events.filter(event => event.type === "turn_completed").length, profile === "ack-loss" ? 0 : 1);
    if (profile === "receipt") assert.ok(JSON.stringify(responses).includes(boundary.runtimeCommit!.receiptId));
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before, "receipt read cannot replay compact writer");
    console.log(JSON.stringify({ profile, methods, saves, streams, compactOperationId: boundary.runtimeCommit!.operationId }));
  } finally { subscription?.dispose(); await created.handle.dispose("acceptance"); }
});

for (const ackLoss of [false, true]) test(`A-R3-05 current built stdio persist_message has one native writer; ackLoss=${ackLoss}`, { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-sidecar-persistence-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { projectId: root, sessionId: "sidecar" };
  const live = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, live);
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: scope.sessionId, observation });
  await storage.restore();
  let saves = 0;
  const save = storage.transcript.recordDurableMessage.bind(storage.transcript);
  storage.transcript.recordDurableMessage = async (...args) => { saves++; await save(...args); };
  const subscription = ackLoss ? storage.events.subscribe(entry => {
    if (entry.type === "assistant_message") throw new Error("injected original append acknowledgement loss");
  }, { failureMode: "propagate" }) : undefined;
  let streams = 0;
  const model: ModelInvokerPort = {
    async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
    async *stream() {
      streams++;
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "actual child persisted message" };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
  const methods: string[] = [];
  const pidPath = join(root, "child.pid");
  const connect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
    args: ["--import", "tsx", resolve("dist/src/cli/pilotdeck-agent-loop-sidecar.js")], cwd: process.cwd(),
    env: { ...process.env, PILOTDECK_AGENT_LOOP_FACTORY: new URL("./A-sidecar-factory.ts", import.meta.url).pathname,
      A_SIDECAR_PID_PATH: pidPath }, killTimeoutMs: 1000 });
  const created = createAgentSessionWithStorage({ sessionId: scope.sessionId, storage,
    entityObservation: observation, handleObservation: observation,
    config: { provider: "test", model: "test", cwd: root, agentLoop: { preset: "legacy" }, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router: {} as never, ports: { model, tools: { list: () => [], executeAll: async () => [] } },
      tools: { registry: new ToolRegistry() } },
    agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect,
      transportObserver: { observe(event) { if (event.type === "module_call_received") methods.push(`${event.module}:${event.operation}`); } } }),
  });
  try {
    const events: any[] = [];
    const collect = async () => {
      for await (const event of created.handle.submit({ type: "text", text: "persist once" }, {
        turnId: "turn", observation, execution: { runId: "run", operationId: "operation" },
      })) events.push(event);
    };
    if (ackLoss) await assert.rejects(collect(), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
    else await collect();
    const childPid = Number(await readFile(pidPath, "utf8"));
    assert.notEqual(childPid, process.pid);
    assert.ok(childPid > 0);
    assert.equal(streams, 1);
    assert.equal(saves, 1, "persist_message and streamed assistant event must share one writer");
    assert.equal(methods.filter(method => method === "turn:persist_message").length, 1);
    const before = await readFile(storage.transcriptPath, "utf8");
    const loaded = await storage.persistence.load();
    const messages = loaded.entries.filter(entry => entry.type === "assistant_message");
    assert.equal(messages.length, 1);
    const commit = messages[0].runtimeCommit!;
    assert.ok(commit.operationId);
    assert.equal((await storage.transcript.queryCommitEntries!(commit.operationId)).length, 1);
    const source = createSessionEntitySource({ scope, reader: { read: () => storage.persistence.load() }, durability: "durable" });
    const query = createEntityQuery({ authorize: async request => {
      assert.equal(request.projectId, root); assert.equal(request.sessionId, scope.sessionId); return scope;
    }, resolve: async () => [source, live.source(scope)] });
    const page = await query({ ...scope, entityType: "session.commit", operationId: commit.operationId });
    assert.equal(page.records.length, 1);
    assert.equal((page.records[0].data.entityChange as any).receiptId, commit.receiptId);
    assert.equal(streams, 1, "query cannot redispatch the sidecar model");
    assert.equal(saves, 1, "query cannot resend persistence");
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
    if (ackLoss) assert.equal(events.filter(event => event.type === "turn_completed").length, 0);
    else assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    console.log(JSON.stringify({ hostPid: process.pid, childPid, methods, ackLoss, operationId: commit.operationId }));
    subscription?.dispose();
    await created.handle.dispose("acceptance-cold-handoff");
    const cold = spawn(process.execPath, ["--import", "tsx", new URL("./A-native-worker.ts", import.meta.url).pathname, "sidecar-recover", root],
      { stdio: ["ignore", "pipe", "pipe"], env: process.env });
    let stdout = "";
    let stderr = "";
    cold.stdout.on("data", value => { stdout += String(value); });
    cold.stderr.on("data", value => { stderr += String(value); });
    const exit = new Promise<number | null>((resolve, reject) => { cold.once("error", reject); cold.once("close", resolve); });
    const timeout = setTimeout(() => cold.kill("SIGKILL"), 10000);
    try { assert.equal(await exit, 0, stderr); } finally { clearTimeout(timeout); }
    const line = stdout.split("\n").find(line => line.startsWith("A_RESULT "));
    assert.ok(line);
    const recovery = JSON.parse(line.slice("A_RESULT ".length));
    assert.notEqual(recovery.pid, process.pid);
    assert.deepEqual(recovery.methods, ["hello", "capabilities"], "cold original terminal/unknown never resends execute");
    if (ackLoss) assert.equal(recovery.errorCode, "AGENT_LOOP_RESULT_UNKNOWN");
    else assert.equal(recovery.result.result.type, "success");
    console.log(JSON.stringify({ coldPid: recovery.pid, coldMethods: recovery.methods, ackLoss }));
  } finally { subscription?.dispose(); await created.handle.dispose("acceptance"); }
});

test("A-R3-06 current stdio cancellation drains the original host stream before release and the next scope gets a new binding", { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-sidecar-drain-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let started!: () => void;
  const starting = new Promise<void>(resolve => { started = resolve; });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let drained = false;
  const bindings: any[] = [];
  const make = async (sessionId: string, blocked: boolean) => {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.restore();
    const pidPath = join(root, sessionId + ".pid");
    const nativeConnect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
      args: ["--import", "tsx", resolve("dist/src/cli/pilotdeck-agent-loop-sidecar.js")], cwd: process.cwd(),
      env: { ...process.env, PILOTDECK_AGENT_LOOP_FACTORY: new URL("./A-sidecar-factory.ts", import.meta.url).pathname,
        A_SIDECAR_PID_PATH: pidPath }, killTimeoutMs: 1000 });
    const model: ModelInvokerPort = {
      async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
      async *stream() {
        if (blocked) { started(); await gate; }
        try {
          yield { type: "message_start", role: "assistant" };
          yield { type: "text_delta", text: blocked ? "old late value" : "new scoped value" };
          yield { type: "message_end", finishReason: "stop" };
        } finally { if (blocked) drained = true; }
      },
    };
    const created = createAgentSessionWithStorage({ sessionId, storage,
      config: { provider: "test", model: "test", cwd: root, agentLoop: { preset: "legacy" }, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
      dependencies: { router: {} as never, ports: { model, tools: { list: () => [], executeAll: async () => [] } }, tools: { registry: new ToolRegistry() } },
      agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect: async input => {
        const connection = await nativeConnect(input);
        return { send: message => connection.send(message), close: reason => connection.close?.(reason),
          async *receive() {
            for await (const value of connection.receive()) {
              const message = value as any;
              if (message.moduleInstanceId && message.connectionGeneration) bindings.push({ sessionId,
                moduleInstanceId: message.moduleInstanceId, connectionGeneration: message.connectionGeneration });
              yield value;
            }
          } };
      } }),
    });
    return { ...created, pidPath, storage };
  };
  const original = await make("old", true);
  let closed = false;
  const events: any[] = [];
  const running = (async () => {
    try { for await (const event of original.handle.submit({ type: "text", text: "wait" }, { turnId: "old-turn" })) events.push(event); }
    catch (error) { assert.equal((error as { code?: string }).code, "AGENT_LOOP_RESULT_UNKNOWN"); }
  })();
  await starting;
  const disposing = original.handle.dispose("acceptance-cancel").then(() => { closed = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    assert.equal(drained, false);
    assert.equal(original.handle.state, "draining");
  } finally { release(); }
  await Promise.all([running, disposing]);
  assert.equal(drained, true);
  assert.equal(original.handle.state, "disposed");
  assert.equal(events.some(event => event.type === "assistant_message" && JSON.stringify(event).includes("old late value")), false);
  await assert.rejects(readFile(original.storage.transcriptPath + ".writer.lock"), { code: "ENOENT" });
  const next = await make("new", false);
  try {
    const values: any[] = [];
    for await (const event of next.handle.submit({ type: "text", text: "continue" }, { turnId: "new-turn" })) values.push(event);
    assert.equal(values.filter(event => event.type === "turn_completed").length, 1);
    assert.ok(JSON.stringify(values).includes("new scoped value"));
    assert.equal(JSON.stringify(values).includes("old late value"), false);
    const oldBinding = bindings.find(item => item.sessionId === "old");
    const newBinding = bindings.find(item => item.sessionId === "new");
    assert.ok(oldBinding); assert.ok(newBinding);
    assert.notEqual(oldBinding.moduleInstanceId, newBinding.moduleInstanceId);
    assert.notEqual(oldBinding.connectionGeneration, newBinding.connectionGeneration);
    assert.notEqual(await readFile(original.pidPath, "utf8"), await readFile(next.pidPath, "utf8"));
    console.log(JSON.stringify({ hostPid: process.pid, bindings, originalDrained: drained }));
  } finally { await next.handle.dispose("acceptance"); }
});
