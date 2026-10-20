import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const root = resolve(dirname(self), "../../../../..");
const runName = process.env.D_RESUME_RUN ?? "session-resume-observation";
assert(/^[a-z0-9-]+$/.test(runName), "D_RESUME_RUN must be a lowercase artifact directory name");
const output = resolve(dirname(self), "../artifacts", runName);
const load = relative => import(pathToFileURL(resolve(root, relative)));
const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { createAgentLoopSidecarRuntimeFactory } = await load("src/agent/modules/transport/agentLoopSidecarClient.ts");
const { resumeAgentSession } = await load("src/session/resume/resumeAgentSession.ts");
const { createDefaultPermissionContext } = await load("src/permission/index.ts");
const cases = ["settled", "unknown resolved", "unknown unresolved", "incomplete", "EOF error receipt resolved", "EOF error receipt unresolved", "event unknown same turn", "EOF new turn resolved", "EOF new turn unresolved"];
const sessionId = "D-session";
const turnId = "D-turn";
const caseRoot = mode => resolve(output, mode.replaceAll(" ", "-"));
const storageOptions = mode => ({sessionId, projectRoot: caseRoot(mode), pilotHome: caseRoot(mode)});
const identity = {
  sessionId, turnId, runId: "resume-audit-run", operationId: "resume-audit-operation",
  requestId: "request-before-restart", binding: {moduleInstanceId: "old-instance", connectionGeneration: "old-generation"},
};
const success = {
  type: "success", sessionId, turnId, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
  startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z",
};

async function resume(mode) {
  const base = storageOptions(mode);
  const storage = createAgentProjectSessionStorage(base);
  const initial = await storage.restore();
  const operationStart = initial.entries.find(e => e.type === "agent_loop_operation_started");
  const events = [];
  const wire = [];
  const ledgerCalls = [];
  const reconciliations = [];
  const operationId = operationStart.operationId;
  const runId = operationStart.runId;
  const submittedTurnId = mode.includes("new turn") ? "D-recovery-turn" : turnId;
  const reconnectFactory = createAgentLoopSidecarRuntimeFactory({
    connect() {
      const queue = [];
      return {
        send(request) {
          wire.push({kind: request.kind, method: request.method});
          if (!["hello", "capabilities"].includes(request.method)) return;
          queue.push({
            kind: "response", messageId: `response-${request.method}`, inReplyTo: request.messageId,
            ok: true, protocolVersion: "2.0", moduleId: "D-resume-sidecar",
            moduleInstanceId: "new-instance", connectionGeneration: "new-generation", capabilitiesVersion: "1",
            payload: request.method === "hello" ? {} : {
              capabilitiesVersion: "1", agentLoopPlugins: 2,
              methods: [{name: "execute", enabled: true, profiles: ["streaming"]}],
            },
          });
        },
        async *receive() { while (queue.length) yield queue.shift(); },
      };
    },
    reconcileResultUnknown: mode.endsWith("resolved") && !mode.endsWith("unresolved") ? unknown => {
      reconciliations.push({operationId: unknown.operationId, requestId: unknown.requestId, binding: unknown.binding});
      return {outcome: "completed", result: success, messages: []};
    } : undefined,
  });
  const factory = input => {
    const ledger = input.sidecarTransportContext.operationLedger;
    const observed = Object.fromEntries(["recover", "start", "accept", "resultUnknown", "terminal", "reconcile"].map(method => [
      method, (...args) => {
        ledgerCalls.push({method, operationId: args[0].operationId, requestId: args[0].requestId});
        return ledger[method](...args);
      },
    ]));
    return reconnectFactory({...input, sidecarTransportContext: {...input.sidecarTransportContext, operationLedger: observed}});
  };
  const resumed = await resumeAgentSession({
    sessionId, storage,
    config: {
      agentLoop: {preset: "legacy"}, provider: "host", model: "model", cwd: base.projectRoot,
      permissionMode: "default", permissionContext: createDefaultPermissionContext({cwd: base.projectRoot, canPrompt: false}),
    },
    dependencies: {
      router: {},
      ports: {
        model: {async prepare({request}) {return {request, provider: request.provider, model: request.model};}, async *stream() {}},
        tools: {list: () => [], executeAll: async () => []},
      },
      tools: {registry: {list: () => []}, scheduler: {executeAll: async () => []}},
    },
    agentLoopFactory: factory,
  });
  let callerError = null;
  try {
    for await (const event of resumed.session.submit({type: "text", text: "run"}, {turnId: submittedTurnId, execution: {runId, operationId}})) events.push(event);
  } catch (error) { callerError = {code: error.code ?? null, message: error.message}; }
  await resumed.handle.dispose("D_resume_observation");
  const verification = createAgentProjectSessionStorage(base);
  const after = await verification.restore();
  const ledger = new SessionAgentLoopOperationLedger({sessionId, transcript: verification.transcript, restoredEntries: after.entries});
  const state = ledger.recover(operationStart);
  const receipts = await verification.transcript.queryCommitEntries(`${turnId}:result`);
  const submittedTurnReceipts = await verification.transcript.queryCommitEntries(`${submittedTurnId}:result`);
  const row = {
    mode, pid: process.pid, submittedTurnId, callerError, wire, ledgerCalls, reconciliations,
    beforeTurnResults: initial.entries.filter(e => e.type === "turn_result").map(e => ({type: e.result.type, runtimeCommit: e.runtimeCommit})),
    emittedTerminals: events.filter(e => e.type === "turn_completed").map(e => ({type: e.result.type, errors: e.result.errors})),
    afterTurnResults: after.entries.filter(e => e.type === "turn_result").map(e => ({type: e.result.type, runtimeCommit: e.runtimeCommit})),
    afterOperationTerminals: after.entries.filter(e => e.type === "agent_loop_operation_terminal").map(e => ({outcome: e.outcome, operationId: e.operationId})),
    recoveredState: state?.state,
    recoveredResult: state?.state === "terminal" ? state.resolution.result.type : undefined,
    receiptResultTypes: receipts.map(e => e.result?.type),
    submittedTurnReceiptTypes: submittedTurnReceipts.map(e => e.result?.type),
    transcriptPath: verification.transcriptPath,
    replayDiagnostics: resumed.diagnostics,
  };
  await verification.dispose();
  await writeFile(resolve(caseRoot(mode), "result.json"), JSON.stringify(row, null, 2) + "\n");
  return row;
}

