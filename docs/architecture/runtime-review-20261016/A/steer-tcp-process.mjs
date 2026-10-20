import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/transport/agentLoopSidecarServer.ts";
import { AgentLoopSidecarTcpServer } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.ts";
import { createSidecarExecution } from "../../../../src/cli/pilotdeck-agent-loop-default-factory.ts";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.ts";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { CommitResultUnknownError } from "../../../../src/agent/runtime/context/CommitReceipt.ts";
import { SessionAgentLoopOperationLedger } from "../../../../src/agent/modules/transport/sessionOperationLedger.ts";
import { projectAgentTranscriptEntries } from "../../../../src/session/projection/AgentTranscriptProjections.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";
import { SessionRouter } from "../../../../src/gateway/SessionRouter.ts";
import { InProcessGateway } from "../../../../src/gateway/client/InProcessGateway.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { readWebSessionMessages } from "../../../../src/web/server/readSessionMessages.ts";
import { createNodeSessionCatalog } from "../../../../src/session/catalog/NodeSessionCatalog.ts";

const self = fileURLToPath(import.meta.url), base = dirname(self), repo = resolve(base, "../../../..");
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };
const stableHistory = messages => messages.map(message => {
  if (!message.payload?.incompleteTurnIds) return message;
  const { createdAt: _readTime, ...stable } = message;
  return stable;
});

async function sidecar(root) {
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(createSidecarExecution));
  const address = await server.listen({ host: "127.0.0.1", port: 0 });
  let stop;
  const stopped = new Promise(resolveStop => { stop = resolveStop; });
  process.once("SIGTERM", stop);
  await save(join(root, "sidecar.ready.json"), { pid: process.pid, address, argv: process.argv });
  await stopped;
  await server.close();
}

function start(root) {
  const child = spawn(process.execPath, ["--import", "tsx", self, "--sidecar", root], {
    cwd: repo, stdio: ["ignore", "pipe", "pipe"], detached: true,
  });
  let stdout = "", stderr = "", terminal = false, timedOut = false;
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const done = new Promise(resolveDone => {
    child.once("error", error => resolveDone({ error: error.message }));
    child.once("close", (code, signal) => { terminal = true; resolveDone({ code, signal }); });
  });
  const watchdog = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, 45000);
  return {
    async ready() {
      for (let i = 0; i < 600; i++) {
        try { return await load(join(root, "sidecar.ready.json")); }
        catch (error) { if (error.code !== "ENOENT") throw error; }
        if (terminal) throw new Error(`sidecar exited before ready: ${stderr}`);
        await delay(25);
      }
      throw new Error("sidecar ready timeout");
    },
    async close() {
      if (!terminal) child.kill("SIGTERM");
      const exit = await done;
      clearTimeout(watchdog);
      await writeFile(join(root, "sidecar.stdout.log"), stdout);
      await writeFile(join(root, "sidecar.stderr.log"), stderr);
      const result = { pid: child.pid, exit, timedOut };
      await save(join(root, "sidecar.exit.json"), result);
      assert.deepEqual(exit, { code: 0, signal: null }); assert.equal(timedOut, false);
      assert.throws(() => process.kill(-child.pid, 0), error => error.code === "ESRCH");
      return result;
    },
  };
}

