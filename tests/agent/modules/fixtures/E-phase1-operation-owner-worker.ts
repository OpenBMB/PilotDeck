import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.js";
import { SessionAgentLoopOperationLedger } from "../../../../src/agent/modules/transport/sessionOperationLedger.js";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createAgentSession } from "../../../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../../../src/permission/index.js";
import type { AgentLoopOperationIdentity } from "../../../../src/agent/modules/transport/operationLedger.js";
import type { AgentTurnResult } from "../../../../src/agent/protocol/result.js";

const [root, phase, state] = process.argv.slice(2);
if (!root || !["write", "recover"].includes(phase!) || !["terminal", "result_unknown", "incomplete"].includes(state!)) {
  throw new Error("Invalid operation recovery fixture arguments");
}
const identity: AgentLoopOperationIdentity = { sessionId: "s", turnId: "t", runId: "r", operationId: "o",
  requestId: "original-request", binding: { moduleInstanceId: "original-server", connectionGeneration: "original-generation" } };
const result: AgentTurnResult = { type: "success", sessionId: "s", turnId: "t", stopReason: "completed", usage: {},
  permissionDenials: [], turns: 1, startedAt: "2026-10-20T00:00:00Z", completedAt: "2026-10-20T00:00:01Z" };

async function main() {
  const storage = createAgentProjectSessionStorage({ projectRoot: root!, pilotHome: root!, sessionId: "s" });
  let server: AgentLoopSidecarTcpServer | undefined;
  try {
    const restored = await storage.restore();
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: "s", transcript: storage.transcript, restoredEntries: restored.entries });
    if (phase === "write") {
      await ledger.start(identity);
      await ledger.accept({ ...identity, streamId: "original-stream" });
      if (state === "terminal") await ledger.terminal({ ...identity, streamId: "original-stream", lastAppliedSequence: 2,
        outcome: "completed", result, messages: [] });
      if (state === "result_unknown") await ledger.resultUnknown({ ...identity, streamId: "original-stream", lastAppliedSequence: 2,
        code: "TRANSPORT_INTERRUPTED" });
      await storage.dispose();
      process.send?.({ phase, state, pid: process.pid, transcriptPath: storage.transcriptPath,
        entries: (await readFile(storage.transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line)) });
      return;
    }
    const before = await readFile(storage.transcriptPath, "utf8");
    const lookups: AgentLoopOperationIdentity[] = [];
    const recover = ledger.recover.bind(ledger);
    ledger.recover = input => { lookups.push(structuredClone(input)); return recover(input); };
    let starts = 0, executions = 0, modelSends = 0;
    ledger.start = async () => { starts++; throw new Error("Recovered operation cannot start again"); };
    server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(() => {
      executions++;
      throw new Error("Recovered operation cannot reach the new server factory");
    }));
    const address = await server.listen({ port: 0 });
    const connect = createTcpAgentLoopSidecarConnectionFactory(address);
    const methods: string[] = [];
    let ids = 0;
    const factory = createAgentLoopSidecarRuntimeFactory({ transportContext: { operationLedger: ledger }, uuid: () => `successor-${process.pid}-${++ids}`,
      connect: async input => {
        const connection = await connect(input);
        return { send(message) { if (message.kind === "request") methods.push(message.method); return connection.send(message); },
          receive: () => connection.receive(), close: reason => connection.close?.(reason) };
      } });
    const terminals: AgentTurnResult[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const session = createAgentSession({ sessionId: "s", config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root!,
        permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: root!, mode: "default", canPrompt: false }) },
      dependencies: { router: {} as never,
        ports: { model: { async prepare({ request }) { modelSends++; return { request, provider: request.provider, model: request.model }; }, async *stream() { modelSends++; } },
          tools: { list: () => [], executeAll: async () => [] } },
        tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never } }, agentLoopFactory: factory });
      try {
        const consume = async () => {
          for await (const event of session.submit({ type: "text", text: "recover original operation" }, {
            turnId: "t", execution: { runId: "r", operationId: "o" },
          })) if (event.type === "turn_completed") terminals.push(event.result);
        };
        if (state === "terminal") await consume();
        else await assert.rejects(consume(), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
      } finally { await session.dispose(); }
    }
    assert.deepEqual(methods, ["hello", "capabilities", "hello", "capabilities"]);
    assert.deepEqual([starts, executions, modelSends], [0, 0, 0]);
    assert.equal(lookups.length, 2);
    assert.notEqual(lookups[0]!.requestId, lookups[1]!.requestId);
    for (const lookup of lookups) {
      assert.deepEqual([lookup.sessionId, lookup.turnId, lookup.runId, lookup.operationId], ["s", "t", "r", "o"]);
      assert.notEqual(lookup.requestId, identity.requestId);
      assert.notDeepEqual(lookup.binding, identity.binding);
    }
    assert.deepEqual(terminals, state === "terminal" ? [result, result] : []);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
    await server.close();
    await storage.dispose();
    process.send?.({ phase, state, pid: process.pid, address, lookups, methods, starts, executions, modelSends, terminals,
      entries: restored.entries });
  } finally { await server?.close(); await storage.dispose(); }
}

void main().then(() => { process.disconnect?.(); }, error => {
  process.send?.({ phase, state, pid: process.pid, error: error instanceof Error ? error.stack : String(error) });
  process.exitCode = 1;
  process.disconnect?.();
});
