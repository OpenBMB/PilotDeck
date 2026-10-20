import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const runName = process.env.D_PROCESS_RESTART_RUN ?? "sidecar-process-restart";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const load = path => import(pathToFileURL(resolve(root, path)));
const { AgentLoopSidecarServer, AgentLoopSidecarTcpServer, createAgentLoopSidecarRuntimeFactory, createTcpAgentLoopSidecarConnectionFactory } = await load("src/agent/index.ts");
const { createSidecarExecution } = await load("src/cli/pilotdeck-agent-loop-default-factory.ts");
const capabilities = {capabilitiesVersion: "2.0", agentLoopPlugins: 2, methods: [
  {name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming"},
  {name: "resume", enabled: true}, {name: "ack", enabled: true}, {name: "status", enabled: true},
]};
if (process.env.D_PROCESS_COMMIT_RECEIPTS === "1") capabilities.runtimeCommitReceipts = 1;

if (process.argv[2] === "--child") {
  const instance = process.argv[3];
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(async input => {
    process.send?.({kind: "execute", instance, pid: process.pid, operationId: input.request.operationId});
    return createSidecarExecution(input);
  }, {capabilities, moduleInstanceId: instance}));
  const address = await server.listen({host: "127.0.0.1", port: Number(process.argv[4])});
  process.send?.({kind: "ready", instance, pid: process.pid, address});
  process.on("SIGTERM", async () => { await server.close(); process.exit(0); });
} else {
  assert(!existsSync(output), "Preserve existing process-restart evidence.");
  await mkdir(output);
  const { createAgentSession } = await load("src/agent/session/createAgentSession.ts");
  const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
  const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
  const { createDefaultPermissionContext } = await load("src/permission/index.ts");
  const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
  const { validateToolProjection } = await load("src/agent/runtime/context/ContextStore.ts");
  const rows = [];
  for (const mode of ["unresolved", "receipt-reconciled"]) {
    const directory = resolve(output, mode);
    await mkdir(directory);
    const lifecycle = [];
    const children = [];
    function startChild(instance, port) {
      const env = {...process.env};
      delete env.NODE_OPTIONS;
      const child = spawn(process.execPath, ["--import", "tsx", self, "--child", instance, String(port)], {cwd: root, env, stdio: ["ignore", "pipe", "pipe", "ipc"]});
      const record = {child, stdout: "", stderr: ""};
      record.exit = new Promise(resolveExit => child.once("exit", (code, signal) => {
        lifecycle.push({kind: "exit", pid: child.pid, code, signal}); resolveExit({code, signal});
      }));
      children.push(record);
      child.stdout.on("data", bytes => {record.stdout += bytes;});
      child.stderr.on("data", bytes => {record.stderr += bytes;});
      record.ready = new Promise((resolveReady, reject) => {
        child.once("error", reject);
        child.on("message", message => {
          lifecycle.push(message);
          if (message.kind === "ready") resolveReady(message.address);
        });
        record.exit.then(exit => reject(new Error("Sidecar exited before ready: " + JSON.stringify(exit))));
      });
      return record;
    }
    const first = startChild(mode + "-instance-a", 0);
    const timeout = setTimeout(() => { for (const {child} of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); }, 20000);
    let session;
    const transcriptPath = resolve(directory, "session.jsonl");
    const transcript = new JsonlTranscriptWriter({path: transcriptPath});
    const wire = [];
    const reconnects = [];
    const reconciliations = [];
    const events = [];
    let callerError = null;
    let restartDone = false;
    let modelRequests = 0;
    let toolExecutions = 0;
    let capturedCommitResponse;
    const sessionId = "process-restart-session";
    const turnId = "process-restart-turn";
    try {
      const address = await first.ready;
      const tcpConnect = createTcpAgentLoopSidecarConnectionFactory({...address, connectTimeoutMs: 1000});
      const incoming = new Map();
      const wrap = active => ({
        async send(message) {
          wire.push({direction: "host-send", message: structuredClone(message)});
          const request = incoming.get(message.inReplyTo);
          if (!restartDone && request?.module === "turn" && request.payload?.operation === "persist_message"
            && request.payload.message?.content?.some(block => block.type === "tool_result")) {
            restartDone = true;
            capturedCommitResponse = structuredClone(message);
            lifecycle.push({kind: "kill-after-host-commit-before-send", pid: first.child.pid, requestId: request.requestId});
            first.child.kill("SIGKILL");
            await first.exit;
            await startChild(mode + "-instance-b", address.port).ready;
            await active.close("D_sidecar_process_restart");
            throw new Error("D response lost after durable host commit");
          }
          return active.send(message);
        },
        async *receive() {
          for await (const message of active.receive()) {
            wire.push({direction: "host-receive", message: structuredClone(message)});
            if (message.kind === "request") incoming.set(message.messageId, message);
            yield message;
          }
        },
        async reconnect(input) {
          reconnects.push(structuredClone(input));
          return wrap(await active.reconnect(input));
        },
        close: reason => active.close(reason),
      });
      const runtimeFactory = createAgentLoopSidecarRuntimeFactory({
        connect: async input => wrap(await tcpConnect(input)),
        reconcileResultUnknown: async unknown => {
          const entries = (await readFile(transcriptPath, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
          const messages = replayTranscriptEntries(entries).messages;
          const receipt = capturedCommitResponse?.payload?.receipt;
          const queried = receipt ? await transcript.queryCommitEntries(receipt.operationId) : [];
          reconciliations.push({unknown: structuredClone(unknown), receipt, queryEntryIds: queried.map(entry => entry.entryId), effect: await readFile(resolve(directory, "effect-counter.txt"), "utf8")});
          if (mode === "unresolved") return undefined;
          assert(receipt && queried.some(entry => entry.type === "tool_result_message"));
          validateToolProjection(messages);
          return {outcome: "completed", result: {type: "success", sessionId, turnId, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
            startedAt: "2026-10-18T00:00:00.000Z", completedAt: new Date().toISOString()}, messages};
        },
      });
      const tool = {name: "host_probe", description: "D file effect", kind: "custom", inputSchema: {type: "object"}, isReadOnly: () => false, isConcurrencySafe: () => false, execute: async () => ({content: []})};
      const model = {
        async prepare({request}) { return {request, provider: request.provider, model: request.model}; },
        async *stream() {
          modelRequests++;
          yield {type: "message_start", role: "assistant"};
          yield {type: "tool_call_end", toolCall: {id: "restart-tool-call", name: "host_probe", input: {}}};
          yield {type: "message_end", finishReason: "tool_call"};
        },
      };
      session = createAgentSession({sessionId, transcript, config: {agentLoop: {preset: "legacy"}, provider: "host", model: "model", cwd: directory,
        permissionMode: "bypassPermissions", permissionContext: createDefaultPermissionContext({cwd: directory, mode: "bypassPermissions", canPrompt: false})},
        dependencies: {router: {}, ports: {model, tools: {list: () => [tool], executeAll: async calls => {
          toolExecutions++;
          const path = resolve(directory, "effect-counter.txt");
          const before = Number(await readFile(path, "utf8").catch(() => "0"));
          await writeFile(path, String(before + 1));
          return calls.map(call => ({type: "success", toolCallId: call.id, toolName: call.name, content: [{type: "text", text: "effect persisted"}], startedAt: new Date().toISOString(), completedAt: new Date().toISOString()}));
        }}}, tools: {registry: {list: () => [tool]}, scheduler: {executeAll: async () => []}}}, agentLoopFactory: runtimeFactory});
      try { for await (const event of session.submit({type: "text", text: "Write once, observe independent sidecar restart"}, {turnId, execution: {runId: "process-restart-run", operationId: "process-restart-operation"}})) events.push(event); }
      catch (error) { callerError = {message: error.message, code: error.code ?? null}; }
    } finally {
      await session?.dispose();
      await transcript.close();
      for (const record of children) {
        if (record.child.exitCode === null && record.child.signalCode === null) record.child.kill("SIGTERM");
        await record.exit;
        await writeFile(resolve(directory, String(record.child.pid) + ".stderr.log"), record.stderr);
      }
      clearTimeout(timeout);
    }
    const entries = (await readFile(transcriptPath, "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
    const reopened = new JsonlTranscriptWriter({path: transcriptPath});
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({sessionId, transcript: reopened, restoredEntries: entries});
    const recovery = ledger.recover(start);
    const resultEntries = entries.filter(entry => entry.type === "tool_result_message");
    const receiptQueries = [];
    for (const entry of resultEntries) receiptQueries.push({entryId: entry.entryId, operationId: entry.runtimeCommit.operationId, matches: (await reopened.queryCommitEntries(entry.runtimeCommit.operationId)).map(queried => queried.entryId)});
    await reopened.close();
    let replayError = null;
    try { validateToolProjection(replayTranscriptEntries(entries).messages); } catch (error) { replayError = error.message; }
    const row = {mode, capabilities, node: process.version, platform: process.platform, hostPid: process.pid, lifecycle, restartDone, modelRequests, toolExecutions, effectCounter: await readFile(resolve(directory, "effect-counter.txt"), "utf8"),
      reconnects, reconciliations, callerError, events, wire, capturedCommitResponse, recoveryState: recovery?.state,
      operationTerminals: entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => ({outcome: entry.outcome, code: entry.code})),
      turnReceipts: entries.filter(entry => entry.type === "turn_result").map(entry => ({type: entry.result.type, runtimeCommit: entry.runtimeCommit})),
      resultEntries: resultEntries.map(entry => ({entryId: entry.entryId, sequence: entry.sequence, runtimeCommit: entry.runtimeCommit})), receiptQueries, replayError};
    await writeFile(resolve(directory, "result.json"), JSON.stringify(row, null, 2) + "\n");
    rows.push(row);
    console.log(JSON.stringify({mode, children: lifecycle.filter(event => event.kind === "ready" || event.kind === "exit"), toolExecutions, effectCounter: row.effectCounter, reconnects: reconnects.length, reconciliations: reconciliations.length,
      recoveryState: row.recoveryState, operationTerminals: row.operationTerminals, turnReceipts: row.turnReceipts.map(receipt => receipt.type), callerError, replayError}, null, 2));
  }
  await writeFile(resolve(output, "summary.json"), JSON.stringify({method: "Independent source-mode Node TCP sidecar SIGKILL after actual Host result commit before response delivery; real Session JSONL/ledger; explicit resume capabilities; optional deterministic host reconciler", rows}, null, 2) + "\n");
}
