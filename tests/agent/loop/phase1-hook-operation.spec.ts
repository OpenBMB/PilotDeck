import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory, type AgentLoopSidecarConnection } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createSidecarExecution } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HookRuntime } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/index.js";
import type { ModuleCallRequest, ModuleMessage } from "../../../src/agent/modules/protocol.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

test("B Hook response loss resumes the original TCP operation without invoking the host callback twice", { timeout: 10000 }, async () => {
  const hooks = new HookRuntime({ PreModelRequest: [{ hooks: [{ type: "callback", name: "once" }] }] });
  const inputs: Record<string, unknown>[] = [];
  hooks.getCallbackExecutor().register("once", async ({ hookInput }) => { inputs.push(structuredClone(hookInput)); return "{}"; });
  const lifecycle = new LifecycleRuntime(hooks);
  const calls: ModuleCallRequest[] = [];
  const responses: ModuleMessage[] = [];
  const bindings: string[] = [];
  let lost = false;
  let executions = 0;
  let models = 0;
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(input => {
    executions++;
    return createSidecarExecution(input);
  }, { capabilities: { capabilitiesVersion: "2.0", agentLoopPlugins: 2,
    methods: [{ name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming", cancel: true },
      { name: "resume", enabled: true }, { name: "ack", enabled: true }, { name: "cancel", enabled: true }, { name: "status", enabled: true }] } }));
  let session: ReturnType<typeof createAgentSession> | undefined;
  try {
    const connect = createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 }));
    const wrap = (connection: AgentLoopSidecarConnection): AgentLoopSidecarConnection => ({
      async send(message) {
        if (message.kind === "response" && calls.some(call => call.messageId === message.inReplyTo)) {
          responses.push(structuredClone(message));
          if (!lost) {
            lost = true;
            await connection.close?.("fixture loses completed Hook response");
            throw new Error("fixture lost Hook response write");
          }
        }
        await connection.send(message);
      },
      async *receive() {
        for await (const value of connection.receive()) {
          const message = value as ModuleMessage;
          if (message.kind === "response" && message.connectionGeneration) bindings.push(message.connectionGeneration);
          if (message.kind === "request" && message.method === "module_call" && message.module === "lifecycle"
            && message.payload.event === "PreModelRequest") calls.push(structuredClone(message));
          yield value;
        }
      },
      async reconnect(input) { return wrap(await connection.reconnect!(input)); },
      close: reason => connection.close?.(reason),
    });
    session = createAgentSession({ sessionId: "hook-session",
      config: { provider: "p", model: "m", cwd: "/tmp", agentLoop: { preset: "legacy" }, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false }) },
      dependencies: { router: {} as never, lifecycle,
        ports: { model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; },
          async *stream() { models++; yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
          tools: { list: () => [], executeAll: async () => [] } },
        tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } },
      agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect: async input => wrap(await connect(input)) }),
    });
    const events: AgentEvent[] = [];
    for await (const event of session.submit({ type: "text", text: "run Hook" }, {
      turnId: "hook-turn", execution: { runId: "hook-run", operationId: "hook-operation", idempotencyKey: "hook-parent-key" },
    })) events.push(event);
    assert.equal(lost, true);
    assert.equal(executions, 1);
    assert.equal(models, 1);
    assert.equal(inputs.length, 1);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1], calls[0], "resume replays the immutable original module call");
    assert.equal(calls[0]?.runId, "hook-run");
    assert.equal(calls[0]?.operationId, "hook-operation");
    assert.equal(calls[0]?.idempotencyKey, "hook-parent-key");
    assert.match(calls[0]!.requestId, /^lifecycle-dispatch-/);
    assert.equal(responses.length, 2);
    assert.deepEqual(responses[1], responses[0], "reply delivery reuses the cached original result");
    assert.ok(new Set(bindings).size >= 2);
    assert.equal(inputs[0]?.sessionId, "hook-session");
    assert.equal(inputs[0]?.hookEventName, "PreModelRequest");
    assert.equal(inputs[0]?.operationId, undefined, "current Hook payload has no original operation identity");
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(events.find(event => event.type === "turn_completed")?.result.type, "success");
  } finally {
    try { await session?.dispose(); }
    finally { try { await server.close(); } finally { await lifecycle.dispose(); } }
  }
});
