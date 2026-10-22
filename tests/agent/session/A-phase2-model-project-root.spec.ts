import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import type { AgentRouterRuntime } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { bindNativeSessionTitleProvider, createNativeSessionTitleProvider } from "../../../src/session/title/SessionTitleGenerator.js";

for (const selected of [
  { name: "host root main", projectRoot: "/host/project", isSubagent: false },
  { name: "host root subagent", projectRoot: "/host/project", isSubagent: true },
  { name: "legacy cwd fallback", projectRoot: undefined, isSubagent: false },
]) {
  test(`bundle model and bound title preserve project identity and role: ${selected.name}`, async () => {
    const cwd = "/execution/workspace";
    const config: AgentRuntimeConfig = {
      provider: "test", model: "test", cwd,
      ...(selected.projectRoot ? { projectRoot: selected.projectRoot } : {}),
      isSubagent: selected.isSubagent,
      permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd, canPrompt: false }),
    };
    const executions: Array<{ projectPath?: string; caller?: string; isSubagent: boolean }> = [];
    const routingRoles: boolean[] = [];
    const router: AgentRouterRuntime = {
      async decide(input) {
        routingRoles.push(input.isMainAgent);
        return { provider: "test", model: "test", scenarioType: "default", isSubagent: !input.isMainAgent,
          orchestrating: false, resolvedFrom: "scenario", mutations: {} };
      },
      async *stream() { throw new Error("Unexpected legacy model stream"); },
      async *execute(decision, _request, context) {
        executions.push({ projectPath: context.projectPath, caller: context.caller, isSubagent: decision.isSubagent });
        context.onAttemptAccounting?.({ attemptId: `${context.logicalCallId}:attempt`, provider: "test", model: "test",
          status: "completed", usage: { inputTokens: 2, outputTokens: 1 }, usageSource: "provider",
          costUsd: 0.01, costSource: "provider_reported" });
        context.onAccountingCoverage?.("attempts");
        yield { type: "text_delta", text: '{"title":"Project identity"}' };
        yield { type: "message_end", finishReason: "stop" };
      },
    };
    const transcript = new InMemoryTranscriptWriter();
    const resources = new AgentSessionRuntimeBundle({
      sessionId: "session", config, transcript,
      dependencies: { router, tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) } },
    }).compose();
    const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "main-call" };
    try {
      await resources.eventRecorder.startTurn(context.sessionId, context.turnId);
      const port = resources.internalSessionPorts.model;
      const prepared = await port.prepare({ request: { provider: "test", model: "test", messages: [] }, context });
      for await (const _event of port.stream({ prepared, context })) {}
      await port.settleInvocation!({ prepared, context });
      await port.settleInvocation!({ prepared, context });

      const title = bindNativeSessionTitleProvider(createNativeSessionTitleProvider({
        agentModel: { id: "test/test", provider: "test", model: "test" },
        modelRuntime: { async complete() { throw new Error("Bound title must use the session model port"); } },
      }), port);
      assert.equal(await title.generate({ text: "Check project identity", sessionId: "session", turnId: "turn",
        signal: new AbortController().signal, execution: context }), "Project identity");

      assert.deepEqual(routingRoles, [!selected.isSubagent]);
      assert.deepEqual(executions, Array.from({ length: 2 }, () => ({
        projectPath: selected.projectRoot ?? cwd,
        caller: selected.isSubagent ? "subagent" : "agent",
        isSubagent: selected.isSubagent,
      })));
      const settlements = transcript.entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(settlements.length, 2, "one settlement per original invocation including repeated settle");
      assert.equal(new Set(settlements.map(entry => entry.invocationId)).size, 2);
      assert.equal(config.cwd, cwd);
      assert.equal(config.permissionContext.cwd, cwd);
    } finally {
      await resources.dispose();
    }
  });
}
