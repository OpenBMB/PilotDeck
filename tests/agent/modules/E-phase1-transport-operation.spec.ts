import assert from "node:assert/strict";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { getEventListeners } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import { AgentLoopSidecarServer, type SidecarExecutionFactory } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import type { ModuleExecuteRequest, ModuleMessage } from "../../../src/agent/modules/protocol.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { SessionAgentLoopOperationLedger } from "../../../src/agent/modules/transport/sessionOperationLedger.js";
import type { AgentLoopOperationIdentity } from "../../../src/agent/modules/transport/operationLedger.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

for (const state of ["terminal", "result_unknown", "incomplete"] as const) {
  test(`real TCP cold ${state} owner lookup never reexecutes under a new request and binding`, { timeout: 5000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-owner-"));
    let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
    let server: AgentLoopSidecarTcpServer | undefined;
    t.after(async () => {
      try { await server?.close(); }
      finally { try { await cold?.dispose(); } finally { await rm(root, { recursive: true, force: true }); } }
    });
    const storageOptions = { projectRoot: root, pilotHome: root, sessionId: "s" };
    const storage = createAgentProjectSessionStorage(storageOptions);
    const identity: AgentLoopOperationIdentity = {
      sessionId: "s", turnId: "t", runId: "r", operationId: "o", requestId: "old-request",
      binding: { moduleInstanceId: "old-sidecar", connectionGeneration: "old-connection" },
    };
    const original = new SessionAgentLoopOperationLedger({ sessionId: "s", transcript: storage.transcript });
    try {
      await original.start(identity);
      await original.accept({ ...identity, streamId: "original-stream" });
      if (state === "terminal") await original.terminal({
        ...identity, streamId: "original-stream", lastAppliedSequence: 2, outcome: "completed",
        ...completedResult(), result: { ...completedResult().result, type: "success", stopReason: "completed" },
      });
      if (state === "result_unknown") await original.resultUnknown({
        ...identity, streamId: "original-stream", lastAppliedSequence: 2, code: "TRANSPORT_INTERRUPTED",
      });
    } finally { await storage.dispose(); }
    const before = await readFile(storage.transcriptPath, "utf8");
    cold = createAgentProjectSessionStorage(storageOptions);
    const restored = await cold.restore();
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: "s", transcript: cold.transcript, restoredEntries: restored.entries });
    const lookups: AgentLoopOperationIdentity[] = [];
    const recover = ledger.recover.bind(ledger);
    t.mock.method(ledger, "recover", (input: AgentLoopOperationIdentity) => { lookups.push(structuredClone(input)); return recover(input); });
    const start = t.mock.method(ledger, "start", async () => { throw new Error("Recovered operation must not be started again"); });
    let executions = 0;
    server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(completedFactory(() => { executions += 1; })));
    const address = await server.listen({ port: 0 });
    const connect = createTcpAgentLoopSidecarConnectionFactory(address);
    const methods: string[] = [];
    let ids = 0;
    const factory = createAgentLoopSidecarRuntimeFactory({
      transportContext: { operationLedger: ledger },
      uuid: () => `new-${++ids}`,
      connect: async input => {
        const connection = await connect(input);
        return {
          send(message) { if (message.kind === "request") methods.push(message.method); return connection.send(message); },
          receive: () => connection.receive(),
          close: reason => connection.close?.(reason),
        };
      },
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      const session = createAgentSession({
        sessionId: "s",
        config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root,
          permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default", canPrompt: false }) },
        dependencies: {
          router: {} as never,
          ports: { model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
            tools: { list: () => [], executeAll: async () => [] } },
          tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never },
        },
        agentLoopFactory: factory,
      });
      try {
        const events: AgentEvent[] = [];
        const collect = async () => {
          for await (const event of session.submit({ type: "text", text: "check original owner" }, {
            turnId: "t", execution: { runId: "r", operationId: "o" },
          })) events.push(event);
        };
        if (state === "terminal") await collect();
        else await assert.rejects(collect(), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
        const terminals = events.filter(event => event.type === "turn_completed");
        if (state === "terminal") {
          assert.equal(terminals.length, 1);
          assert.deepEqual(terminals[0]!.result, completedResult().result);
        } else {
          assert.equal(terminals.length, 0);
        }
      } finally { await session.dispose(); }
    }
    assert.deepEqual(methods, ["hello", "capabilities", "hello", "capabilities"]);
    assert.equal(executions, 0);
    assert.equal(start.mock.callCount(), 0);
    assert.equal(lookups.length, 2);
    assert.notEqual(lookups[0]!.requestId, identity.requestId);
    assert.notEqual(lookups[1]!.requestId, lookups[0]!.requestId);
    for (const lookup of lookups) {
      assert.deepEqual([lookup.sessionId, lookup.turnId, lookup.runId, lookup.operationId], ["s", "t", "r", "o"]);
      assert.notEqual(lookup.binding.moduleInstanceId, identity.binding.moduleInstanceId);
    }
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  });
}

