import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { consumeServerTaskWait, readServerTask } from "../../../src/session/events/A2AObservation.js";

const root = process.argv[2];
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
try {
  await storage.restore();
  const binding = { projectKey: root, sessionId: "task", taskId: "task", contextId: "context", runId: "origin" };
  const view = readServerTask((await storage.persistence.load()).entries, binding)!;
  const input = { binding, waitId: "wait", resumeRunId: "cold-run", message: {
    messageId: "cold-message", role: "ROLE_USER", parts: [{ text: "continue" }],
  } };
  const first = await consumeServerTaskWait(storage, input);
  const repeated = await consumeServerTaskWait(storage, input);
  process.stdout.write(JSON.stringify({ first: first.kind, repeated: repeated.kind,
    entries: (await storage.persistence.load()).entries.length, source: view.wait?.wait.sourceMessageId }));
} finally { await storage.dispose(); }
