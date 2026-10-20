import assert from "node:assert/strict";
import test from "node:test";
import { PILOTDECK_HOOK_EVENTS } from "../../src/extension/hooks/protocol/events.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory, type AgentLoopSidecarConnection } from "../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import type { ModuleCallRequest, ModuleMessage } from "../../src/agent/modules/protocol.js";

for (const event of PILOTDECK_HOOK_EVENTS) {
  test(`Hook ${event}: real TCP lost reply replays one dispatch while same-name scopes remain independent`, { timeout: 10_000 }, async () => {
    const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(({ request, callModule }) => ({
      input: {} as never, loop: { async *run() {
        for (const index of [0, 1]) {
          const response = await callModule({ runId: request.runId, operationId: request.operationId,
            requestId: `hook-${index}`, module: "lifecycle", payload: { operation: "dispatch", event, payload: {} } });
          assert.equal(response.ok, true);
        }
        return { result: { type: "success", sessionId: request.sessionId!, turnId: request.turnId!, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date(0).toISOString(), completedAt: new Date(1).toISOString() }, messages: [] };
      } } as unknown as AgentLoop,
    }), { capabilities: { capabilitiesVersion: "scope", agentLoopPlugins: 2,
      methods: [{ name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming" },
        { name: "resume", enabled: true }, { name: "ack", enabled: true }, { name: "status", enabled: true }] } }));
    const connect = createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 }));
    const scopes = ["one", "two"].map(sessionId => {
      const hooks = new HookRuntime({ [event]: [{ hooks: [{ type: "callback", name: "same-name" }] }] });
      const inputs: string[] = [];
      hooks.getCallbackExecutor().register("same-name", ({ hookInput }) => { inputs.push(String(hookInput.sessionId)); return "{}"; });
      return { sessionId, hooks, inputs, lifecycle: new LifecycleRuntime(hooks) };
    });
    try {
      for (const scope of scopes) {
        let lost = false;
        const calls: ModuleCallRequest[] = [];
        const replies: ModuleMessage[] = [];
        const generations = new Set<string>();
        const wrap = (connection: AgentLoopSidecarConnection): AgentLoopSidecarConnection => ({
          async send(message) {
            if (message.kind === "response" && calls.some(call => call.messageId === message.inReplyTo)) {
              replies.push(structuredClone(message));
              if (!lost) { lost = true; await connection.close?.("completed hook reply lost"); throw new Error("fixture hook reply lost"); }
            }
            await connection.send(message);
          },
          async *receive() {
            for await (const value of connection.receive()) {
              const message = value as ModuleMessage;
              if (message.kind === "response" && message.connectionGeneration) generations.add(message.connectionGeneration);
              if (message.kind === "request" && message.method === "module_call" && message.module === "lifecycle") calls.push(structuredClone(message));
              yield value;
            }
          },
          async reconnect(input) { return wrap(await connection.reconnect!(input)); },
          close: reason => connection.close?.(reason),
        });
        const model = { async prepare({ request }: { request: { provider: string; model: string; messages: [] } }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} };
        const factory = createAgentLoopSidecarRuntimeFactory({ connect: async input => wrap(await connect(input)) });
        const runner = factory({ config: { provider: "fixture", model: "unused", cwd: process.cwd(), permissionMode: "default",
          permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
          sidecarModules: createSidecarModuleComposition({ model: model as never, lifecycle: scope.lifecycle,
            toolExecution: { list: () => [], executeAll: async () => [] } }),
        } as never);
        const iterator = runner.run({ turn: { sessionId: scope.sessionId, turnId: `turn-${scope.sessionId}`, messages: [] },
          execution: { identity: { runId: `run-${scope.sessionId}`, operationId: `op-${scope.sessionId}` } } });
        let terminal;
        while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } }
        assert.equal(terminal.result.type, "success");
        assert.deepEqual(scope.inputs, [scope.sessionId, scope.sessionId], "new request remains a legitimate second invocation");
        assert.equal(lost, true); assert.equal(calls.length, 3); assert.equal(replies.length, 3);
        assert.deepEqual(calls[0], calls[1]); assert.deepEqual(replies[0], replies[1]);
        assert.notEqual(calls[1]!.requestId, calls[2]!.requestId);
        assert.ok(generations.size >= 2);
      }
      assert.deepEqual(scopes[0]!.inputs, ["one", "one"]);
      assert.deepEqual(scopes[1]!.inputs, ["two", "two"]);
    } finally {
      await server.close();
      for (const scope of scopes) await scope.lifecycle.dispose();
    }
  });
}