test("real TCP duplicate terminal operations never execute again with same or new request identity", async () => {
  let executions = 0;
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(completedFactory(() => { executions += 1; })));
  const address = await server.listen({ port: 0 });
  const connection = await createTcpAgentLoopSidecarConnectionFactory(address)({} as never);
  const messages = connection.receive()[Symbol.asyncIterator]();
  try {
    await connection.send(execute());
    let message: ModuleMessage;
    do { message = (await messages.next()).value as ModuleMessage; } while (message.kind !== "event" || !message.final);
    await new Promise<void>((resolve) => setImmediate(resolve));
    for (const request of [execute({ messageId: "duplicate" }), execute({ messageId: "new-attempt", requestId: "new-request" }), execute({ messageId: "wrong-run", runId: "other" })]) {
      await connection.send(request);
      const response = (await messages.next()).value as { ok: boolean; code: string };
      assert.equal(response.ok, false);
      assert.equal(response.code, request.runId === "r" ? "OPERATION_ALREADY_EXISTS" : "OPERATION_IDENTITY_MISMATCH");
    }
    assert.equal(executions, 1);
  } finally { await connection.close?.(); await server.close(); }
});

test("expired first attempt cannot be revived by a new deadline and request id", async () => {
  let executions = 0;
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  const serving = new AgentLoopSidecarServer(completedFactory(() => { executions += 1; })).serve(input, output);
  try {
    input.write(`${JSON.stringify(execute({ operationDeadline: "2000-01-01T00:00:00Z" }))}\n`);
    assert.equal(JSON.parse((await lines.next()).value!).code, "DEADLINE_EXCEEDED");
    input.write(`${JSON.stringify(execute({ requestId: "retry", operationDeadline: "2100-01-01T00:00:00Z" }))}\n`);
    assert.equal(JSON.parse((await lines.next()).value!).code, "OPERATION_ALREADY_EXISTS");
    assert.equal(executions, 0);
  } finally { input.end(); await serving; output.end(); }
});

test("non-resumable EOF cancels the original owner and drains its pending host call", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  let signal: AbortSignal | undefined;
  let drained = false;
  const sidecar = new AgentLoopSidecarServer(({ abortSignal, callModule }) => {
    signal = abortSignal;
    return {
      input: {} as never,
      loop: { async *run() {
        try {
          await callModule({ module: "model", runId: "r", operationId: "o", requestId: "host-call", payload: { operation: "prepare" } });
        } finally { drained = true; }
        throw new Error("unreachable");
      } } as never,
    };
  });
  const serving = sidecar.serve(input, output);
  input.write(`${JSON.stringify(execute())}\n`);
  assert.equal(JSON.parse((await lines.next()).value!).ok, true);
  assert.equal(JSON.parse((await lines.next()).value!).method, "module_call");
  input.end();
  await serving;
  assert.equal(signal?.aborted, true);
  assert.equal(drained, true);
  await sidecar.close();
  output.end();
});

test("accepted response write failure never starts the factory or retains active admission", async () => {
  const input = new PassThrough();
  let executions = 0;
  const output = new Writable({ write(_chunk, _encoding, callback) { callback(new Error("accepted write lost")); } });
  output.on("error", () => {});
  const sidecar = new AgentLoopSidecarServer(completedFactory(() => { executions += 1; }));
  const serving = sidecar.serve(input, output);
  input.write(`${JSON.stringify(execute())}\n`);
  await new Promise<void>((resolve) => setImmediate(resolve));
  input.end();
  await serving;
  assert.equal(executions, 0);
  const nextInput = new PassThrough();
  const nextOutput = new PassThrough();
  const lines = createInterface({ input: nextOutput })[Symbol.asyncIterator]();
  const checking = sidecar.serve(nextInput, nextOutput);
  nextInput.write(`${JSON.stringify({ kind: "request", method: "status", messageId: "status", requestId: "q" })}\n`);
  const status = JSON.parse((await lines.next()).value!);
  assert.equal(status.payload.state, "failed");
  assert.equal(status.payload.outcome, "failed");
  nextInput.end();
  await checking;
  nextOutput.end();
  await sidecar.close();
});

