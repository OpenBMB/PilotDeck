import { createTestAgentLoop } from "../../helpers/agentLoopFixture.js";
import assert from "node:assert/strict";
import test from "node:test";

import { KernelTestLoop as AgentLoop } from "../../helpers/agentLoopFixture.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";

const config = {
  provider: "test-provider",
  model: "test-model",
  cwd: "/workspace",
  permissionMode: "bypassPermissions" as const,
  permissionContext: {
    mode: "bypassPermissions" as const,
    cwd: "/workspace",
    additionalWorkingDirectories: [],
    canPrompt: false,
    bypassAvailable: true,
    rules: { allow: [], deny: [], ask: [] },
  },
};

test("kernel fixture and sidecar compositions preserve user-visible agent-status fields", async () => {
  const kernelFixture = createTestAgentLoop(config, {
    router: {} as never,
    tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never },
  });
  const sidecar = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: {
      model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
      toolExecution: { list: () => [], executeAll: async () => [] } as never,
    },
  }));

  const kernelFixtureStatus = await abortedStatus(kernelFixture);
  const sidecarStatus = await abortedStatus(sidecar);

  assert.equal(kernelFixtureStatus.kind, "status");
  assert.equal(kernelFixtureStatus.text, "This turn was aborted before completion.");
  assert.equal(sidecarStatus.kind, "status");
  assert.equal(sidecarStatus.text, kernelFixtureStatus.text);
  assert.deepEqual(sidecarStatus, kernelFixtureStatus);
});

async function abortedStatus(loop: AgentLoop): Promise<Extract<Awaited<ReturnType<typeof collectEvents>>[number], { type: "agent_status" }>> {
  const abort = new AbortController();
  abort.abort();
  const events = await collectEvents(loop, abort.signal);
  const status = events.find((event): event is Extract<typeof event, { type: "agent_status" }> => event.type === "agent_status");
  assert.ok(status);
  return status;
}

async function collectEvents(loop: AgentLoop, abortSignal: AbortSignal) {
  const events = [] as import("../../../src/agent/protocol/events.js").AgentEvent[];
  for await (const event of loop.run({
    turn: {
      sessionId: "status-session",
      turnId: "status-turn",
      messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }]
    },
    execution: {
      abortSignal
    }
  })) {
    events.push(event);
  }
  return events;
}
