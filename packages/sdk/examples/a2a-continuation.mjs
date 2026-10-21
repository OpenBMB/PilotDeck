import { randomUUID } from "node:crypto";
import { createA2AClient } from "@pilotdeck/sdk/a2a";

const endpoint = process.env.PILOTDECK_A2A_ENDPOINT;
const token = process.env.PILOTDECK_A2A_TOKEN;
if (!endpoint || !token) throw new Error("A2A endpoint and server token are required.");
const headers = { authorization: `Bearer ${token}` };
const taskToken = process.env.PILOTDECK_A2A_TASK_TOKEN;
const client = createA2AClient({ endpoint, headers });
let authenticated;
try {
  const sent = await client.sendMessage({ message: {
    messageId: randomUUID(), role: "ROLE_USER", parts: [{ text: process.argv[2] ?? "Describe the project." }],
  } });
  if (!sent.task) throw new Error("The host did not return a task.");
  console.log(JSON.stringify(sent.task));
  const wait = sent.task.status.message?.parts.find(part => part.data?.type === "pilotdeck.wait")?.data;
  if (!wait || typeof wait !== "object" || Array.isArray(wait) || wait.profile !== "host_admission") {
    throw new Error("The task is not waiting in the host admission profile.");
  }
  const metadata = wait.kind === "permission"
    ? { permissionDecision: { requestId: wait.requestId, decision: "allow" } }
    : wait.kind === "auth" ? { challengeId: wait.requestId } : {};
  let sender = client;
  if (wait.kind === "auth") {
    if (!taskToken) throw new Error("An independent task credential is required.");
    authenticated = createA2AClient({ endpoint, headers: { ...headers, "X-PilotDeck-Task-Credential": taskToken } });
    sender = authenticated;
  }
  const continued = await sender.sendMessage({ message: { messageId: randomUUID(), role: "ROLE_USER",
    taskId: sent.task.id, contextId: sent.task.contextId, parts: [{ text: process.argv[3] ?? "Continue." }] }, metadata });
  console.log(JSON.stringify(continued));
} finally {
  client.dispose();
  authenticated?.dispose();
}
