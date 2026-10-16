import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { LifecycleUnitEvent } from "../../src/agent/lifecycle/lifecycleUnits.js";

const config: AgentRuntimeConfig = {
  provider: "example", model: "deterministic", cwd: process.cwd(), permissionMode: "default",
  permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), mode: "default" }),
  agentLoop: { preset: "minimal" },
};
const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
  ports: {
    model: {
      prepare: async ({ request }) => ({ request, provider: "example", model: "deterministic" }),
      async *stream() {
        yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    toolExecution: { list: () => [], executeAll: async () => [] },
  },
}));
const events: LifecycleUnitEvent[] = [];
const unsubscribe = loop.subscribeUnitEvents(event => { events.push(event); });
let continued = false;
try {
  const iterator = loop.run({
    turn: { sessionId: "example-session", turnId: "example-turn", messages: [] },
    execution: { identity: { runId: "example-run" } },
    policy: { maxTurns: 3 },
    host: { steer: {
      drainSteerMessages: () => [],
      drainOrCloseSteerMailbox: () => {
        if (continued) return { messages: [], closed: true };
        continued = true;
        return { closed: false, messages: [{ itemId: "guidance", message: {
          role: "user", content: [{ type: "text", text: "Continue with the guidance" }],
        } }] };
      },
      persistSteerMessage: (_itemId, message) => message,
    } },
  });
  let result;
  while (true) {
    const next = await iterator.next();
    if (next.done) { result = next.value.result; break; }
  }
  process.stdout.write(`${JSON.stringify({ coverage: "Loop units only", units: loop.describeUnits(), events, result }, null, 2)}\n`);
} finally { unsubscribe(); }
