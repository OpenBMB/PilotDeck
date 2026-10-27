import assert from "node:assert/strict";
import test from "node:test";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { createSidecarToolContextBuilder } from "../../../src/agent/modules/transport/sidecarToolContext.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { PilotDeckSubagentForkApi } from "../../../src/tool/index.js";

const config = { provider: "fixture", model: "main", cwd: process.cwd(), permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) };

function inputFor(operationDeadline?: string): AgentLoopInput {
  return { turn: { sessionId: "parent", turnId: "turn", messages: [{ role: "user", content: [{ type: "text", text: "delegate" }] }] },
    execution: { identity: { runId: "run", operationId: "operation",
      ...(operationDeadline === undefined ? {} : { operationDeadline }) } } };
}

for (const deadline of [undefined, "2030-01-02T03:04:05.000Z", "invalid-deadline"]) {
  test(`sidecar context and fork binding preserve only the host deadline: ${deadline ?? "absent"}`, () => {
    const seen: unknown[] = [];
    const input = inputFor(deadline);
    const builder = createSidecarToolContextBuilder({ config, input, checkpoint: new HostToolCheckpoint({}),
      ports: { subagent: { oneShot: { async consumeA2AObservation() { assert.fail("unused A2A path"); }, createForkApi(value) { seen.push(value); return {} as PilotDeckSubagentForkApi; } } } } });
    const execution = builder.executionContext({ kind: "request", method: "module_call", module: "capability",
      messageId: "message", requestId: "request", runId: "run", operationId: "operation", payload: {} });
    const context = builder.toolRuntimeContext({ operationDeadline: "2099-01-01T00:00:00.000Z",
      execution: { operationDeadline: "2099-01-01T00:00:00.000Z" } }, undefined, true, execution);
    assert.equal(context.operationDeadline, deadline);
    assert.equal(Object.hasOwn(context, "operationDeadline"), deadline !== undefined);
    assert.equal(execution.operationDeadline, deadline);
    assert.equal(seen.length, 1);
    const binding = seen[0] as Record<string, unknown>;
    assert.equal(binding.sessionId, "parent");
    assert.equal(binding.turnId, "turn");
    assert.equal(binding.operationDeadline, deadline);
    assert.equal(Object.hasOwn(binding, "operationDeadline"), deadline !== undefined);
    assert.equal(Object.hasOwn(context.execution!, "operationDeadline"), false);
  });
}

test("official default stdio preserves the parent deadline through host tool context and fork binding", { timeout: 20_000 }, async () => {
  const deadline = new Date(Date.now() + 15_000).toISOString();
  const seen: unknown[] = [];
  let modelCalls = 0;
  let toolCalls = 0;
  const modules = createSidecarModuleComposition({
    model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
      async *stream() {
        modelCalls++;
        if (modelCalls === 1) {
          yield { type: "tool_call_end", toolCall: { id: "delegate", name: "delegate", input: { operationDeadline: "2099-01-01T00:00:00.000Z" } } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: "done" };
          yield { type: "message_end", finishReason: "stop" };
        }
      } },
    subagent: { oneShot: { async consumeA2AObservation() { assert.fail("unused A2A path"); }, createForkApi(value) { seen.push(value); return {} as PilotDeckSubagentForkApi; } } },
    toolExecution: { list: () => [{ name: "delegate", description: "fixture", kind: "custom",
      inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
      async execute() { assert.fail("host ToolPort owns execution"); } }],
      async executeAll(calls, context, execution) {
        toolCalls++;
        assert.equal(context.operationDeadline, deadline);
        assert.equal(execution.operationDeadline, deadline);
        assert.equal(Object.hasOwn(context.execution!, "operationDeadline"), false);
        return calls.map(call => ({ type: "success" as const, toolCallId: call.id, toolName: call.name, content: [],
          startedAt: new Date().toISOString(), completedAt: new Date().toISOString() }));
      } },
  });
  const profile = resolveAgentLoopDeploymentProfile({ env: {} });
  assert.equal(profile.transport, "stdio");
  const runner = createAgentLoopDeploymentFactory(profile)({ config, sidecarModules: modules });
  const iterator = runner.run(inputFor(deadline));
  let result;
  while (true) {
    const next = await iterator.next();
    if (next.done) { result = next.value; break; }
    assert.notEqual(next.value.type, "error", JSON.stringify(next.value));
  }
  assert.equal(result.result.type, "success");
  assert.equal(modelCalls, 2);
  assert.equal(toolCalls, 1);
  assert.equal(seen.length, 1);
  assert.equal((seen[0] as Record<string, unknown>).operationDeadline, deadline);
});
