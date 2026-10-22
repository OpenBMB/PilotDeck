import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";

test("A-R2-25 original format writer and projection lifecycle facts use their real identities and authorized source", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-observation-original-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { projectId: root, sessionId: "s" };
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(chat, { recursive: true });
  await writeFile(join(chat, "s.jsonl"), JSON.stringify({ type: "session_metadata", sessionId: "s", turnId: "t",
    entryId: "original", sequence: 1, createdAt: "2026-10-22T00:00:00Z", metadata: { title: "original" } }) + "\n");
  const raw: RuntimeRecord[] = [];
  const store = new RuntimeEntityStore(1024, { emit() { throw new Error("secondary sink unavailable"); } });
  const observation = new RuntimeObservation(scope, { emit(record) { raw.push(record); store.emit(record); } });
  const query = createEntityQuery({ authorize: async request => {
    assert.equal(request.projectId, root); assert.equal(request.sessionId, "s"); return scope;
  }, resolve: async () => [store.source(scope)] });
  const options = { projectRoot: root, pilotHome: root, sessionId: "s", observation };
  const first = createAgentProjectSessionStorage(options);
  await first.restore();
  const definitions = raw.filter(record => record.name === "session.projection.definition.registered");
  assert.ok(definitions.length > 0);
  assert.equal(new Set(definitions.map(record => (record.data.entityChange as any).entity.id)).size, definitions.length);
  assert.equal((await first.persistence.upgradeFormat!()).status, "upgraded");
  await first.flush();
  const checkpoint = JSON.parse(await readFile(first.projectionCheckpointPath, "utf8"));
  assert.equal(checkpoint.anchor.entryId, "original");
  assert.equal(checkpoint.asOfSequence, 1);
  assert.ok(Object.keys(checkpoint.projections).length > 0);
  await first.dispose();
  const second = createAgentProjectSessionStorage(options);
  await second.restore();
  await second.dispose();
  const cache = await query({ ...scope, entityType: "session.projection.cache" });
  assert.ok(cache.records.some(record => (record.data.entityChange as any).action === "rebuilt"));
  assert.ok(cache.records.some(record => (record.data.entityChange as any).action === "saved"));
  assert.ok(cache.records.some(record => (record.data.entityChange as any).action === "hydrated"));
  for (const type of ["session.storage.format", "session.storage.writer", "session.projection.definition", "session.projection.cache"]) {
    const page = await query({ ...scope, entityType: type });
    const original = raw.filter(record => (record.data.entityChange as any)?.entity.type === type);
    assert.equal(page.records.length, original.length);
    assert.deepEqual(page.records.map(record => record.eventId), original.map(record => record.eventId));
    assert.ok(page.records.length > 0);
    assert.equal(page.durability, "memory");
    assert.equal(page.completeness, "incomplete");
    assert.ok(page.reasons.includes("downstream_failed"));
  }
  const writers = (await query({ ...scope, entityType: "session.storage.writer" })).records;
  assert.deepEqual(writers.map(record => (record.data.entityChange as any).action), ["acquired", "released", "acquired", "released"]);
  const cold = new RuntimeEntityStore();
  assert.equal((await cold.source(scope).read({ scope, entityType: "session.projection.cache", limit: 10 })).completeness, "unavailable");
});
