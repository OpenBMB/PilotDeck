import { createLocalGateway } from "../../../src/cli/createLocalGateway.js";
import { nodeProjectSessionReplacementPort } from "../../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import type { AgentLoopRunResult } from "../../../src/agent/loop/AgentLoop.js";
import type { ProjectSessionReplacementRecoveryResult } from "../../../src/session/replacement/ProjectSessionReplacementPort.js";

const [root, mode] = process.argv.slice(2);
if (!root) throw new Error("Missing fixture root");
let executions = 0;
let recovery: ProjectSessionReplacementRecoveryResult | undefined;
const local = createLocalGateway({
  projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
  sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
  sessionReplacementPort: {
    ...nodeProjectSessionReplacementPort,
    recover(input) {
      recovery = nodeProjectSessionReplacementPort.recover(input);
      return recovery;
    },
    finalize(input) {
      if (mode === "accepted") throw new Error("held accepted cleanup fixture");
      return nodeProjectSessionReplacementPort.finalize(input);
    },
  },
  __testAgentLoopFactory: () => ({
    snapshotFileState: () => ({}),
    async *run(input) {
      executions += 1;
      const result: AgentLoopRunResult["result"] = {
        type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        finalMessage: { role: "assistant", content: [{ type: "text", text: "ok" }] },
        stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-19T00:00:00Z", completedAt: "2026-10-19T00:00:01Z",
      };
      yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
      return { result, messages: input.turn.messages };
    },
  }),
});

async function submit(runId: string) {
  const events = [];
  for await (const event of local.gateway.submitTurn({ sessionKey: "process-recovery", projectKey: root,
    runId, channelKey: "fixture", message: "fixture" })) events.push(event);
  if (!events.some(event => event.type === "turn_completed") || events.some(event => event.type === "error")) {
    throw new Error(JSON.stringify(events));
  }
}

async function main() {
  if (mode === "prepared" || mode === "accepted") {
    await submit("original");
    const prepared = await local.gateway.replaceLastTurn({ sessionKey: "process-recovery", projectKey: root,
      expectedTurnId: "original", replacementTurnId: "replacement" });
    if (mode === "accepted") await submit("replacement");
    process.send?.({ state: "prepared", transactionId: prepared.transactionId, executions });
    await new Promise<void>(resolve => process.once("message", () => resolve()));
  } else if (mode === "recover") {
    await submit("next");
  } else if (mode !== "observe") throw new Error(`Unknown mode ${mode}`);
  await local.dispose();
  process.send?.({ state: "closed", executions, recovery });
  process.disconnect?.();
}

void main().catch(async error => {
  process.send?.({ state: "failed", message: error instanceof Error ? error.stack : String(error) });
  await Promise.resolve().then(() => local.dispose()).catch(() => {});
  process.exitCode = 1;
  process.disconnect?.();
});
