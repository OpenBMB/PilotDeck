import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough } from "node:stream";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoopSidecarServer, createAgentLoopSidecarRuntimeFactory, createSidecarModuleComposition } from "../../../src/agent/index.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { LoopPluginState } from "../../../src/agent/loop/plugins/protocol.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { readLoopPluginStateHistory } from "../../../src/session/plugins/LoopPluginStateHistory.js";
import { TurnRunner } from "../../../src/agent/turn/TurnRunner.js";

for (const mode of ["success", "error", "aborted"] as const) {
test(`sidecar ${mode} terminal preserves prior state unless a successful explicit snapshot replaces it`, { timeout: 15000 }, async () => {
  const requests: LoopPluginState[] = [];
  let turn = 0;
  const state: LoopPluginState = { counter: { version: 1, value: { count: 7 } } };
  const runner = createAgentLoopSidecarRuntimeFactory({
    connect() {
      const replies: unknown[] = [];
      let wake: (() => void) | undefined;
      let ended = false;
      const push = (value: unknown) => { replies.push(value); wake?.(); };
      const capabilities = { capabilitiesVersion: "1", agentLoopPlugins: 2,
        methods: [{ name: "execute", enabled: true, profiles: ["streaming"] }] };
      return {
        send(message) {
          const request = message as unknown as Record<string, any>;
          if (request.method === "hello" || request.method === "capabilities") {
            push({ kind: "response", messageId: `response-${request.method}`, inReplyTo: request.messageId,
              ok: true, protocolVersion: "2.0", moduleId: "fixture", moduleInstanceId: "fixture-instance",
              connectionGeneration: "fixture-connection", capabilitiesVersion: "1",
              payload: request.method === "capabilities" ? capabilities : {} });
          } else if (request.method === "execute") {
            requests.push(structuredClone(request.payload.pluginState));
            const index = turn++;
            push({ kind: "response", messageId: `accepted-${index}`, inReplyTo: request.messageId,
              requestId: request.requestId, ok: true, streamId: `stream-${index}`,
              protocolVersion: "2.0", moduleId: "fixture", moduleInstanceId: "fixture-instance",
              connectionGeneration: "fixture-connection", capabilitiesVersion: "1" });
            const resultType = index === 1 ? mode : "success";
            push({ kind: "event", eventType: resultType === "error" ? "agent.execute.failed" : resultType === "aborted" ? "agent.execute.cancelled" : "agent.execute.completed", streamId: `stream-${index}`,
              sequence: 0, runId: request.runId, operationId: request.operationId, requestId: request.requestId,
              final: true, outcome: resultType === "error" ? "failed" : resultType === "aborted" ? "cancelled" : "completed", payload: {
                result: { type: resultType, sessionId: "source", turnId: `turn-${index}`, stopReason: resultType === "aborted" ? "aborted_streaming" : resultType === "error" ? "error" : "completed",
                  ...(resultType === "error" ? { error: { code: "fixture", message: "failed" } } : {}),
                  usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-20T00:00:00.000Z",
                  completedAt: "2026-10-20T00:00:00.001Z" }, messages: [],
                ...(index === 0 ? { pluginState: state } : index === 2 || (index === 1 && mode !== "success") ? { pluginState: {} } : {}),
                ...(index === 2 || (index === 1 && mode !== "success") ? { pluginStateCandidate: {} } : {}),
              } });
            ended = true;
          }
        },
        async *receive() {
          while (true) {
            if (replies.length) yield replies.shift();
            else if (ended) return;
            else await new Promise<void>(resolve => { wake = resolve; });
          }
        },
        close() { ended = true; wake?.(); },
      };
    },
  })({
    config: { agentLoop: { preset: "minimal" }, provider: "fixture", model: "fixture", cwd: "/workspace",
      permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) },
    sidecarModules: createSidecarModuleComposition({
      model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }),
  });
  for (let index = 0; index < 4; index++) {
    const iterator = runner.run({ turn: { sessionId: "source", turnId: `turn-${index}`, messages: [] } });
    let next = await iterator.next();
    while (!next.done) next = await iterator.next();
    assert.equal(next.value.result.type, index === 1 ? mode : "success");
    if (index === 2) assert.deepEqual(next.value.pluginStateCandidate, {});
    else assert.equal("pluginStateCandidate" in next.value, false);
  }
  assert.deepEqual(requests, [{}, state, state, {}]);
});
}

