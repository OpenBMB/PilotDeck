import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createSidecarExecution } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";
import { createAgentSessionStateFromReplay } from "../../../src/agent/session/AgentSession.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { JsonlSessionEventStore } from "../../../src/session/events/JsonlSessionEventStore.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";
import { replayTranscriptEntries } from "../../../src/session/transcript/TranscriptReplay.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../../../src/model/index.js";
import type { SidecarModuleCall } from "../../../src/agent/modules/transport/sidecarPorts.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

function gate() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), open: () => resolve() };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("cancel drains the original TCP tool and result persistence before terminal; cold recovery retains paired facts", { timeout: 15_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "pilotdeck-e-cancel-drain-"));
  const path = join(directory, "session.jsonl");
  const started = gate(), cancelled = gate(), toolDrain = gate(), persistStarted = gate(), persistence = gate();
  let counter = 0, returnedResults = 0, modelCalls = 0, finished = false;
  const inputs: Array<{ turnId: string; messages: CanonicalMessage[] }> = [];
  const calls: Array<{ module: string; operation: unknown; rejected?: string }> = [];
  let rejectedNewWork = 0;
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(async factory => {
    const execution = await createSidecarExecution({ ...factory, callModule: async (call: SidecarModuleCall) => {
      const row = { module: call.module, operation: call.payload.operation } as typeof calls[number];
      calls.push(row);
      try {
        const response = await factory.callModule(call);
        if (call.module === "capability" && call.payload.operation === "execute_batch" && factory.abortSignal.aborted) {
          for (const forbidden of [
            { module: "model", payload: { operation: "prepare" } },
            { module: "capability", payload: { operation: "execute_batch", calls: [] } },
            { module: "turn", payload: { operation: "persist_message", message: { role: "user", content: [{ type: "text", text: "new business" }] } } },
          ] satisfies Array<Pick<SidecarModuleCall, "module" | "payload">>) {
            await assert.rejects(factory.callModule({ ...call, ...forbidden, requestId: "after-cancel" }));
            rejectedNewWork++;
          }
        }
        return response;
      }
      catch (error) { row.rejected = String(error); throw error; }
    } });
    inputs.push({ turnId: execution.input.turn.turnId, messages: structuredClone(execution.input.turn.messages) });
    return execution;
  }));
  let session: ReturnType<typeof createAgentSession> | undefined;
  let writer = new JsonlTranscriptWriter({ path });
  const record = writer.recordDurableMessage.bind(writer);
  writer.recordDurableMessage = async (sessionId, turnId, message) => {
    if (message.content.some(block => block.type === "tool_result")) {
      persistStarted.open();
      await persistence.promise;
    }
    await record(sessionId, turnId, message);
  };
  try {
    const connect = createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 }));
    const loopFactory = createAgentLoopSidecarRuntimeFactory({ connect });
    const config = { provider: "p", model: "m", cwd: directory, permissionMode: "default" as const,
      agentLoop: { preset: "minimal" as const }, permissionContext: createDefaultPermissionContext({ cwd: directory, mode: "default" }) };
    const dependencies = { router: {} as never, ports: {
      model: { prepare: async ({ request }: { request: CanonicalModelRequest }) => ({ request, provider: "p", model: "m" }),
        async *stream() {
          modelCalls++;
          if (modelCalls === 1) yield { type: "tool_call_end" as const, toolCall: { id: "command", name: "bash", input: { command: "fixture" } } };
          else yield { type: "text_delta" as const, text: "recovered" };
          yield { type: "message_end" as const, finishReason: modelCalls === 1 ? "tool_call" as const : "stop" as const };
        } },
      tools: { list: () => [], executeAll: async (_calls: unknown, _context: unknown, execution: { abortSignal?: AbortSignal }) => {
        counter++; started.open();
        if (!execution.abortSignal?.aborted) await new Promise<void>(resolve => execution.abortSignal?.addEventListener("abort", () => resolve(), { once: true }));
        cancelled.open(); await toolDrain.promise;
        returnedResults++;
        return [{ type: "error" as const, toolCallId: "command", toolName: "bash", error: { code: "tool_execution_failed" as const,
          message: "original tool cancelled after side effect" }, content: [], startedAt: "now", completedAt: "now" }];
      } },
    }, tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } };
    session = createAgentSession({ sessionId: "s", config, dependencies, transcript: writer, agentLoopFactory: loopFactory, collectFileArtifacts: false });
    const active = (async () => { for await (const _event of session!.submit({ type: "text", text: "LONG" },
      { turnId: "long", execution: { runId: "long-run", operationId: "long-op" } })) {} })().finally(() => { finished = true; });
    await started.promise;
    const beforeCancel = await readTranscript(path);
    session.abort("original fixture cancellation");
    await cancelled.promise; await tick();
    assert.equal(finished, false); assert.equal(counter, 1); assert.equal(returnedResults, 0);
    assert.equal((await readTranscript(path)).entries.some(e => e.type === "agent_loop_operation_terminal"), false);
    toolDrain.open(); await persistStarted.promise; await tick();
    assert.equal(finished, false, "original result persistence remains a completion barrier");
    assert.equal(returnedResults, 1);
    assert.equal((await readTranscript(path)).entries.some(e => e.type === "agent_loop_operation_terminal"), false);
    persistence.open(); await active;
    const afterCancel = session.snapshot().messages;
    await session.dispose(); session = undefined; await writer.close();
    const cancelledTranscript = await readTranscript(path);
    const replay = replayTranscriptEntries(cancelledTranscript.entries);
    const blocks = (messages: CanonicalMessage[]) => messages.flatMap(message => message.content);
    for (const messages of [afterCancel, replay.messages]) {
      assert.equal(blocks(messages).filter(block => block.type === "tool_call").length, 1);
      assert.equal(blocks(messages).filter(block => block.type === "tool_result").length, 1);
      assert.match(JSON.stringify(messages), /original tool cancelled after side effect/);
    }
    const resultIndex = cancelledTranscript.entries.findIndex(e => e.type === "tool_result_message");
    const terminalIndex = cancelledTranscript.entries.findIndex(e => e.type === "agent_loop_operation_terminal");
    assert.ok(resultIndex >= 0 && terminalIndex > resultIndex);
    assert.equal(cancelledTranscript.entries.filter(e => e.type === "agent_loop_operation_terminal").length, 1);
    const store = new JsonlSessionEventStore({ path }); store.restore(cancelledTranscript.entries);
    writer = new JsonlTranscriptWriter({ path, eventStore: store });
    session = createAgentSession({ sessionId: "s", config, dependencies, transcript: writer,
      initialState: createAgentSessionStateFromReplay("s", replay), restoredEntries: cancelledTranscript.entries,
      agentLoopFactory: loopFactory, collectFileArtifacts: false });
    for await (const _event of session.submit({ type: "text", text: "RECOVER" },
      { turnId: "recover", execution: { runId: "recover-run", operationId: "recover-op" } })) {}
    assert.equal(counter, 1); assert.equal(returnedResults, 1); assert.equal(modelCalls, 2);
    assert.equal(rejectedNewWork, 3);
    assert.equal(blocks(inputs[1]!.messages).filter(block => block.type === "tool_result").length, 1);
    assert.equal(calls.some(call => call.module === "turn" && call.operation === "persist_message" && call.rejected), false);
    await session.dispose(); session = undefined; await writer.close();
    const facts = { directory, counter, returnedResults, modelCalls, rejectedNewWork, inputs, calls, beforeCancel, afterCancel,
      cancelledTranscript, coldReplay: replay, afterRecovery: await readTranscript(path) };
    await writeFile(join(directory, "facts.json"), JSON.stringify(facts, null, 2));
    const artifacts = new URL("../../../docs/plan/phase-1/E-artifacts/cancel-tool-drain/", import.meta.url);
    await mkdir(artifacts, { recursive: true }); await writeFile(new URL("facts.json", artifacts), JSON.stringify(facts, null, 2));
  } finally {
    toolDrain.open(); persistence.open();
    await session?.dispose(); await writer.close(); await server.close();
  }
});

