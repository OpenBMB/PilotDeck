import { createPilotDeckClient } from "@pilotdeck/sdk";
import { randomUUID } from "node:crypto";

const projectKey = process.env.PILOTDECK_PROJECT_KEY;
const client = createPilotDeckClient({
  gatewayUrl: process.env.PILOTDECK_SDK_GATEWAY_URL,
  authToken: process.env.PILOTDECK_SDK_AUTH_TOKEN,
  projectKey,
});

try {
  const session = await client.sessions.create({ projectKey });
  const expectedTurnId = randomUUID();
  const original = client.runs.start({
    sessionId: session.id,
    runId: expectedTurnId,
    input: { type: "text", text: "这是需要更正的原始请求。" },
  });
  await original.result();

  const replacement = await client.sessions.prepareLastTurnReplacement(session.id, {
    projectKey,
    expectedTurnId,
  });

  // Calling rollback() here, before start(), restores the original tail.
  const corrected = replacement.start({
    type: "text",
    text: "这是修正后的请求。",
  });
  console.log(await corrected.result());
} finally {
  await client.close();
}
