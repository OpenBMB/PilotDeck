import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../../src/agent/runtime/observation/EntityTracking.js";

test("Handle lifecycle uses the shared scoped process-local source and confirms disposal after drain", async () => {
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ projectId: "p", sessionId: "s" }, store);
  let release!: () => void;
  const drained = new Promise<void>(resolve => { release = resolve; });
  const handle = new AgentHandle({ sessionId: "s" } as AgentSession, { observation, onDispose: () => drained });
  const closing = handle.dispose();
  const query = { projectId: "p", sessionId: "s", entityType: "agent.handle" };
  const before = store.query(query);
  assert.equal(before.durability, "memory");
  assert.equal(before.completeness, "process_local");
  assert.deepEqual(before.records.map(record => record.name), ["agent.handle.created", "agent.handle.draining"]);
  assert.equal(store.query({ ...query, projectId: "foreign" }).records.length, 0);
  release();
  await closing;
  await handle.dispose();
  const after = store.query(query);
  assert.deepEqual(after.records.map(record => record.name), ["agent.handle.created", "agent.handle.draining", "agent.handle.disposed"]);
  assert.deepEqual(after.records.map(record => record.data.state), ["active", "draining", "disposed"]);
  assert.equal(new Set(after.records.map(record => (record.data.entityChange as { entity: { id: string } }).entity.id)).size, 1);
  assert.equal(new RuntimeEntityStore().query(query).records.length, 0);
  assert.equal(new RuntimeEntityStore().query(query).completeness, "process_local");
});

test("replacement Handles in the same session have distinct lifecycle identities and bounded history", async () => {
  const store = new RuntimeEntityStore(3);
  const observation = new RuntimeObservation({ projectId: "p", sessionId: "s" }, store);
  const first = new AgentHandle({ sessionId: "s" } as AgentSession, { observation });
  await first.dispose();
  const firstId = (store.query({ projectId: "p", sessionId: "s" }).records[0].data.entityChange as { entity: { id: string } }).entity.id;
  const second = new AgentHandle({ sessionId: "s" } as AgentSession, { observation });
  await second.dispose();
  const history = store.query({ projectId: "p", sessionId: "s" });
  assert.equal(history.records.length, 3);
  assert.equal(history.completeness, "incomplete");
  assert.notEqual((history.records[0].data.entityChange as { entity: { id: string } }).entity.id, firstId);
});

test("Handle observation failure never changes resource disposal", async () => {
  let disposed = 0;
  const observation = new RuntimeObservation({}, { emit() { throw new Error("sink failed"); } });
  const handle = new AgentHandle({ sessionId: "s" } as AgentSession,
    { observation, onDispose: () => { disposed++; } });
  await handle.dispose();
  assert.equal(handle.state, "disposed");
  assert.equal(disposed, 1);
  assert.equal(observation.droppedRecords, 3);
});
