import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { LifecycleUnitEvent } from "../../src/agent/lifecycle/lifecycleUnits.js";
import type { CanonicalMessage } from "../../src/model/index.js";

async function example(scenario: "normal" | "failed commit" | "close with pending tool") {
  const config: AgentRuntimeConfig = {
    provider: "example", model: "deterministic", cwd: process.cwd(), permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), mode: "default" }), agentLoop: { preset: "minimal" },
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: {
      prepare: async ({ request }) => ({ request, provider: "example", model: "deterministic" }),
      async *stream() {
        if (scenario === "close with pending tool") {
          yield { type: "tool_call_end", toolCall: { id: "example-call", name: "example-tool", input: {} } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: "done" };
          yield { type: "message_end", finishReason: "stop" };
        }
      },
    }, toolExecution: { list: () => [], executeAll: async () => [] },
  } }));
  const events: LifecycleUnitEvent[] = [];
  const saved: CanonicalMessage[] = [];
  loop.subscribeUnitEvents(event => { events.push(event); });
  const stream = loop.run({ turn: { sessionId: "example", turnId: scenario, messages: [] },
    execution: { identity: { runId: `example:${scenario}` } }, host: { persistence: { onDurableMessage: message => {
      if (scenario === "failed commit") throw new Error("Example commit unavailable");
      saved.push(structuredClone(message));
    } } } });
  let error: string | undefined;
  try {
    for await (const event of stream) {
      if (scenario === "close with pending tool" && event.type === "assistant_message") break;
    }
  } catch (cause) {
    if (scenario !== "failed commit") throw cause;
    error = cause instanceof Error ? cause.message : String(cause);
  }
  if (scenario === "failed commit" && !error) throw new Error("Expected example commit failure");
  return { scenario, units: loop.describeUnits(), events, saved, error };
}

process.stdout.write(`${JSON.stringify({ coverage: "In-process Loop commit units only", scenarios: [
  await example("normal"), await example("failed commit"), await example("close with pending tool"),
] }, null, 2)}\n`);
