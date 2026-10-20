import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionRuntime } from "../../src/session/events/SessionRuntime.js";
import { InMemorySessionEventStore } from "../../src/session/events/InMemorySessionEventStore.js";
import { JsonlSessionEventStore } from "../../src/session/events/JsonlSessionEventStore.js";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import { buildConversationChain } from "../../src/session/transcript/TranscriptChain.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

const entry = (sequence: number, entryId = `e${sequence}`, parentEntryId: string | null = null): AgentTranscriptEntry => ({
  type: "session_metadata", sessionId: "s", turnId: "t", sequence, entryId,
  parentEntryId, createdAt: "now", metadata: { title: `${sequence}` },
});

test("an unconfirmed persistence subscriber fences new writes until an explicit validated restore", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-persistence-"));
  try {
    const persistence = new JsonlSessionPersistence({ path: join(directory, "s.jsonl") });
    const runtime = new SessionRuntime();
    let fail = true;
    runtime.subscribe(async item => {
      await persistence.append(item);
      if (fail) throw new Error("ack lost");
    }, { failureMode: "propagate" });
    await assert.rejects(runtime.append("s", "t", { type: "session_metadata", metadata: {} }), /ack lost/);
    await assert.rejects(runtime.append("s", "next", { type: "session_metadata", metadata: {} }), /unconfirmed/);
    const saved = await persistence.load();
    assert.deepEqual(saved.entries.map(item => item.sequence), [1]);
    assert.throws(() => runtime.restoreState({ sequence: 0, lastEntryId: null }), /does not match/);
    runtime.restore(saved.entries);
    fail = false;
    await runtime.append("s", "next", { type: "session_metadata", metadata: {} });
    assert.deepEqual((await persistence.load()).entries.map(item => item.sequence), [1, 2]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("restore cannot race pending appends or reset domain state with a cursor snapshot", async () => {
  const runtime = new SessionRuntime();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const subscription = runtime.subscribe(() => gate);
  const pending = runtime.append("s", "t", { type: "turn_started" });
  assert.throws(() => runtime.restore([]), /pending/);
  assert.throws(() => runtime.restoreState({ sequence: 0, lastEntryId: null }), /pending/);
  release();
  await pending;
  subscription.dispose();
  runtime.restoreState(runtime.snapshotState());
  await assert.rejects(runtime.append("s", "t", { type: "turn_started" }), /already|duplicate/);
  for (const state of [{ sequence: 0, lastEntryId: null }, { sequence: 10, lastEntryId: "foreign" }]) {
    assert.throws(() => runtime.restoreState(state), /does not match/);
  }
});

test("base, memory and JSONL facade restore/read/append retain the same original facts", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-facade-"));
  try {
    const seed = [entry(1)];
    for (const store of [new SessionRuntime(), new InMemorySessionEventStore(), new JsonlSessionEventStore({ path: join(directory, "s.jsonl") })]) {
      store.restore(seed);
      assert.deepEqual((await store.read()).entries, seed);
      await store.append("s", "t", { type: "session_metadata", metadata: { title: "2" } });
      const history = await store.read();
      assert.deepEqual(history.entries.map(item => item.sequence), [1, 2]);
      assert.deepEqual(history.entries[0], seed[0]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("cycles and duplicate IDs reject transactionally and chain returns diagnostics", () => {
  const runtime = new SessionRuntime();
  runtime.restore([entry(1)]);
  for (const entries of [[entry(1, "a", "b"), entry(2, "b", "a")], [entry(1, "a"), entry(2, "a")]]) {
    assert.throws(() => runtime.restore(entries), /cycle|unique/);
    assert.equal(runtime.snapshotState().lastEntryId, "e1");
    const chain = buildConversationChain(entries);
    assert.deepEqual(chain.chain, []);
    assert.equal(chain.diagnostics[0].severity, "error");
  }
  const orphans = buildConversationChain([entry(1, "a", "missing"), entry(2, "b", "a")]);
  assert.deepEqual(orphans.chain.map(item => item.entryId), ["a", "b"]);
  const branch = buildConversationChain([entry(1, "a"), entry(2, "b", "a"), entry(3, "c", "a"), entry(4, "d", "c")]);
  assert.deepEqual(branch.chain.map(item => item.entryId), ["a", "c", "d"]);
  const long = Array.from({ length: 12000 }, (_, index) => entry(index + 1, `e${index}`, index ? `e${index - 1}` : null));
  assert.equal(buildConversationChain(long).chain.length, long.length);
});
