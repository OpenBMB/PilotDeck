import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
const [root, consumer] = process.argv.slice(2);
const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
await local.ready;
const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "cold-installed" });
const transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token });
try {
  const before = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "installed-session" });
  const entities = api.experimentalEntities(transport), scope = { projectId: root, sessionId: "installed-session" };
  const page = await entities.query({ ...scope, entityType: "model.attempt" });
  assert.equal(page.durability, "durable"); assert.equal(page.completeness, "incomplete");
  assert.ok(page.reasons.includes("model_stats_not_invocation_history")); assert.equal(page.records.length, 3);
  const live = await entities.query({ ...scope, sourceId: "runtime-live", entityType: "tool.execution" });
  assert.equal(live.records.length, 0); assert.equal(live.durability, "memory"); assert.notEqual(live.completeness, "complete");
  const commits = await entities.query({ ...scope, entityType: "session.commit" }); assert.ok(commits.records.length > 0);
  const after = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "installed-session" });
  assert.deepEqual(after.entries, before.entries);
  assert.equal(before.entries.filter(entry => entry.type === "model_invocation_settled").length, 3);
  process.stdout.write(JSON.stringify({ pid: process.pid, settlements: 3, statsRows: page.records.length, liveRows: 0, noReplay: true }) + "\n");
} finally { transport.close(); await server.close(); await local.dispose(); }
