import { createAgentProjectSessionStorage, validateAgentProjectSessionLoad } from "../../../src/session/storage/ProjectSessionStorage.js";

const [root, mode] = process.argv.slice(2);
if (!root || !mode) throw new Error("root and mode required");
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "feature-load" });
try {
  if (mode === "write") {
    await storage.transcript.recordSessionMetadata("feature-load", "scope", {
      sessionScope: { version: 1, projectRoot: root, workspaceCwd: root },
    });
    await storage.transcript.recordAcceptedInput("feature-load", "old-turn", [{ role: "user", content: [{ type: "text", text: "saved input" }] }]);
    await storage.transcript.recordDurableMessage("feature-load", "old-turn", { role: "assistant", content: [{ type: "text", text: "saved answer" }] });
    await storage.transcript.recordTurnResult("feature-load", "old-turn", { type: "success", sessionId: "feature-load", turnId: "old-turn",
      stopReason: "completed", usage: { inputTokens: 0, outputTokens: 0 }, permissionDenials: [], turns: 1,
      startedAt: new Date().toISOString(), completedAt: new Date().toISOString() });
  } else {
    const result = await validateAgentProjectSessionLoad(storage, { sessionId: "feature-load", projectRoot: root, workspaceCwd: root });
    process.send?.({ pid: process.pid, ...result });
  }
} finally {
  await storage.dispose();
}
process.disconnect?.();
