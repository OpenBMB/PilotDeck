import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { InMemorySessionPersistence } from "../../src/session/persistence/InMemorySessionPersistence.js";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import type { SessionPersistence } from "../../src/session/persistence/SessionPersistence.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

function entry(sequence: number): AgentTranscriptEntry {
  return { type: "session_metadata", sessionId: "session", turnId: "turn", sequence,
    createdAt: "2026-10-16T00:00:00.000Z", entryId: `entry-${sequence}`,
    parentEntryId: sequence === 1 ? null : `entry-${sequence - 1}`, metadata: { title: `title-${sequence}` } };
}

async function persistenceContract(persistence: SessionPersistence): Promise<void> {
  const first = entry(1);
  const expected = structuredClone(first);
  const saving = persistence.append(first);
  first.sessionId = "caller-mutated";
  if (first.type === "session_metadata") first.metadata.title = "caller-mutated";
  await saving;
  await persistence.flush();
  const loaded = await persistence.load();
  assert.deepEqual(loaded.entries, [expected]);
  loaded.entries[0].sessionId = "reader-mutated";
  assert.deepEqual((await persistence.load()).entries, [expected]);
  await Promise.all([persistence.append(entry(2)), persistence.append(entry(3))]);
  await persistence.flush();
  assert.deepEqual((await persistence.load()).entries, [expected, entry(2), entry(3)]);

  const circular = entry(4);
  Object.assign(circular, { cycle: circular });
  await assert.rejects(persistence.append(circular), /circular|cyclic/i);
  await persistence.append(entry(4));
  await persistence.flush();
  assert.deepEqual((await persistence.load()).entries, [expected, entry(2), entry(3), entry(4)]);
}

for (const kind of ["memory", "jsonl"] as const) {
  test(`${kind} persistence implements the same isolated append/load/order/failure contract`, async t => {
    const directory = await mkdtemp(join(tmpdir(), "runtime-persistence-contract-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const persistence: SessionPersistence = kind === "memory" ? new InMemorySessionPersistence()
      : new JsonlSessionPersistence({ path: join(directory, "events.jsonl") });
    await persistenceContract(persistence);
  });
}

test("memory inspection cannot write stored session facts", async () => {
  const persistence = new InMemorySessionPersistence();
  await persistence.append(entry(1));
  const inspected = persistence.entries;
  inspected[0].sessionId = "changed";
  inspected.push(entry(2));
  assert.deepEqual((await persistence.load()).entries, [entry(1)]);
});