if (process.argv[2] === "--resume") {
  assert(cases.includes(process.argv[3]));
  console.log(JSON.stringify(await resume(process.argv[3]), null, 2));
} else {
  await mkdir(output, {recursive: true});
  const selected = process.argv[2] === "--seed" ? process.argv.slice(3) : cases;
  assert(selected.length && selected.every(mode => cases.includes(mode)));
  const results = [];
  for (const mode of selected) {
    await mkdir(caseRoot(mode), {recursive: true});
    const storage = createAgentProjectSessionStorage(storageOptions(mode));
    const existing = await storage.restore();
    assert.equal(existing.entries.length, 0, `Use a fresh D artifact directory for ${mode}; do not overwrite retained evidence.`);
    if (mode.startsWith("EOF") || mode === "event unknown same turn") {
    const input = resolve(dirname(self), "../artifacts/unknown-jsonl-observation/" + (mode === "event unknown same turn" ? "accepted-unresolved-event.jsonl" : "accepted-unresolved-EOF.jsonl"));
      const entries = (await readFile(input, "utf8")).split("\n").filter(Boolean).map(line => JSON.parse(line));
      for (const entry of entries) await storage.transcript.recordEntry(entry);
    } else {
      const ledger = new SessionAgentLoopOperationLedger({sessionId, transcript: storage.transcript});
      await ledger.start(identity);
      await ledger.accept({...identity, streamId: "old-stream"});
      if (mode === "settled") {
        await ledger.terminal({...identity, streamId: "old-stream", lastAppliedSequence: 0, outcome: "completed", result: success, messages: []});
      } else if (mode.startsWith("unknown")) {
        await ledger.resultUnknown({...identity, streamId: "old-stream", lastAppliedSequence: 0, code: "TRANSPORT_INTERRUPTED"});
      }
    }
    await storage.dispose();
    await new Promise((resolveChild, reject) => {
      const child = spawn(process.execPath, ["--import", "tsx", self, "--resume", mode], {cwd: root, env: process.env, stdio: ["ignore", "pipe", "pipe"]});
      let stdout = "";
      let stderr = "";
      child.on("error", reject);
      child.on("exit", code => code === 0 ? resolveChild() : reject(new Error(`resume ${mode}: exit ${code}\n${stderr}\n${stdout}`)));
      child.stdout.on("data", data => {stdout += data;});
      child.stderr.on("data", data => {stderr += data;});
    });
    results.push(JSON.parse(await readFile(resolve(caseRoot(mode), "result.json"), "utf8")));
  }
  const summary = {node: process.version, seedPid: process.pid, method: "Actual resumeAgentSession in a separate Node child for each seeded JSONL storage; compliant synthetic handshake, no external effect", results};
  const summaryName = process.argv[2] === "--seed" ? "additional-summary.json" : "summary.json";
  await writeFile(resolve(output, summaryName), JSON.stringify(summary, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
}
