import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";

const root = process.argv[2]!;
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "process-owner" });
try {
  await storage.restore();
  await storage.transcript.recordSessionMetadata("process-owner", "turn", { title: `owner-${process.pid}` });
  process.send?.({ state: "owned", path: storage.transcriptPath });
} catch (error) {
  process.send?.({ state: "refused", message: String(error) });
  await storage.dispose();
  process.disconnect?.();
}
process.on("message", async message => {
  if (message !== "close") return;
  try { await storage.dispose(); process.send?.({ state: "closed" }); }
  finally { process.disconnect?.(); }
});
