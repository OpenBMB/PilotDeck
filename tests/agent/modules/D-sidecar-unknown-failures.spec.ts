import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import type { AgentLoopOperationLedger } from "../../../src/agent/modules/transport/operationLedger.js";
import type { ModuleMessage } from "../../../src/agent/modules/protocol.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";

const failureModes = [
  "recovered incomplete", "recovered unknown", "recovery unavailable",
  "execute send failed", "acceptance lost", "reconciliation failed",
  "unknown write failed", "terminal write failed",
] as const;

for (const mode of failureModes) {
  test(`D: sidecar ${mode} preserves uncertain business outcome`, async () => {
    const transcript = new InMemoryTranscriptWriter();
    let executeCalls = 0;
    const ledger: AgentLoopOperationLedger = {
      recover(identity) {
        if (mode === "recovered incomplete") return { state: "incomplete" };
        if (mode === "recovery unavailable") throw new Error("ledger unavailable");
        if (mode === "recovered unknown") return {
          state: "result_unknown",
          unknown: { ...identity, streamId: "previous-stream", lastAppliedSequence: -1 },
        };
        return undefined;
      },
      start() {},
      accept() {},
      terminal() { if (mode === "terminal write failed") throw new Error("terminal write failed"); },
      resultUnknown() { if (mode === "unknown write failed") throw new Error("unknown write failed"); },
      reconcile() {
        if (mode === "reconciliation failed") throw new Error("status unavailable");
        return undefined;
      },
    };
    const factory = createAgentLoopSidecarRuntimeFactory({
      transportContext: { operationLedger: ledger },
      connect() {
        const responses: unknown[] = [];
        return {
          send(message: ModuleMessage) {
            if (message.kind !== "request") return;
            if (message.method === "hello" || message.method === "capabilities") {
              responses.push({
                kind: "response", messageId: `response-${message.method}`,
                inReplyTo: message.messageId, ok: true, protocolVersion: "2.0",
                moduleId: "D-sidecar", moduleInstanceId: "D-instance",
                connectionGeneration: "D-connection", capabilitiesVersion: "1",
                payload: message.method === "hello" ? {} : {
                  capabilitiesVersion: "1", agentLoopPlugins: 2,
                  methods: [{ name: "execute", enabled: true, profiles: ["streaming"] }],
                },
              });
              return;
            }
            if (message.method !== "execute") return;
            executeCalls++;
            if (mode === "execute send failed") throw new Error("send acknowledgement lost");
            if (mode === "acceptance lost") return;
            responses.push({
              kind: "response", messageId: "accepted", inReplyTo: message.messageId,
              requestId: message.requestId, ok: true, streamId: "D-stream", cursor: 0,
            });
            if (mode === "unknown write failed" || mode === "terminal write failed") {
              responses.push({
                kind: "event", eventType: "agent.execute.unknown", streamId: "D-stream",
                sequence: 0, runId: message.runId, operationId: message.operationId,
                requestId: message.requestId, final: true, outcome: "result_unknown", payload: {},
              });
            }
          },
          async *receive() { while (responses.length) yield responses.shift(); },
        };
      },
      reconcileResultUnknown: mode === "terminal write failed" ? () => ({
        outcome: "completed", messages: [], result: {
          type: "success", sessionId: "D-session", turnId: "D-turn", stopReason: "completed",
          usage: {}, permissionDenials: [], turns: 1,
          startedAt: "2026-10-16T00:00:00.000Z", completedAt: "2026-10-16T00:00:01.000Z",
        },
      }) : undefined,
    });
    const session = createAgentSession({
      sessionId: "D-session", transcript, agentLoopFactory: factory,
      config: {
        agentLoop: { preset: "legacy" }, provider: "host", model: "model", cwd: "/workspace",
        permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }),
      },
      dependencies: {
        router: {} as never,
        ports: {
          model: {
            async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
            async *stream() {},
          },
          tools: { list: () => [], executeAll: async () => [] },
        },
        tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never },
      },
    });
    const events: AgentEvent[] = [];
    await assert.rejects(async () => {
      for await (const event of session.submit({ type: "text", text: "run" }, { turnId: "D-turn" })) events.push(event);
    }, { code: "AGENT_LOOP_RESULT_UNKNOWN" });
    assert.equal(events.some(event => event.type === "turn_completed"), false);
    assert.equal(transcript.entries.some(entry => entry.type === "turn_result"), false);
    assert.equal(executeCalls, mode.startsWith("recover") ? 0 : 1);
  });
}