test("disconnected admitted tool reply remains unknown and is not replaced with a cancellation result", { timeout: 5_000 }, async () => {
  const input = new PassThrough(), output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  const server = new AgentLoopSidecarServer(({ callModule }) => ({ input: {} as never, loop: { async *run() {
    await callModule({ module: "capability", runId: "r", operationId: "o", requestId: "tool",
      payload: { operation: "execute_batch", calls: [{ toolCallId: "command", name: "bash", arguments: {} }] } });
    throw new Error("Unconfirmed tool must not complete");
  } } as never }));
  const serving = server.serve(input, output);
  try {
    input.write(JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "r", operationId: "o", requestId: "request", payload: {} }) + "\n");
    assert.equal(JSON.parse((await lines.next()).value!).ok, true);
    assert.equal(JSON.parse((await lines.next()).value!).module, "capability");
    input.end(); await serving;
    const statusInput = new PassThrough(), statusOutput = new PassThrough();
    const statusLines = createInterface({ input: statusOutput })[Symbol.asyncIterator]();
    const statusServing = server.serve(statusInput, statusOutput);
    statusInput.write(JSON.stringify({ kind: "request", messageId: "status", method: "status", requestId: "request" }) + "\n");
    const status = JSON.parse((await statusLines.next()).value!);
    assert.equal(status.ok, true);
    assert.equal(status.payload.outcome, "result_unknown");
    statusInput.end(); await statusServing; statusOutput.end();
  } finally { input.end(); await server.close(); output.end(); }
});