async function runCase(root, failure) {
  await mkdir(root, { recursive: true });
  const worker = start(root), ready = await worker.ready();
  const sessionId = `web:tcp-steer-${failure}`, runId = "tcp-steer-run";
  const input = { sessionKey: sessionId, projectKey: root, runId, channelKey: "test", message: "draft", timeoutMs: 20000 };
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const originalSave = storage.transcript.recordDurableMessage.bind(storage.transcript);
  let steerWrites = 0, modelCalls = 0, created, remote, client, server, reader;
  const requests = [], acknowledgements = [], protocol = [], durableAtApplied = [];
  storage.transcript.recordDurableMessage = async (sid, tid, message) => {
    if (message.metadata?.purpose === "mid_turn_steer") {
      steerWrites++;
      if (message.metadata.queueItemId === "steer-2" && ["before-write", "after-write"].includes(failure)) {
        if (failure === "after-write") {
          await originalSave(sid, tid, message);
          throw new CommitResultUnknownError({ receiptId: "tcp-audit-unknown", operationId: `${tid}:steer:steer-2`,
            owner: "transcript", confirmation: "unknown", entries: [] });
        }
        throw new Error("tcp steer second save before-write");
      }
    }
    return originalSave(sid, tid, message);
  };
  const connect = createTcpAgentLoopSidecarConnectionFactory(ready.address);
  const agentLoopFactory = createAgentLoopSidecarRuntimeFactory({ connect: async request => {
    const connection = await connect(request);
    let secondPersistRequest;
    return {
      send: async message => {
        if (failure === "drop-response" && message.kind === "response" && message.ok === true
          && message.inReplyTo === secondPersistRequest) {
          protocol.push({ direction: "host-response-dropped", message: structuredClone(message) });
          await connection.close("audit_drop_after_steer_commit");
          return;
        }
        protocol.push({ direction: "host-to-sidecar", message: structuredClone(message) });
        return connection.send(message);
      },
      async *receive() { for await (const message of connection.receive()) {
        if (message.kind === "request" && message.method === "module_call"
          && message.payload?.operation === "persist_steer" && message.payload.itemId === "steer-2") {
          secondPersistRequest = message.messageId;
        }
        protocol.push({ direction: "sidecar-to-host", message: structuredClone(message) }); yield message;
      } },
      close: reason => connection.close(reason),
    };
  } });
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    assert.equal(created, undefined);
    created = createAgentSessionWithStorage({ sessionId, storage, transcript: storage.transcript,
      collectFileArtifacts: false, agentLoopFactory,
      config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root,
        isSubagent: true, permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: root,
          additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
      dependencies: { router: {}, tools: { registry: new ToolRegistry() }, ports: { model: {
        async prepare({ request }) { return { request, provider: "test", model: "test" }; },
        async *stream({ prepared }) {
          assert.ok(++modelCalls <= 2); requests.push(structuredClone(prepared.request));
          if (modelCalls === 1) for (const itemId of ["steer-1", "steer-2"]) {
            acknowledgements.push(await remote.steerTurn({ ...input, itemId, message: itemId }));
          }
          yield { type: "text_delta", text: modelCalls === 1 ? "first" : "revised" };
          yield { type: "message_end", finishReason: "stop" };
        },
      } } },
    });
    return created.handle;
  } });
  const registry = new FileRunRegistry(join(root, "registry.json"));
  const gateway = new InProcessGateway(router, { runRegistry: registry,
    readSessionMessages: request => readWebSessionMessages(request, { projectRoot: root, pilotHome: root, sessionCatalog: createNodeSessionCatalog() }) });
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-tcp-steer" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect(); remote = new RemoteGateway(client);
    const live = [];
    for await (const event of remote.submitTurn(input)) {
      if (event.type === "steer_applied") {
        const entries = await storage.transcript.queryCommitEntries(`${runId}:steer:${event.itemId}`);
        assert.equal(entries.length, 1); assert.deepEqual(entries[0].message, event.message);
        durableAtApplied.push({ itemId: event.itemId, entry: entries[0] });
      }
      live.push(event);
    }
    const before = { modelCalls, steerWrites, body: await readFile(storage.transcriptPath, "utf8"), frames: protocol.length };
    const replay = await drain(remote.submitTurn(input)), saved = await remote.runEvents(input);
    const record = await remote.runGet(input), reattach = await remote.runReattach(input);
    assert.deepEqual(replay, saved.events.map(item => item.event)); assert.deepEqual(reattach, record);
    assert.deepEqual({ modelCalls, steerWrites, body: await readFile(storage.transcriptPath, "utf8"), frames: protocol.length }, before);
    const history = await remote.readSessionMessages(input);
    reader = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reader.restore(), projection = projectAgentTranscriptEntries(restored.entries);
    const started = restored.entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: reader.transcript, restoredEntries: restored.entries });
    const recovery = ledger.recover({ sessionId, turnId: started.turnId, runId: started.runId,
      operationId: started.operationId, requestId: started.requestId, binding: started.binding,
      ...(started.idempotencyKey ? { idempotencyKey: started.idempotencyKey } : {}) });
    const report = { failure, input, ready, transcriptPath: storage.transcriptPath, modelCalls, steerWrites, requests,
      acknowledgements, live, replay, saved, record, reattach, history, restored, projection, recovery, protocol, durableAtApplied,
      duplicateBefore: before, duplicateAfter: { modelCalls, steerWrites,
        body: await readFile(storage.transcriptPath, "utf8"), frames: protocol.length }, snapshot: created.handle.snapshot() };
    await save(join(root, "report.json"), report);
    return report;
  } finally {
    client?.close(); await server?.close(); gateway.dispose(); await router.shutdown();
    await created?.session.dispose(); await reader?.dispose(); await storage.dispose();
    await worker.close();
  }
}

