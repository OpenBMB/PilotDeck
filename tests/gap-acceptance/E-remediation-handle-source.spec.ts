import assert from "node:assert/strict";
import test from "node:test";
import { experimentalEntities } from "../../packages/sdk/src/index.js";
import { ChainModel, createChainFixture, textResponse } from "../sdk/E-phase2-chain-fixture.js";

test("default Gateway exposes actual Handle lifecycle as process-local history with a cold gap", { timeout: 45000 }, async t => {
  const f = await createChainFixture("handle-source", new ChainModel(async function* () { yield* textResponse("Handle lifecycle checked."); }));
  t.after(() => f.dispose());
  const client = f.client();
  const session = await client.sessions.create();
  const query = client.query("One local Handle turn.", { sessionId: session.id, tools: ["read_file"], maxTurns: 2 });
  assert.equal((await query.result()).status, "completed");
  await query.close();
  await client.sessions.close(session.id);
  const entities = experimentalEntities(f.entityTransport());
  const page = await entities.query({ projectId: f.root, sessionId: session.id, entityType: "agent.handle", limit: 100 });
  assert.equal(page.durability, "memory");
  assert.ok(page.reasons.includes("memory_history_process_local"));
  assert.deepEqual(page.records.map(record => (record.data.entityChange as { action: string }).action), ["created", "draining", "disposed"]);
  assert.ok(page.records.every(record => record.correlation.sessionId === session.id.replaceAll(f.root, "[project]")));
  await f.restart();
  const cold = await experimentalEntities(f.entityTransport()).query({ projectId: f.root, sessionId: session.id, entityType: "agent.handle" });
  assert.equal(cold.durability, "memory");
  assert.equal(cold.completeness, "unavailable");
  assert.deepEqual(cold.records, []);
  assert.ok(cold.reasons.includes("entity_history_unavailable"));
  await f.artifact({ page, cold, modelCalls: f.model.requests.length });
});
