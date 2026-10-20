import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { commitTranscript } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { appendLoopContext, bindLoopContext, commitContextCompaction, persistLoopMessage, recoverCommittedProjection } from "../../../src/agent/runtime/context/loopContext.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "saved" }] };
const descriptor = { sessionId: "s", turnId: "t", expectedEntries: [{ type: "durable_message" as const, message }] };

test("concurrent owner commits return exact entry receipts and replay never saves twice", async () => {
  const writer = new InMemoryTranscriptWriter();
  let saves = 0;
  const save = (id: string) => commitTranscript(writer, id, message, async () => {
    saves++;
    await writer.recordDurableMessage("s", "t", message);
  }, descriptor);
  const [first, second] = await Promise.all([save("one"), save("two")]);
  assert.deepEqual(first.entries.map(entry => entry.sequence), [1]);
  assert.deepEqual(second.entries.map(entry => entry.sequence), [2]);
  assert.equal(writer.entries[0].runtimeCommit?.receiptId, first.receiptId);
  assert.equal(writer.entries[1].runtimeCommit?.operationId, "two");
  assert.deepEqual(await save("one"), first);
  assert.equal(saves, 2);
  await assert.rejects(commitTranscript(writer, "one", { changed: true }, async () => { saves++; }, descriptor), /conflict/);
  assert.equal(saves, 2);
});

test("save failure preserves revision and a failed operation cannot be retried as new success", async () => {
  const writer = new InMemoryTranscriptWriter();
  let saves = 0;
  const fail = () => commitTranscript(writer, "failed", message, async () => { saves++; throw new Error("unknown write"); });
  await assert.rejects(fail(), /unknown write/);
  await assert.rejects(fail(), /unknown write/);
  assert.equal(saves, 1);
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [] }, host: {
    persistence: { commitMessage: async () => { throw new Error("save failed"); } },
  } };
  const store = new ContextStore([]); bindLoopContext(input, store);
  await assert.rejects(persistLoopMessage(input, message), /save failed/);
  assert.equal(store.snapshot().revision, 0);
  store.apply({ type: "append", messages: [message] }, { operationId: "after", actor: "test", reason: "released" }, 0);
});

test("reentrant owner submission shares one operation and receipts are deeply immutable", async () => {
  const writer = new InMemoryTranscriptWriter();
  let replay: Promise<unknown> | undefined;
  let saves = 0;
  const receipt = await commitTranscript(writer, "reentrant", message, async () => {
    saves++;
    replay = commitTranscript(writer, "reentrant", message, () => { saves++; }, descriptor);
    await writer.recordDurableMessage("s", "t", message);
  }, descriptor);
  assert.equal(await replay, receipt);
  assert.equal(saves, 1);
  assert.ok(Object.isFrozen(receipt.entries));
  assert.ok(Object.isFrozen(receipt.entries[0]));
});

test("uncloneable operation input fails before invoking persistence", async () => {
  let saves = 0;
  await assert.rejects(commitTranscript(new InMemoryTranscriptWriter(), "invalid", { callback() {} }, () => { saves++; }));
  assert.equal(saves, 0);
});

test("reopened owner restores exact receipt from its durable operation fact", async t => {
  const directory = await mkdtemp(join(tmpdir(), "receipt-reopen-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "transcript.jsonl");
  const original = new JsonlTranscriptWriter({ path });
  const receipt = await commitTranscript(original, "saved", message, () => original.recordDurableMessage("s", "t", message), descriptor);
  await original.close();
  const reopened = new JsonlTranscriptWriter({ path });
  let saves = 0;
  const recovered = await commitTranscript(reopened, "saved", message, () => { saves++; }, descriptor);
  assert.deepEqual(recovered, receipt);
  assert.equal(saves, 0);
  await assert.rejects(commitTranscript(reopened, "saved", { changed: true }, () => { saves++; }, descriptor), /conflict/);
  assert.equal(saves, 0);
  await reopened.close();
  await assert.rejects(commitTranscript(reopened, "new", message, () => reopened.recordDurableMessage("s", "t", message)), /closed/);
});

test("save reservation survives cancellation and links exactly one mutation to its receipt", async () => {
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [] }, host: { persistence: {
    commitMessage: async (_message, operationId) => ({ receiptId: "receipt", operationId, owner: "test", confirmation: "confirmation-only", entries: [] }),
  } } };
  const store = new ContextStore([]); bindLoopContext(input, store);
  await persistLoopMessage(input, message);
  assert.throws(() => store.apply({ type: "append", messages: [message] }, { operationId: "late", actor: "test", reason: "late" }, 0), /reserved/);
  appendLoopContext(input, [], [message], "test");
  assert.equal(store.receipts()[0].commitReceiptId, "receipt");
  assert.equal(store.snapshot().revision, 1);
});

test("committed projection failure records the original receipt and never saves again", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: r => records.push(r) });
  let saves = 0;
  await observation.run(async () => {
    const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [] }, host: { persistence: {
      commitMessage: async (_message, operationId) => { saves++; return { receiptId: "original", operationId, owner: "test", confirmation: "entries", entries: [] }; },
    } } };
    const store = new ContextStore([]); bindLoopContext(input, store);
    await persistLoopMessage(input, message);
    assert.throws(() => appendLoopContext(input, [], [{ role: "user", content: [{ type: "tool_result", toolCallId: "orphan", content: [] }] }], "test"), /differs/);
    assert.equal(store.snapshot().revision, 0);
    assert.deepEqual(recoverCommittedProjection(input), [message]);
    assert.equal(store.snapshot().revision, 1);
    assert.equal(store.receipts()[0].commitReceiptId, "original");
  });
  assert.equal(saves, 1);
  const failed = records.find(r => r.name === "committed_projection_failed");
  assert.equal((failed?.data.receipt as { receiptId: string }).receiptId, "original");
});

test("compaction recovery applies its saved candidate without a second replacement write", async () => {
  const writer = new InMemoryTranscriptWriter();
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [message] } };
  const store = new ContextStore([message]); bindLoopContext(input, store);
  const apply = store.apply.bind(store);
  store.apply = () => { throw new Error("projection failed"); };
  let saves = 0;
  await assert.rejects(commitContextCompaction(input, [message], operationId => commitTranscript(writer, operationId, [message], async () => {
    saves++;
    await writer.recordCompactionReplacement("s", "t", { kind: "compact", subtype: "compact_boundary", compactMetadata: { trigger: "auto", preTokens: 10 } }, [message]);
  }), "M08"), /projection failed/);
  assert.equal(store.snapshot().revision, 0);
  assert.throws(() => appendLoopContext(input, [], [message], "late"), /reconciliation/);
  store.apply = apply;
  assert.deepEqual(recoverCommittedProjection(input), [message]);
  assert.equal(saves, 1);
  assert.equal(writer.entries.length, 1);
  assert.equal(store.receipts()[0].commitReceiptId, writer.entries[0].runtimeCommit?.receiptId);
  assert.equal(store.snapshot().revision, 1);
});
