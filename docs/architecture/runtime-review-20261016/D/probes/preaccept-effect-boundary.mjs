import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/preaccept-effect-boundary");
const load = path => import(pathToFileURL(resolve(root, path)));
const { AgentLoopSidecarServer, AgentLoopSidecarTcpServer, createAgentLoopSidecarRuntimeFactory, createTcpAgentLoopSidecarConnectionFactory } = await load("src/agent/index.ts");
if (process.argv[2] === "--child") {
  const directory = process.argv[3];
  assert(directory.startsWith(output + "/"));
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(async input => {
    await writeFile(resolve(directory, "effect-counter.txt"), "1");
    process.send({ kind: "effect", pid: process.pid, operationId: input.request.operationId });
    throw new Error("D factory stopped after observed file effect");
  }));
  const address = await server.listen({ host: "127.0.0.1", port: 0 });
  process.send({ kind: "ready", pid: process.pid, address });
  process.on("SIGTERM", async () => { await server.close(); process.exit(0); });
} else {
  assert(!existsSync(output), "Preserve existing evidence.");
  await mkdir(output);
  const { createAgentSession } = await load("src/agent/session/createAgentSession.ts");
  const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
  const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
  const { createDefaultPermissionContext } = await load("src/permission/index.ts");
  const rows = [];
  for (const mode of ["before-send", "after-send-ack-lost", "accepted-hidden"]) {
    const directory = resolve(output, mode);
    await mkdir(directory);
    const lifecycle = [];
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, ["--import", "tsx", self, "--child", directory], { cwd: root, env, stdio: ["ignore", "ignore", "pipe", "ipc"] });
    const exit = new Promise(resolveExit => child.once("exit", (code, signal) => { lifecycle.push({ kind: "exit", pid: child.pid, code, signal }); resolveExit({ code, signal }); }));
    let resolveEffect;
    const effect = new Promise(resolveDone => { resolveEffect = resolveDone; });
    const ready = new Promise((resolveReady, reject) => {
      child.once("error", reject);
      child.on("message", message => { lifecycle.push(message); if (message.kind === "ready") resolveReady(message.address); if (message.kind === "effect") resolveEffect(); });
      exit.then(status => reject(new Error("Child exited before ready: " + JSON.stringify(status))));
    });
    let stderr = "";
    child.stderr.on("data", data => { stderr += data; });
    const watchdog = setTimeout(() => child.kill("SIGKILL"), 10000);
    const writer = new JsonlTranscriptWriter({ path: resolve(directory, "session.jsonl") });
    const wire = [];
    const events = [];
    let session;
    let callerError = null;
    try {
      const address = await ready;
      const tcp = createTcpAgentLoopSidecarConnectionFactory({ ...address, connectTimeoutMs: 1000 });
      const factory = createAgentLoopSidecarRuntimeFactory({ connect: async input => {
        const connection = await tcp(input);
        return {
          async send(message) {
            wire.push({ kind: "send-attempt", method: message.method });
            if (message.method === "execute" && mode === "before-send") throw new Error("D execute not sent");
            await connection.send(message);
            wire.push({ kind: "sent", method: message.method });
            if (message.method === "execute" && mode === "after-send-ack-lost") {
              await effect;
              await connection.close();
              throw new Error("D execute send completion lost after actual factory effect");
            }
          },
          async *receive() {
            for await (const message of connection.receive()) {
              if (mode === "accepted-hidden" && message.kind === "response" && message.streamId) {
                wire.push({ kind: "accepted-hidden", streamId: message.streamId });
                await effect;
                await connection.close();
                return;
              }
              wire.push({ kind: "delivered", messageKind: message.kind, streamId: message.streamId ?? null });
              yield message;
            }
          },
          close: reason => connection.close(reason),
        };
      } });
      session = createAgentSession({ sessionId: "preaccept-session", transcript: writer, agentLoopFactory: factory,
        config: { agentLoop: { preset: "legacy" }, provider: "host", model: "model", cwd: directory, permissionMode: "default",
          permissionContext: createDefaultPermissionContext({ cwd: directory, canPrompt: false }) },
        dependencies: { router: {}, ports: { model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} }, tools: { list: () => [], executeAll: async () => [] } },
          tools: { registry: { list: () => [] }, scheduler: { executeAll: async () => [] } } } });
      try { for await (const event of session.submit({ type: "text", text: "preaccept boundary" }, { turnId: "preaccept-turn" })) events.push(event); }
      catch (error) { callerError = { code: error.code ?? null, message: error.message }; }
    } finally {
      await session?.dispose();
      await writer.close();
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      await exit;
      clearTimeout(watchdog);
      await writeFile(resolve(directory, "child.stderr.log"), stderr);
    }
    const entries = (await readFile(resolve(directory, "session.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    const reopened = new JsonlTranscriptWriter({ path: resolve(directory, "session.jsonl") });
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: start.sessionId, transcript: reopened, restoredEntries: entries });
    const recovery = ledger.recover(start);
    const receipt = await reopened.queryCommitEntries("preaccept-turn:result");
    await reopened.close();
    const actualEffect = await readFile(resolve(directory, "effect-counter.txt"), "utf8").catch(() => "0");
    const row = { mode, hostPid: process.pid, childPid: child.pid, lifecycle, wire, callerError, actualEffect, recoveredState: recovery.state,
      acceptedEntries: entries.filter(entry => entry.type === "agent_loop_operation_accepted").length,
      operationTerminals: entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => entry.outcome),
      events, turnReceipts: receipt.map(entry => ({ entryId: entry.entryId, type: entry.result.type, runtimeCommit: entry.runtimeCommit })) };
    await writeFile(resolve(directory, "result.json"), JSON.stringify(row, null, 2) + "\n");
    rows.push(row);
    assert.equal(actualEffect, mode === "before-send" ? "0" : "1");
    assert.equal(recovery.state, "incomplete");
    assert.equal(row.acceptedEntries, 0);
    assert.equal(row.operationTerminals.length, 0);
    assert.equal(callerError, null);
    assert.equal(receipt.length, 1);
    assert.equal(receipt[0].result.type, "error");
    assert(lifecycle.some(event => event.kind === "exit" && event.code === 0));
  }
  const report = { node: process.version, pid: process.pid, method: "Independent production TCP server with D factory file effect; Host connection fault wrappers before send, after real send/effect, or accepted-response suppression; actual Session JSONL/ledger",
    limit: "Audit factory effect before real AgentLoop construction; no PermissionRuntime/ToolRuntime/provider-world/model or crash recovery acceptance", rows };
  await writeFile(resolve(output, "summary.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(rows.map(({ mode, childPid, actualEffect, recoveredState, acceptedEntries, operationTerminals, callerError }) => ({ mode, childPid, actualEffect, recoveredState, acceptedEntries, operationTerminals, callerError })), null, 2));
}