test("settled host module calls remove their original abort listeners", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  let signal: AbortSignal | undefined;
  const sidecar = new AgentLoopSidecarServer(({ abortSignal, callModule }) => {
    signal = abortSignal;
    return { input: {} as never, loop: { async *run() {
      for (let i = 0; i < 15; i += 1) {
        await callModule({ module: "model", runId: "r", operationId: "o", requestId: `host-${i}`, payload: { operation: "prepare" } });
        assert.equal(getEventListeners(abortSignal, "abort").length, 0);
      }
      return completedResult();
    } } as never };
  });
  const serving = sidecar.serve(input, output);
  try {
    input.write(`${JSON.stringify(execute())}\n`);
    assert.equal(JSON.parse((await lines.next()).value!).ok, true);
    for (let i = 0; i < 15; i += 1) {
      const call = JSON.parse((await lines.next()).value!);
      input.write(`${JSON.stringify({ kind: "response", messageId: `reply-${i}`, inReplyTo: call.messageId, ok: true, payload: {} })}\n`);
    }
    assert.equal(JSON.parse((await lines.next()).value!).outcome, "completed");
    assert.equal(getEventListeners(signal!, "abort").length, 0);
  } finally { input.end(); await serving; await sidecar.close(); output.end(); }
});

test("real TCP repeated close waits for the original execution cleanup and seals admission", async () => {
  let release!: () => void;
  const cleanupGate = new Promise<void>((resolve) => { release = resolve; });
  let cleanupStarted!: () => void;
  const cleaning = new Promise<void>((resolve) => { cleanupStarted = resolve; });
  let signal: AbortSignal | undefined;
  let drained = false;
  const sidecar = new AgentLoopSidecarServer(({ abortSignal, callModule }) => {
    signal = abortSignal;
    return { input: {} as never, loop: { async *run() {
      try {
        await callModule({ module: "permission", runId: "r", operationId: "o", requestId: "permission", payload: { operation: "decide" } });
      } finally { cleanupStarted(); await cleanupGate; drained = true; }
      throw new Error("unreachable");
    } } as never };
  });
  const server = new AgentLoopSidecarTcpServer(sidecar);
  const address = await server.listen({ port: 0 });
  const connection = await createTcpAgentLoopSidecarConnectionFactory(address)({} as never);
  const messages = connection.receive()[Symbol.asyncIterator]();
  try {
    await connection.send(execute());
    await messages.next();
    assert.equal(((await messages.next()).value as { method: string }).method, "module_call");
    const closing = server.close();
    assert.equal(server.close(), closing);
    let closed = false;
    void closing.then(() => { closed = true; });
    await cleaning;
    assert.equal(signal?.aborted, true);
    assert.equal(closed, false);
    assert.equal(drained, false);
    await assert.rejects(server.listen({ port: 0 }), /closed/);
    release();
    await closing;
    assert.equal(drained, true);
  } finally { release(); await connection.close?.(); await server.close(); }
});