async function receiver(root) {
  const report = await load(join(root, "report.json"));
  const before = await readFile(report.transcriptPath, "utf8");
  let creations = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    creations++; throw new Error("Duplicate receiver must not construct a session");
  } });
  const gateway = new InProcessGateway(router, { runRegistry: new FileRunRegistry(join(root, "registry.json")),
    readSessionMessages: input => readWebSessionMessages(input, { projectRoot: root, pilotHome: root, sessionCatalog: createNodeSessionCatalog() }) });
  let server, client;
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-tcp-steer-receiver" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client);
    const replay = await drain(remote.submitTurn(report.input)), record = await remote.runGet(report.input);
    const history = await remote.readSessionMessages(report.input), reattach = await remote.runReattach(report.input);
    assert.deepEqual(replay, report.saved.events.map(item => item.event)); assert.deepEqual(record, report.record);
    assert.deepEqual(reattach, record); assert.deepEqual(stableHistory(history.messages), stableHistory(report.history.messages));
    assert.deepEqual(history.session, report.history.session); assert.equal(history.total, report.history.total);
    assert.deepEqual(history.stream, { active: false, sessionKey: report.input.sessionKey, events: [] });
    assert.equal(creations, 0); assert.equal(await readFile(report.transcriptPath, "utf8"), before);
    await save(join(root, "receiver.json"), { pid: process.pid, replay, record, reattach, history,
      creations, nativeUnchanged: true });
  } finally { client?.close(); await server?.close(); gateway.dispose(); await router.shutdown(); }
}

