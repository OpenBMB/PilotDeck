import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
import { ContextStore, type ContextOperation, type MutationAttribution } from "../../../src/agent/runtime/context/ContextStore.js";
import type { SidecarModuleCall } from "../../../src/agent/modules/transport/sidecarPorts.js";

test("cancel/reopen retains the original paired result and permits later reuse of the unchanged command identity", { timeout: 15000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "pilotdeck-b-cancel-facts-"));
  const path = join(directory, "session.jsonl");
  let sideEffect = 0, originalToolResults = 0, signalToolStarted!: () => void;
  const toolStarted = new Promise<void>(resolve => { signalToolStarted = resolve; });
  const canonical: Record<string, unknown>[] = [], calls: Array<{ module: string; operation: unknown; rejected?: string }> = [];
  const apply = ContextStore.prototype.apply;
  ContextStore.prototype.apply = function(operation: ContextOperation, attribution: MutationAttribution, revision: number) {
    canonical.push({ point: "context-before-apply", attribution, messages: this.messages(), operation: structuredClone(operation) });
    try {
      const receipt = apply.call(this, operation, attribution, revision);
      canonical.push({ point: "context-after-apply", attribution, messages: this.messages() });
      return receipt;
    } catch (error) {
      canonical.push({ point: "context-apply-rejected", attribution, messages: this.messages(), error: String(error) });
      throw error;
    }
  };
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(async factory => {
    const callModule = async (call: SidecarModuleCall) => {
      const row = { module: call.module, operation: call.payload.operation } as typeof calls[number];
      calls.push(row);
      try { return await factory.callModule(call); }
      catch (error) { row.rejected = error instanceof Error ? error.name : typeof error; throw error; }
    };
    const execution = await createSidecarExecution({ ...factory, callModule });
    const loop = execution.loop;
    const run = loop.run.bind(loop);
    loop.run = async function* (input) {
      canonical.push({ point: "sidecar-input", turnId: input.turn.turnId, messages: structuredClone(input.turn.messages) });
      const stream = run(input);
      try { return yield* stream; }
      finally { canonical.push({ point: "sidecar-finally", turnId: input.turn.turnId }); }
    };
    return execution;
  }));
  let session: ReturnType<typeof createAgentSession> | undefined;
  let writer = new JsonlTranscriptWriter({ path });
  try {
    const connect = createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 }));
    const loopFactory = createAgentLoopSidecarRuntimeFactory({ connect });
    const config = { provider: "p", model: "m", cwd: directory, permissionMode: "default" as const,
      agentLoop: { preset: "minimal" as const }, permissionContext: createDefaultPermissionContext({ cwd: directory, mode: "default" }) };
    let modelCalls = 0;
    const dependencies = { router: {} as never, ports: {
      model: { prepare: async ({ request }: { request: import("../../../src/model/index.js").CanonicalModelRequest }) => ({ request, provider: "p", model: "m" }),
        async *stream() {
          modelCalls++;
          if (modelCalls <= 2) {
            yield { type: "tool_call_end" as const, toolCall: { id: "command", name: "bash", input: { command: "fixture" } } };
            yield { type: "message_end" as const, finishReason: "tool_call" as const };
          } else {
            yield { type: "text_delta" as const, text: "RECOVERED_ONCE" };
            yield { type: "message_end" as const, finishReason: "stop" as const };
          }
        } },
      tools: { list: () => [], executeAll: async (_calls: unknown, _context: unknown, execution: { abortSignal?: AbortSignal }) => {
        sideEffect++; signalToolStarted();
        if (sideEffect > 1) return [{ type: "success" as const, toolCallId: "command", toolName: "bash", content: [], startedAt: "now", completedAt: "now" }];
        await new Promise<void>(resolve => {
          if (execution.abortSignal?.aborted) resolve();
          else execution.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
        });
        originalToolResults++;
        return [{ type: "error" as const, toolCallId: "command", toolName: "bash", error: { code: "tool_execution_failed" as const, message: "original tool cancelled after side effect" }, content: [], startedAt: "now", completedAt: "now" }];
      } },
    }, tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never } };
    session = createAgentSession({ sessionId: "s", config, dependencies, transcript: writer, agentLoopFactory: loopFactory, collectFileArtifacts: false });
    const events: unknown[] = [];
    const active = (async () => { for await (const event of session!.submit({ type: "text", text: "LONG" }, { turnId: "long", execution: { runId: "long-run", operationId: "long-op" } })) events.push(event); })();
    await toolStarted;
    session.abort("original fixture cancellation");
    await active;
    const afterCancel = session.snapshot().messages;
    await session.dispose(); session = undefined; await writer.close();
    const cancelled = await readTranscript(path);
    const replay = replayTranscriptEntries(cancelled.entries);
    canonical.push({ point: "after-cancel", messages: afterCancel }, { point: "cold-replay", messages: replay.messages });
    const store = new JsonlSessionEventStore({ path }); store.restore(cancelled.entries);
    writer = new JsonlTranscriptWriter({ path, eventStore: store });
    session = createAgentSession({ sessionId: "s", config, dependencies, transcript: writer,
      initialState: createAgentSessionStateFromReplay("s", replay), restoredEntries: cancelled.entries,
      agentLoopFactory: loopFactory, collectFileArtifacts: false });
    let recoveryError: unknown;
    try { for await (const event of session.submit({ type: "text", text: "RECOVER" }, { turnId: "recover", execution: { runId: "recover-run", operationId: "recover-op" } })) events.push(event); }
    catch (error) { recoveryError = error; }
    await session.dispose(); session = undefined; await writer.close();
    const afterRecovery = await readTranscript(path);
    const artifact = { directory, sideEffect, originalToolResults, modelCalls, canonical, calls, events, recoveryError: String(recoveryError),
      transcripts: { afterCancel: cancelled, coldReplay: replay, afterRecovery } };
    await writeFile(join(directory, "facts.json"), JSON.stringify(artifact, null, 2));
    const artifactDirectory = new URL("../../../docs/plan/phase-1/B-artifacts/cancel-recovery-fixed-facts/", import.meta.url);
    await mkdir(artifactDirectory, { recursive: true });
    await writeFile(new URL("facts.json", artifactDirectory), JSON.stringify(artifact, null, 2));
    assert.equal(recoveryError, undefined);
    assert.equal(sideEffect, 2, "one original execution and one new RECOVER execution, without replaying the cancelled tool");
    assert.equal(modelCalls, 3);
    assert.equal(replay.messages.flatMap(m => m.content).filter(b => b.type === "tool_call").length, 1);
    assert.equal(replay.messages.flatMap(m => m.content).filter(b => b.type === "tool_result").length, 1);
    const modelMessages = (messages: typeof afterCancel) => JSON.parse(JSON.stringify(messages.map(({ role, content }) => ({ role, content }))));
    assert.deepEqual(modelMessages(afterCancel), modelMessages(replay.messages));
    assert.equal(cancelled.entries.filter(e => e.type === "assistant_message").length, 1, "the cold projection consumes one original durable call");
    assert.equal(cancelled.entries.filter(e => e.type === "tool_result_message").length, 1);
    assert.equal(originalToolResults, 1);
    assert.equal(calls.filter(c => c.module === "turn" && c.operation === "persist_message" && c.rejected).length, 0);
    const recovered = replayTranscriptEntries(afterRecovery.entries);
    assert.equal(recovered.messages.flatMap(m => m.content).filter(b => b.type === "tool_call").length, 2);
    assert.equal(recovered.messages.flatMap(m => m.content).filter(b => b.type === "tool_result").length, 2);
    assert.ok(recovered.messages.flatMap(m => m.content).some(b => b.type === "text" && b.text === "RECOVERED_ONCE"));
  } finally { try { await session?.dispose(); await writer.close(); await server.close(); } finally { ContextStore.prototype.apply = apply; } }
});