for (const fresh of [false, true]) {
test(`real Loop and sidecar ${fresh ? "forward a fresh candidate" : "preserve business success without a candidate when snapshot throws"}`, { timeout: 15000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "E-phase3-candidate-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "source" });
  const restored: LoopPluginState = { counter: { version: 1, value: 7 } };
  let received: unknown;
  let serving: Promise<void> | undefined;
  let snapshots = 0;
  const server = new AgentLoopSidecarServer(({ request }) => {
    received = request.payload.pluginState;
    const config = { provider: "fixture", model: "fixture", cwd: "/workspace", permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }),
      agentLoop: { plugins: [{ id: "counter" }] } };
    return {
      input: { turn: { sessionId: "source", turnId: "turn", messages: [] } },
      loop: new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
        model: { async prepare({ request }) { return { request, provider: "fixture", model: "fixture" }; },
          async *stream() { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
        toolExecution: { list: () => [], executeAll: async () => assert.fail("no tool execution expected") },
      }, context: { async prepareForModel(value) { return { messages: value.messages, tools: value.tools,
        systemPromptParts: [], diagnostics: [], boundaries: [] }; } } }), [
        { id: "counter", apiVersion: 2, state: { version: 1 }, create: () => ({ snapshot() {
          snapshots++;
          if (!fresh) throw new Error("snapshot failed after business success");
          return { version: 1, value: 8 };
        } }) },
      ], structuredClone(restored)),
    };
  });
  const runner = createAgentLoopSidecarRuntimeFactory({ connect() {
    const input = new PassThrough();
    const output = new PassThrough();
    const replies: unknown[] = [];
    let wake: (() => void) | undefined;
    let ended = false;
    let buffered = "";
    output.on("data", (chunk: Buffer) => {
      buffered += chunk.toString("utf8");
      const lines = buffered.split("\n");
      buffered = lines.pop()!;
      for (const line of lines) if (line) replies.push(JSON.parse(line));
      wake?.();
    });
    serving = server.serve(input, output).finally(() => { ended = true; wake?.(); });
    return { send(message) { input.write(`${JSON.stringify(message)}\n`); },
      async *receive() { while (true) {
        if (replies.length) yield replies.shift();
        else if (ended) return;
        else await new Promise<void>(resolve => { wake = resolve; });
      } }, close() { input.end(); } };
  } })({
    config: { agentLoop: { preset: "minimal" }, provider: "fixture", model: "fixture", cwd: "/workspace",
      permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) },
    pluginState: restored,
    sidecarModules: createSidecarModuleComposition({
      model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }),
  });
  try {
    const host = new TurnRunner(runner, storage.transcript, undefined, undefined, undefined,
      { cwd: root, transcriptPath: storage.transcriptPath, collectFileArtifacts: false }, { autoGenerateSessionTitle: false });
    const iterator = host.run({ sessionId: "source", turnId: "turn", messages: [], input: { type: "text", text: "task" } });
    let next = await iterator.next();
    while (!next.done) next = await iterator.next();
    assert.deepEqual(received, restored);
    assert.equal(next.value.result.type, "success");
    assert.equal(snapshots, 1);
    const entries = (await storage.persistence.load()).entries;
    assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    const savedSnapshots = entries.filter(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory);
    assert.equal(savedSnapshots.length, fresh ? 1 : 0);
    const last = entries.at(-1)!;
    const selected = readLoopPluginStateHistory(entries, "source", { entryId: last.entryId!, sequence: last.sequence });
    assert.equal(selected.status, fresh ? "restored" : "unavailable");
    if (selected.status === "restored") assert.deepEqual(selected.snapshot.state, { counter: { version: 1, value: 8 } });
  } finally {
    await server.close();
    await serving;
    await storage.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
}
