import assert from "node:assert/strict";
import test from "node:test";
import { commitTranscript, CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { SessionEventDraft } from "../../../src/session/events/SessionEventStore.js";
import { InMemorySessionEventStore } from "../../../src/session/events/InMemorySessionEventStore.js";

const events: SessionEventDraft[] = [
  { type: "session_metadata", metadata: { title: "one" } },
  { type: "session_metadata", metadata: { tag: "two" } },
];
const descriptor = { sessionId: "s", turnId: "t", expectedEntries: events };

test("explicit owner recovery appends only the verified missing suffix, live and cold", async () => {
  for (const cold of [false, true]) {
    const writer = new InMemoryTranscriptWriter();
    await assert.rejects(commitTranscript(writer, "batch", events, async () => {
      await writer.recordSessionEvent("s", "t", events[0]);
      throw new Error("ack lost");
    }, descriptor), /ack lost/);
    const restoredStore = new InMemorySessionEventStore();
    if (cold) restoredStore.restore(writer.entries);
    const owner = cold ? new InMemoryTranscriptWriter({ eventStore: restoredStore }) : writer;
    if (cold) owner.queryCommitEntries = async () => writer.entries;
    const receipt = await commitTranscript(owner, "batch", events, async recovery => {
      assert.equal(recovery.nextEntryIndex, 1);
      for (const event of events.slice(recovery.nextEntryIndex)) await owner.recordSessionEvent("s", "t", event);
    }, descriptor);
    assert.equal(receipt.entries.length, 2);
    assert.equal(writer.entries.length, cold ? 1 : 2);
    assert.equal(receipt.receiptId, writer.entries[0].runtimeCommit!.receiptId);
  }
});

test("legacy cold records cannot prove completion, even with one entry", async () => {
  const writer = new InMemoryTranscriptWriter();
  await commitTranscript(writer, "old", events, () => writer.recordSessionEvent("s", "t", events[0]));
  const cold = new InMemoryTranscriptWriter();
  cold.queryCommitEntries = async () => writer.entries;
  let saves = 0;
  await assert.rejects(commitTranscript(cold, "old", events, () => { saves++; }), CommitResultUnknownError);
  assert.equal(saves, 0);
});

test("operation identity includes session and turn and conflicts cannot authorize a save", async () => {
  const writer = new InMemoryTranscriptWriter();
  const first = await commitTranscript(writer, "same", events, async () => {
    for (const event of events) await writer.recordSessionEvent("s", "t", event);
  }, descriptor);
  const second = await commitTranscript(writer, "same", events, async () => {
    for (const event of events) await writer.recordSessionEvent("other", "t", event);
  }, { ...descriptor, sessionId: "other" });
  assert.notEqual(first.receiptId, second.receiptId);
  await assert.rejects(commitTranscript(writer, "same", events, () => {}, {
    ...descriptor, expectedEntries: [events[1], events[0]],
  }), /conflict/);
  await assert.rejects(commitTranscript(writer, "wrong-scope", events,
    () => writer.recordSessionEvent("other", "t", events[0]), descriptor), /conflict/);
});

test("an empty owner query never retries an earlier failed operation", async () => {
  const writer = new InMemoryTranscriptWriter();
  let saves = 0;
  const save = () => { saves++; throw new Error("unconfirmed"); };
  await assert.rejects(commitTranscript(writer, "empty", events, save, descriptor), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.equal(error.outcome, "result_unknown");
    assert.match((error.cause as Error).message, /unconfirmed/);
    return true;
  });
  await assert.rejects(commitTranscript(writer, "empty", events, save, descriptor), CommitResultUnknownError);
  assert.equal(saves, 1);
});

test("full post-save acknowledgement loss recovers without another append", async () => {
  const writer = new InMemoryTranscriptWriter();
  await assert.rejects(commitTranscript(writer, "full", events, async () => {
    for (const event of events) await writer.recordSessionEvent("s", "t", event);
    throw new Error("ack lost");
  }, descriptor));
  let saves = 0;
  const receipt = await commitTranscript(writer, "full", events, () => { saves++; }, descriptor);
  assert.equal(receipt.entries.length, 2);
  assert.equal(saves, 0);
  assert.equal(writer.entries.length, 2);
});

test("corrupt, duplicate, extra and reordered recovered entries fail before owner callback", async () => {
  const writer = new InMemoryTranscriptWriter();
  await commitTranscript(writer, "complete", events, async () => {
    for (const event of events) await writer.recordSessionEvent("s", "t", event);
  }, descriptor);
  const entries = writer.entries;
  const variants = [
    [entries[1], entries[0]], [entries[0], entries[0]], [...entries, entries[1]],
    [{ ...entries[0], runtimeCommit: { ...entries[0].runtimeCommit!, input: "changed" } }],
    [{ ...entries[0], type: "session_metadata", metadata: { title: "wrong" } }],
  ];
  for (const invalid of variants) {
    const cold = new InMemoryTranscriptWriter();
    cold.queryCommitEntries = async () => invalid as typeof entries;
    let saves = 0;
    await assert.rejects(commitTranscript(cold, "complete", events, () => { saves++; }, descriptor), /conflict/);
    assert.equal(saves, 0);
  }
});

test("an owner cannot report a complete receipt for an incomplete or extra live batch", async () => {
  const writer = new InMemoryTranscriptWriter();
  await assert.rejects(commitTranscript(writer, "short", events,
    () => writer.recordSessionEvent("s", "t", events[0]), descriptor), CommitResultUnknownError);
  await assert.rejects(commitTranscript(writer, "long", events, async () => {
    for (const event of [...events, events[0]]) await writer.recordSessionEvent("s", "t", event);
  }, descriptor), /conflict/);
});

test("a failed owner query remains unknown and cannot invoke a save", async () => {
  const writer = new InMemoryTranscriptWriter();
  writer.queryCommitEntries = async () => { throw new Error("incomplete history"); };
  let saves = 0;
  await assert.rejects(commitTranscript(writer, "query", events, () => { saves++; }, descriptor), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.equal(error.outcome, "result_unknown");
    assert.match((error.cause as Error).message, /incomplete history/);
    return true;
  });
  assert.equal(saves, 0);
});