async function runReceiver(root) {
  const child = spawn(process.execPath, ["--import", "tsx", self, "--receiver", root], { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", timedOut = false;
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const terminal = new Promise(resolveDone => {
    child.once("error", error => resolveDone({ error: error.message }));
    child.once("close", (code, signal) => resolveDone({ code, signal }));
  });
  const watchdog = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, 30000);
  let exit;
  try { exit = await terminal; } finally { clearTimeout(watchdog); }
  await writeFile(join(root, "receiver.stdout.log"), stdout); await writeFile(join(root, "receiver.stderr.log"), stderr);
  await save(join(root, "receiver.exit.json"), { pid: child.pid, exit, timedOut });
  assert.deepEqual(exit, { code: 0, signal: null }, stderr); assert.equal(timedOut, false);
}

async function verify(root) {
  assert.ok(root.startsWith(join(base, "artifacts/steer-tcp-process/")));
  const results = [];
  for (const failure of ["none", "before-write", "after-write", "drop-response"]) {
    const report = await load(join(root, failure, "report.json")), worker = await load(join(root, failure, "sidecar.exit.json"));
    assert.deepEqual(worker.exit, { code: 0, signal: null }); assert.equal(worker.timedOut, false);
    assert.throws(() => process.kill(-worker.pid, 0), error => error.code === "ESRCH");
    const { restored, live, projection, protocol } = report;
    const applied = live.filter(event => event.type === "steer_applied").map(event => event.itemId);
    const unapplied = live.filter(event => event.type === "steer_unapplied").map(event => event.itemId);
    const savedIds = restored.entries.filter(entry => entry.type === "durable_message" && entry.message.metadata?.purpose === "mid_turn_steer")
      .map(entry => entry.message.metadata.queueItemId);
    assert.deepEqual(report.acknowledgements, [{ accepted: true }, { accepted: true }]);
    assert.equal(report.steerWrites, 2); assert.equal(report.modelCalls, failure === "none" ? 2 : 1);
    assert.deepEqual(applied, failure === "none" ? ["steer-1", "steer-2"] : ["steer-1"]);
    assert.deepEqual(unapplied, failure === "before-write" ? ["steer-2"] : []);
    assert.deepEqual(report.durableAtApplied.map(item => item.itemId), applied);
    for (const item of report.durableAtApplied) {
      assert.deepEqual(item.entry, restored.entries.find(entry => entry.entryId === item.entry.entryId));
    }
    assert.deepEqual(savedIds, failure === "before-write" ? ["steer-1"] : ["steer-1", "steer-2"]);
    assert.deepEqual(report.history.messages.flatMap(message => message.queueItemId ?? []), savedIds);
    const unresolved = failure === "after-write";
    assert.deepEqual(projection.messages.flatMap(message => message.metadata?.queueItemId ?? []), unresolved ? [] : savedIds);
    assert.equal(report.record.state, unresolved ? "interrupted" : "completed");
    assert.equal(report.recovery.state, failure === "none" ? "terminal" : "result_unknown");
    assert.deepEqual(restored.diagnostics, []);
    assert.equal(restored.entries.filter(entry => entry.type === "turn_result").length, unresolved ? 0 : 1);
    assert.deepEqual(restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type),
      unresolved ? [] : [failure === "none" ? "success" : "error"]);
    assert.deepEqual(restored.entries.filter(entry => entry.type === "inbox_mutation").map(entry => `${entry.mutation}:${entry.itemId}`),
      ["insert:steer-1", "insert:steer-2", "claim:steer-1", "claim:steer-2", ...(failure === "before-write" ? ["discard:steer-2"] : [])]);
    assert.deepEqual(report.replay, report.saved.events.map(item => item.event));
    assert.deepEqual(report.reattach, report.record);
    assert.deepEqual(report.duplicateBefore, report.duplicateAfter);
    const receiver = await load(join(root, failure, "receiver.json")), receiverExit = await load(join(root, failure, "receiver.exit.json"));
    assert.deepEqual(receiverExit.exit, { code: 0, signal: null }); assert.equal(receiverExit.timedOut, false);
    assert.throws(() => process.kill(receiver.pid, 0), error => error.code === "ESRCH");
    assert.equal(receiver.creations, 0); assert.equal(receiver.nativeUnchanged, true);
    assert.deepEqual(receiver.replay, report.replay); assert.deepEqual(receiver.record, report.record);
    assert.deepEqual(stableHistory(receiver.history.messages), stableHistory(report.history.messages));
    assert.deepEqual(receiver.history.session, report.history.session);
    assert.deepEqual(receiver.reattach, report.record);
    const failedResponses = protocol.filter(frame => frame.direction === "host-to-sidecar" && frame.message.kind === "response" && frame.message.ok === false);
    assert.equal(failedResponses.length, ["none", "drop-response"].includes(failure) ? 0 : 1);
    if (["before-write", "after-write"].includes(failure)) {
      const response = failedResponses[0].message;
      assert.equal(response.code, failure === "before-write" ? "HOST_MODULE_FAILED" : "AGENT_LOOP_RESULT_UNKNOWN");
      assert.equal(response.outcome, undefined); assert.equal(response.final, undefined);
      assert.equal(report.recovery.unknown.code, failure === "before-write" ? "TRANSPORT_INTERRUPTED" : "AGENT_LOOP_RESULT_UNKNOWN");
    }
    const dropped = protocol.filter(frame => frame.direction === "host-response-dropped");
    assert.equal(dropped.length, failure === "drop-response" ? 1 : 0);
    if (failure === "drop-response") {
      assert.equal(report.recovery.unknown.code, "TRANSPORT_INTERRUPTED");
      assert.equal(dropped[0].message.ok, true);
      assert.equal(dropped[0].message.payload.receipt.confirmation, "entries");
      const receipt = dropped[0].message.payload.receipt;
      const entry = restored.entries.find(item => item.entryId === receipt.entries[0].entryId);
      assert.equal(entry.message.metadata.queueItemId, "steer-2");
    }
    const finals = protocol.filter(frame => frame.direction === "sidecar-to-host" && frame.message.final);
    assert.equal(finals.length, failure === "drop-response" ? 0 : 1);
    if (failure === "before-write") {
      assert.equal(finals[0].message.outcome, "failed");
      assert.deepEqual(Object.keys(finals[0].message.payload), ["error"]);
    }
    if (failure === "after-write") assert.equal(finals[0].message.outcome, "result_unknown");
    const secondModelSteers = (report.requests[1]?.messages ?? []).flatMap(message => message.metadata?.queueItemId ?? []);
    assert.deepEqual(secondModelSteers, failure === "none" ? ["steer-1", "steer-2"] : []);
    const terminalEvents = live.filter(event => event.type === "error" || event.type === "turn_completed");
    if (failure === "after-write") assert.equal(terminalEvents[0].code, "result_unknown");
    else if (failure !== "none") {
      assert.equal(terminalEvents[0].code, "agent_invalid_state");
      assert.equal(terminalEvents.at(-1).finishReason, "model_error");
    }
    assert.deepEqual(JSON.parse(JSON.stringify(restored.entries)), (await readFile(report.transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line)));
    results.push({ failure, applied, unapplied, savedIds, registry: report.record.state, operation: report.recovery.state,
      modelCalls: report.modelCalls, sidecarPid: worker.pid, receiverPid: receiver.pid });
  }
  const provenance = await load(join(root, "provenance.json"));
  assert.equal(execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }), provenance.sourceStatus);
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => line.startsWith("| A-"));
  assert.deepEqual([rows.length, rows.filter(line => line.includes("reproduced-open")).length,
    rows.filter(line => line.includes("conditional-contract-gap")).length], [26, 17, 9]);
  for (const name of ["steer-tcp-process.mjs", "README.md", "coverage.md", "behavior-review.md", "m04-review.md", "issues.md", "evidence.md"]) {
    assert.equal(/[^\S\r\n]+$/m.test(await readFile(join(base, name), "utf8")), false, name);
  }
  const result = { status: "PASS", results, productionDefaultExecutionFactory: true, actualIndependentTcpSidecars: 4,
    independentGatewayReceivers: 4, droppedSuccessfulSteerResponse: true, deterministicHostModel: true,
    injectedPersistenceFaults: true, ledger: [26, 17, 9], sourceTestsUnchanged: true, scopedWhitespace: true };
  await save(join(root, "verification.json"), result); console.log(JSON.stringify({ root, ...result }));
}

if (process.argv[2] === "--sidecar") await sidecar(resolve(process.argv[3]));
else if (process.argv[2] === "--receiver") await receiver(resolve(process.argv[3]));
else if (process.argv[2] === "--verify") await verify(resolve(process.argv[3]));
else {
  const parent = join(base, "artifacts/steer-tcp-process"); await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, "run-"));
  console.log(JSON.stringify({ root }));
  await save(join(root, "provenance.json"), { node: process.version, cwd: repo,
    head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
    sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }) });
  for (const failure of ["none", "before-write", "after-write", "drop-response"]) {
    await runCase(join(root, failure), failure);
    await runReceiver(join(root, failure));
  }
  await verify(root);
}