test("terminal TTL releases all delivery state while bounded expired identities reject reexecution", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  let executions = 0;
  const sidecar = new AgentLoopSidecarServer(({ request }) => ({
    input: {} as never, loop: { async *run() {
      executions += 1;
      if (request.payload.outcome === "result_unknown") throw Object.assign(new Error("unknown fixture"), { code: "RESULT_UNKNOWN" });
      const result = completedResult();
      result.result.type = request.payload.outcome === "cancelled" ? "aborted" : request.payload.outcome === "failed" ? "error" : "success";
      return result;
    } } as never,
  }), { terminalRetentionMs: 20, maxOperations: 4, capabilities: {
    capabilitiesVersion: "1", runtimeObservation: 1,
    methods: [{ name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming" },
      { name: "cancel", enabled: true }, { name: "status", enabled: true }, { name: "resume", enabled: true }, { name: "ack", enabled: true }],
  } });
  const serving = sidecar.serve(input, output);
  const send = (value: unknown) => { input.write(`${JSON.stringify(value)}\n`); };
  const next = async (): Promise<any> => {
    let message;
    do { message = JSON.parse((await lines.next()).value!); } while (message.kind === "observation");
    return message;
  };
  const streams: string[] = [];
  try {
    send({ kind: "request", method: "hello", messageId: "hello", protocolVersion: "2.0", payload: { runtimeObservation: 1 } });
    await next();
    for (const outcome of ["completed", "failed", "cancelled", "result_unknown"]) {
      send(execute({ messageId: outcome, operationId: outcome, requestId: outcome, payload: { outcome } }));
      const accepted = await next();
      streams.push(accepted.streamId);
      assert.equal((await next()).outcome, outcome);
      send({ kind: "request", method: "ack", messageId: `ack-${outcome}`, streamId: accepted.streamId, lastAppliedSequence: 0 });
      assert.equal((await next()).ok, true);
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
    t.mock.timers.tick(21);
    for (const outcome of ["completed", "failed", "cancelled", "result_unknown"]) {
      send({ kind: "request", method: "status", messageId: `status-${outcome}`, requestId: outcome });
      assert.equal((await next()).code, "REQUEST_EXPIRED");
      send(execute({ messageId: `again-${outcome}`, operationId: outcome, requestId: `new-${outcome}` }));
      assert.equal((await next()).code, "OPERATION_EXPIRED");
    }
    for (const streamId of streams) {
      send({ kind: "request", method: "resume", messageId: `resume-${streamId}`, streamId,
        previousBinding: { moduleInstanceId: sidecar.moduleInstanceId, connectionGeneration: "retired" }, lastAppliedSequence: 0 });
      assert.equal((await next()).code, "CURSOR_EXPIRED");
    }
    send(execute({ operationId: "new-operation", requestId: "new-request" }));
    assert.equal((await next()).code, "OPERATION_CAPACITY_EXCEEDED");
    assert.equal(executions, 4);
    const retained = sidecar as unknown as Record<string, Map<unknown, unknown>>;
    for (const name of ["requestOperations", "streamConnections", "streamDeliveryChains", "observationReplays", "terminalTimers", "abortControllers"]) {
      assert.equal(retained[name]!.size, 0, name);
    }
    await sidecar.close();
    assert.equal(retained.operations!.size, 0);
    await assert.rejects(sidecar.serve(new PassThrough(), new PassThrough()), /closed/);
  } finally { input.end(); await serving; await sidecar.close(); output.end(); }
});

test("terminal retention starts at actual exit and ack or resume cannot extend it", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let executions = 0;
  const sidecar = new AgentLoopSidecarServer(() => ({
    input: {} as never, loop: { async *run() {
      executions += 1;
      await gate;
      return completedResult();
    } } as never,
  }), { terminalRetentionMs: 20, capabilities: {
    capabilitiesVersion: "1", methods: [
      { name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming" },
      { name: "status", enabled: true }, { name: "resume", enabled: true }, { name: "ack", enabled: true },
    ],
  } });
  const serving = sidecar.serve(input, output);
  const send = (value: unknown) => { input.write(`${JSON.stringify(value)}\n`); };
  const next = async () => JSON.parse((await lines.next()).value!);
  try {
    send({ kind: "request", method: "hello", messageId: "hello", protocolVersion: "2.0", payload: {} });
    const hello = await next();
    const binding = { moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration };
    send(execute());
    const accepted = await next();
    await new Promise<void>(resolve => setImmediate(resolve));
    t.mock.timers.tick(100);
    send({ kind: "request", method: "status", messageId: "active", requestId: "q" });
    const active = await next();
    assert.equal(active.ok, true);
    assert.equal(active.payload.state, "running");
    send(execute({ messageId: "duplicate", requestId: "retry" }));
    assert.equal((await next()).code, "OPERATION_ALREADY_ACTIVE");
    release();
    const terminal = await next();
    assert.equal(terminal.outcome, "completed");
    await new Promise<void>(resolve => setImmediate(resolve));
    t.mock.timers.tick(15);
    send({ kind: "request", method: "ack", messageId: "ack", streamId: accepted.streamId,
      lastAppliedSequence: terminal.sequence });
    assert.equal((await next()).ok, true);
    send({ kind: "request", method: "resume", messageId: "resume", streamId: accepted.streamId,
      previousBinding: binding, lastAppliedSequence: terminal.sequence });
    assert.equal((await next()).ok, true);
    send({ kind: "request", method: "status", messageId: "retained", requestId: "q" });
    assert.equal((await next()).payload.outcome, "completed");
    t.mock.timers.tick(6);
    send({ kind: "request", method: "status", messageId: "expired", requestId: "q" });
    assert.equal((await next()).code, "REQUEST_EXPIRED");
    send({ kind: "request", method: "resume", messageId: "expired-resume", streamId: accepted.streamId,
      previousBinding: binding, lastAppliedSequence: terminal.sequence });
    assert.equal((await next()).code, "CURSOR_EXPIRED");
    send(execute({ messageId: "expired-execute", requestId: "retry-again" }));
    assert.equal((await next()).code, "OPERATION_EXPIRED");
    assert.equal(executions, 1);
  } finally {
    release();
    input.end();
    await serving;
    await sidecar.close();
    output.end();
  }
});

function execute(changes: Partial<ModuleExecuteRequest> = {}): ModuleExecuteRequest {
  return { kind: "request", method: "execute", messageId: "execute", runId: "r", operationId: "o", requestId: "q",
    sessionId: "s", turnId: "t", payload: {}, ...changes };
}

function completedFactory(onRun: () => void): SidecarExecutionFactory {
  return () => ({
    input: {} as never,
    loop: { async *run() {
      onRun();
      return completedResult();
    } } as never,
  });
}

function completedResult() {
  return { result: { type: "success", sessionId: "s", turnId: "t", stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
    startedAt: "2026-10-19T00:00:00Z", completedAt: "2026-10-19T00:00:01Z" }, messages: [] };
}