test("cancelled result persistence refusal cannot become a confirmed cancelled terminal", { timeout: 5_000 }, async () => {
  const input = new PassThrough(), output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  const server = new AgentLoopSidecarServer(({ callModule }) => ({ input: {} as never, loop: { async *run() {
    await callModule({ module: "capability", runId: "r", operationId: "o", requestId: "tool",
      payload: { operation: "execute_batch", calls: [{ toolCallId: "command", name: "bash", arguments: {} }] } });
    await callModule({ module: "turn", runId: "r", operationId: "o", requestId: "persist",
      payload: { operation: "persist_message", message: { role: "user", content: [{ type: "tool_result", toolCallId: "command", content: [] }] } } });
    throw new Error("Refused persistence must not complete");
  } } as never }));
  const serving = server.serve(input, output);
  try {
    const send = (message: unknown) => input.write(JSON.stringify(message) + "\n");
    send({ kind: "request", messageId: "execute", method: "execute", runId: "r", operationId: "o", requestId: "request", payload: {} });
    assert.equal(JSON.parse((await lines.next()).value!).ok, true);
    const tool = JSON.parse((await lines.next()).value!);
    send({ kind: "request", messageId: "cancel", method: "cancel", runId: "r", operationId: "o", requestId: "request", reason: "fixture cancellation" });
    assert.equal(JSON.parse((await lines.next()).value!).payload.cancelled, true);
    send({ kind: "response", messageId: "tool-response", inReplyTo: tool.messageId, ok: true,
      payload: { results: [{ toolCallId: "command", type: "error" }] } });
    const persist = JSON.parse((await lines.next()).value!);
    assert.equal(persist.payload.operation, "persist_message");
    send({ kind: "response", messageId: "persist-response", inReplyTo: persist.messageId, ok: false, error: { message: "original writer unavailable" } });
    const final = JSON.parse((await lines.next()).value!);
    assert.equal(final.outcome, "result_unknown");
    assert.equal(final.code, "RESULT_UNKNOWN");
    assert.equal(final.error.message, "original writer unavailable");
  } finally { input.end(); await serving; await server.close(); output.end(); }
});
