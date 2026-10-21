import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { InMemorySessionEventStore } from "../../src/session/events/InMemorySessionEventStore.js";
import type { EntitySourceScope } from "../../src/agent/runtime/observation/EntityTracking.js";

const scope: EntitySourceScope = { projectId: "project", sessionId: "session", actorId: "actor" };

test("native source cursor keeps original page and event identities across append and cold reopen", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-session-source-"));
  const config = { projectRoot: root, pilotHome: root, sessionId: "session" };
  const storage = createAgentProjectSessionStorage(config);
  let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  try {
    await storage.restore();
    for (const turnId of ["one", "two", "three"]) await storage.transcript.recordSessionEvent!("session", turnId,
      { type: "accepted_input", messages: [{ role: "user", content: [{ type: "text", text: "private message" }] }] });
    const source = createSessionEntitySource({ scope, reader: storage.events, durability: "durable" });
    const first = await source.read({ scope, limit: 1 });
    assert.equal(first.completeness, "complete");
    assert.ok(first.nextCursor);
    const request = { scope, limit: 1, cursor: first.nextCursor };
    const second = await source.read(request);
    assert.equal(second.records[0].producerSequence, 2);
    assert.ok(second.nextCursor);
    await storage.transcript.recordSessionEvent!("session", "four", { type: "session_metadata", metadata: { title: "private title" } });
    assert.deepEqual(await source.read(request), second);
    assert.doesNotMatch(JSON.stringify(first), /private message|private title/);
    await storage.dispose();
    cold = createAgentProjectSessionStorage(config);
    await cold.restore();
    const restored = createSessionEntitySource({ scope, reader: cold.events, durability: "durable" });
    assert.deepEqual(await restored.read(request), second);
    const last = await restored.read({ scope, limit: 1, cursor: second.nextCursor });
    assert.equal(last.records[0].producerSequence, 3);
    assert.equal(last.nextCursor, undefined);
    await assert.rejects(restored.read({ ...request, entityType: "session.turn" }), /cursor/);
    await assert.rejects(restored.read({ ...request, scope: { ...scope, projectId: "other" } }), /scope mismatch/);
  } finally { await cold?.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("missing sources, unsupported types and incomplete mappings remain explicit", async () => {
  const missing = createSessionEntitySource({ scope, durability: "durable" });
  assert.equal((await missing.read({ scope, limit: 10 })).completeness, "unavailable");
  const events = new InMemorySessionEventStore();
  await events.append("session", "turn", { type: "accepted_input", messages: [] });
  const source = createSessionEntitySource({ scope, reader: events, durability: "memory" });
  assert.equal((await source.read({ scope, limit: 10 })).completeness, "process_local");
  assert.deepEqual((await source.read({ scope, limit: 10, entityType: "unknown.domain" })).reasons, ["entity_type_not_supported"]);
  const loaded = await events.read();
  delete loaded.entries[0].entryId;
  const gap = createSessionEntitySource({ scope, reader: { read: async () => loaded }, durability: "durable" });
  assert.equal((await gap.read({ scope, limit: 10 })).completeness, "incomplete");
  assert.deepEqual((await gap.read({ scope, limit: 10 })).reasons, ["session_entry_mapping_gap"]);
  const failure = new Error("original read failure");
  const failed = createSessionEntitySource({ scope, reader: { read: async () => { throw failure; } }, durability: "durable" });
  await assert.rejects(failed.read({ scope, limit: 10 }), error => error === failure);
});

test("same session and entry IDs remain project-scoped and lost cursor anchors report a gap", async () => {
  const events = new InMemorySessionEventStore({ uuid: () => "shared-entry" });
  await events.append("session", "turn", { type: "accepted_input", messages: [] });
  const left = createSessionEntitySource({ scope, reader: events, durability: "memory" });
  const otherScope = { ...scope, projectId: "other-project" };
  const right = createSessionEntitySource({ scope: otherScope, reader: events, durability: "memory" });
  const a = await left.read({ scope, limit: 1 });
  const b = await right.read({ scope: otherScope, limit: 1 });
  assert.notEqual(a.records[0].eventId, b.records[0].eventId);
  assert.notEqual(a.records[0].producerId, b.records[0].producerId);
  assert.notDeepEqual(a.records[0].data.entityChange, b.records[0].data.entityChange);
  await assert.rejects(right.read({ scope, limit: 1 }), /scope mismatch/);
  const second = structuredClone((await events.read()).entries[0]);
  second.sequence = 2; second.entryId = "second";
  const history = { entries: [(await events.read()).entries[0], second], diagnostics: [] };
  const source = createSessionEntitySource({ scope, reader: { read: async () => history }, durability: "durable" });
  const first = await source.read({ scope, limit: 1 });
  assert.ok(first.nextCursor);
  history.entries.pop();
  const gap = await source.read({ scope, limit: 1, cursor: first.nextCursor });
  assert.equal(gap.completeness, "incomplete");
  assert.deepEqual(gap.reasons, ["session_cursor_anchor_missing"]);
  assert.deepEqual(gap.records, []);
  history.entries[0].sequence = 2;
  assert.deepEqual((await source.read({ scope, limit: 1 })).reasons, ["session_sequence_gap"]);
});
