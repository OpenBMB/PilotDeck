import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import { AgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";

test("W2 AgentLoop completed business effect cannot publish a cleanup snapshot after disposal rejection", async () => {
  const original = new Error("resource release refused");
  let models = 0;
  let commits = 0;
  let disposals = 0;
  const config: AgentRuntimeConfig = {
    provider: "local", model: "local", cwd: "/tmp", permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
    agentLoop: { preset: "minimal", plugins: [{ id: "owned" }] },
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: {
      model: {
        prepare: async ({ request }) => ({ request, provider: "local", model: "local" }),
        async *stream() {
          models++;
          yield { type: "text_delta", text: "completed once" };
          yield { type: "message_end", finishReason: "stop" };
        },
      },
      toolExecution: { list: () => [], executeAll: async () => [] },
    },
    context: { prepareForModel: async input => ({
      messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [],
    }) },
  }), [{ id: "owned", apiVersion: 2, create: () => ({
    snapshot: () => ({ version: 1, value: "not-release-confirmed" }),
    dispose() { disposals++; throw original; },
  }) }]);
  const events: AgentEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of loop.run({
      turn: { sessionId: "session", turnId: "original-turn", messages: [] },
      host: { persistence: { onDurableMessage() { commits++; } } },
    })) events.push(event);
  }, error => {
    assert.ok(error instanceof AgentLoopResultUnknownError);
    assert.equal(error.cause, original);
    return true;
  });
  const completed = events.filter(event => event.type === "turn_completed");
  assert.equal(completed.length, 1);
  assert.equal(completed[0]!.result.type, "success");
  assert.equal(models, 1);
  assert.equal(commits, 1);
  assert.equal(disposals, 1);
  assert.deepEqual(loop.snapshotPluginState(), {});
});
