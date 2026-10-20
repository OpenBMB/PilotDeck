import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/unknown-jsonl-observation");
await mkdir(output, { recursive: true });
const fixture = resolve(root, "tests/agent/modules/D-sidecar-unknown-failures.spec.ts");
const ledgerModule = await import(pathToFileURL(resolve(root, "src/agent/modules/transport/sessionOperationLedger.ts")));
const writerModule = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
const { SessionAgentLoopOperationLedger } = ledgerModule;
const { JsonlTranscriptWriter } = writerModule;
const { createTcpAgentLoopSidecarConnectionFactory } = await import(pathToFileURL(resolve(root, "src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts")));
const tasks = [];
const rows = [];
async function createAbruptTcpPeer(resume) {
  const wire = [];
  const server = createServer(socket => {
    const lines = createInterface({input: socket, crlfDelay: Infinity});
    lines.on("line", line => {
      const message = JSON.parse(line);
      wire.push({kind: message.kind, method: message.method});
      if (message.kind !== "request") return;
      if (message.method === "hello" || message.method === "capabilities") {
        socket.write(JSON.stringify({
          kind: "response", messageId: `response-${message.method}`, inReplyTo: message.messageId,
          ok: true, protocolVersion: "2.0", moduleId: "D-sidecar", moduleInstanceId: "D-instance",
          connectionGeneration: "D-connection", capabilitiesVersion: "1",
          payload: message.method === "hello" ? {} : {
            capabilitiesVersion: "1", agentLoopPlugins: 2,
            methods: [
              {name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming"},
              {name: "resume", enabled: true},
              ...(resume ? [{name: "ack", enabled: true}] : []),
            ],
          },
        }) + "\n");
      } else if (message.method === "execute") {
        server.close();
        socket.end(JSON.stringify({
          kind: "response", messageId: "accepted", inReplyTo: message.messageId,
          requestId: message.requestId, ok: true, streamId: "D-stream", cursor: 0,
        }) + "\n");
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const connect = createTcpAgentLoopSidecarConnectionFactory({host: "127.0.0.1", port: address.port, connectTimeoutMs: 1000});
  return {connect, wire};
}
globalThis.__dJsonlAudit = { tasks, rows, output, readFile, resolve, JsonlTranscriptWriter, SessionAgentLoopOperationLedger, createAbruptTcpPeer };

let source = await readFile(fixture, "utf8");
assert(source.includes('import test from "node:test";'));
source = source.replace('import test from "node:test";', `
const audit = (globalThis as any).__dJsonlAudit;
const test = (name: string, run: () => Promise<void>) => audit.tasks.push({name, run});`);
const modesStart = source.indexOf("const failureModes = [");
const modesEnd = source.indexOf("] as const;", modesStart);
assert(modesStart >= 0 && modesEnd > modesStart);
source = source.slice(0, modesStart) + `const failureModes = [
  "reconciliation failed", "unknown write failed", "terminal write failed",
  "accepted unresolved EOF",
  "accepted unresolved event",
  "accepted TCP EOF", "accepted TCP reconnect unavailable",
] as const;` + source.slice(modesEnd + "] as const;".length);
source = source.replace("const transcript = new InMemoryTranscriptWriter();", `
const path = audit.resolve(audit.output, mode.replaceAll(" ", "-") + ".jsonl");
await import("node:fs/promises").then(fs => fs.writeFile(path, ""));
const transcript = new audit.JsonlTranscriptWriter({path});
const calls: string[] = [];
const callErrors: {method: string; message: string; code: string | null}[] = [];
let rejectedWrites = 0;
const tcpPeer = mode.startsWith("accepted TCP") ? await audit.createAbruptTcpPeer(mode === "accepted TCP reconnect unavailable") : undefined;
const originalRecord = transcript.recordSessionEvent.bind(transcript);
transcript.recordSessionEvent = async (sessionId: string, turnId: string, event: any) => {
  if (event.type === "agent_loop_operation_terminal" && (
    (mode === "unknown write failed" && event.outcome === "result_unknown") ||
    (mode === "terminal write failed" && event.outcome !== "result_unknown")
  )) {
    rejectedWrites++;
    throw new Error(mode);
  }
  return originalRecord(sessionId, turnId, event);
};`);
const ledgerStart = source.indexOf("    const ledger: AgentLoopOperationLedger = {");
const ledgerEnd = source.indexOf("    const factory =", ledgerStart);
assert(ledgerStart >= 0 && ledgerEnd > ledgerStart);
source = source.slice(0, ledgerStart) + `
    const durableLedger = new audit.SessionAgentLoopOperationLedger({sessionId: "D-session", transcript});
    const ledger: AgentLoopOperationLedger = Object.fromEntries(
      ["recover", "start", "accept", "terminal", "resultUnknown", "reconcile"].map(method => [
        method, (...args: any[]) => {
          calls.push(method);
          const fail = (error: any) => {
            callErrors.push({method, message: error.message, code: error.code ?? null});
            throw error;
          };
          try {
            if (method === "reconcile" && mode === "reconciliation failed") throw new Error("status unavailable");
            const result = (durableLedger as any)[method](...args);
            return result?.then ? result.catch(fail) : result;
          } catch (error) { return fail(error); }
        },
      ]),
    ) as any;
` + source.slice(ledgerEnd);
const assertionStart = source.indexOf("    const events = [];");
const assertionEnd = source.indexOf("  });", assertionStart);
assert(assertionStart >= 0 && assertionEnd > assertionStart);
source = source.slice(0, assertionStart) + `
    const events: any[] = [];
    let callerError: any = null;
    try {
      for await (const event of session.submit({type: "text", text: "run"}, {turnId: "D-turn"})) events.push(event);
    } catch (error) {
      callerError = {code: (error as any).code ?? null, message: (error as Error).message};
    }
    const turnReceipts = await transcript.queryCommitEntries("D-turn:result");
    const entries = (await audit.readFile(path, "utf8")).split("\\n").filter(Boolean).map((line: string) => JSON.parse(line));
    const started = entries.find((entry: any) => entry.type === "agent_loop_operation_started");
    const identity = {
      runId: started.runId, operationId: started.operationId, requestId: started.requestId,
      sessionId: started.sessionId, turnId: started.turnId, binding: started.binding,
      ...(started.idempotencyKey ? {idempotencyKey: started.idempotencyKey} : {}),
    };
    const before = durableLedger.recover(identity);
    const operationReceipts = await transcript.queryCommitEntries(identity.operationId);
    await session.dispose();
    await transcript.close();
    const reopened = new audit.JsonlTranscriptWriter({path});
    const restoredEntries = (await audit.readFile(path, "utf8")).split("\\n").filter(Boolean).map((line: string) => JSON.parse(line));
    const restoredLedger = new audit.SessionAgentLoopOperationLedger({sessionId: "D-session", transcript: reopened, restoredEntries});
    const after = restoredLedger.recover(identity);
    const reopenedReceiptEntries = await reopened.queryCommitEntries("D-turn:result");
    await reopened.close();
    audit.rows.push({
      mode, executeCalls: tcpPeer ? tcpPeer.wire.filter((m: any) => m.method === "execute").length : executeCalls,
      wire: tcpPeer?.wire, calls, callErrors, rejectedWrites, callerError,
      turnCompleted: events.filter(e => e.type === "turn_completed").map(e => ({type: e.result?.type, errors: e.result?.errors})),
      ledgerTerminals: entries.filter((e: any) => e.type === "agent_loop_operation_terminal").map((e: any) => ({outcome: e.outcome, code: e.code, hasRuntimeCommit: !!e.runtimeCommit})),
      recoveryBeforeClose: before?.state, recoveryAfterReopen: after?.state,
      turnResults: entries.filter((e: any) => e.type === "turn_result").map((e: any) => ({type: e.result.type, runtimeCommit: e.runtimeCommit})),
      turnReceiptTypes: turnReceipts.map((e: any) => e.type),
      reopenedTurnReceiptTypes: reopenedReceiptEntries.map((e: any) => e.type),
      operationReceiptTypes: operationReceipts.map((e: any) => e.type),
      jsonl: path,
    });
` + source.slice(assertionEnd);
source = source.replace("      connect() {", "      connect(input) {\n        if (tcpPeer) return tcpPeer.connect(input);");
source = source.replace(
  'if (mode === "unknown write failed" || mode === "terminal write failed") {',
  'if (mode === "unknown write failed" || mode === "terminal write failed" || mode === "accepted unresolved event") {',
);
source = source.replace(/from "(\.\.[^"]+)"/g, (_, relative) => {
  const target = resolve(dirname(fixture), relative.replace(/\.js$/, ".ts"));
  return `from ${JSON.stringify(pathToFileURL(target).href)}`;
});
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
assert.equal(tasks.length, 7);
for (const task of tasks) await task.run();
const result = {
  node: process.version,
  method: "Original synthetic connection plus abrupt loopback TCP peer using production TCP client; real SessionAgentLoopOperationLedger and JSONL writer; pre-append fault injection; ledger reconstruction from file, not process restart",
  rows,
};
await writeFile(resolve(output, "summary.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
delete globalThis.__dJsonlAudit;
