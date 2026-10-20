import assert from "node:assert/strict";
import test from "node:test";
import { ContextStore, validateCompletedToolProjection } from "../../../src/agent/runtime/context/ContextStore.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { readMessageEntries } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";

const message = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }], metadata: { forkCarryover: { sourceSessionId: "original" } } });
const actor = (operationId: string) => ({ operationId, actor: "test", reason: "test" });

test("sidecar history identity rejects malformed mappings and filters empty messages with their entry", () => {
  const messages = [message("hello"), { role: "assistant", content: [] }, message("next")];
  const entries = [{ entryId: "first", position: 0 }, { entryId: "empty", position: 0 }, null];
  assert.deepEqual(readMessageEntries(messages, entries), [entries[0], null]);
  for (const invalid of [[], [undefined, null, null], [{ entryId: "e", position: -1 }, null, null], [{ position: 0 }, null, null]]) {
    assert.throws(() => readMessageEntries(messages, invalid), /mapping/);
  }
});

test("Context owns deep isolated values and distinguishes duplicate initial messages", () => {
  const input = [message("same"), message("same")];
  const store = new ContextStore(input);
  assert.notEqual(store.snapshot().messages[0].messageId, store.snapshot().messages[1].messageId);
  input[0].content.length = 0;
  assert.equal(store.snapshot().messages[0].value.content.length, 1);
  assert.throws(() => { (store.snapshot().messages[0].value.metadata!.forkCarryover as { sourceSessionId: string }).sourceSessionId = "changed"; });
  const copy = store.messages(); copy[0].content.length = 0;
  assert.equal(store.messages()[0].content.length, 1);
});

test("initial entry mappings distinguish positions and reject duplicate identities", () => {
  const values = [message("first"), message("second")];
  const entries = [{ entryId: "entry", position: 0 }, { entryId: "entry", position: 1 }];
  const store = new ContextStore(values, undefined, { entries });
  assert.notEqual(store.snapshot().messages[0].messageId, store.snapshot().messages[1].messageId);
  assert.throws(() => new ContextStore(values, undefined, { entries: [entries[0], entries[0]] }), /mapping/);
  for (const entry of [{ entryId: "", position: 0 }, { entryId: "entry", position: -1 },
    { entryId: "entry", position: 0.5 }, { entryId: "entry", position: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.throws(() => new ContextStore([values[0]], undefined, { entries: [entry] }), /mapping/);
  }
});

test("explicit sources preserve logical identity and versions; split, merge and unmapped replacement allocate new IDs", () => {
  const store = new ContextStore([message("a"), message("b")]);
  const [a, b] = store.snapshot().messages;
  store.apply({ type: "replace", messages: [message("changed"), message("b")], sources: [
    { outputIndex: 0, sources: [a] }, { outputIndex: 1, sources: [b] },
  ] }, actor("replace"), 0);
  assert.equal(store.snapshot().messages[0].messageId, a.messageId);
  assert.equal(store.snapshot().messages[0].version, 2);
  assert.equal(store.snapshot().messages[1].version, 1);
  const current = store.snapshot().messages[0];
  store.apply({ type: "replace", messages: [message("x"), message("y")], sources: [
    { outputIndex: 0, sources: [current] }, { outputIndex: 1, sources: [current] },
  ] }, actor("split"), 1);
  assert.ok(store.snapshot().messages.every(m => m.messageId !== current.messageId));
  const refs = store.snapshot().messages;
  const receipt = store.apply({ type: "compact", messages: [message("summary")], sources: [{ outputIndex: 0, sources: refs }], commitReceiptId: "saved" }, actor("compact"), 2);
  assert.equal(receipt.commitReceiptId, "saved");
  assert.ok(refs.every(m => m.messageId !== store.snapshot().messages[0].messageId));
  const old = store.snapshot().messages[0];
  store.apply({ type: "replace", messages: [message("summary")], sources: [] }, actor("unmapped"), 3);
  assert.notEqual(store.snapshot().messages[0].messageId, old.messageId);
});

test("conflict, replay, invalid sources and orphan results never mutate revision or facts", () => {
  const store = new ContextStore([]);
  const operation = { type: "append" as const, messages: [message("a")] };
  store.apply(operation, actor("one"), 0);
  assert.throws(() => store.apply(operation, actor("one"), 1), /already applied/);
  assert.throws(() => store.apply(operation, actor("two"), 0), /conflict/);
  assert.throws(() => store.apply({ type: "replace", messages: [message("a")], sources: [{ outputIndex: 0, sources: [{ messageId: "missing", version: 1 }] }] }, actor("bad"), 1), /source/);
  assert.throws(() => store.apply({ type: "append", messages: [{ role: "user", content: [{ type: "tool_result", toolCallId: "missing", content: [] }] }] }, actor("orphan"), 1), /Unpaired/);
  assert.equal(store.snapshot().revision, 1);
  assert.equal(store.receipts().length, 1);
});

test("pending tool calls remain legal and a reserved revision cannot be overtaken during saving", () => {
  const store = new ContextStore([{ role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] }]);
  const release = store.reserve("save", 0);
  assert.throws(() => store.apply({ type: "append", messages: [message("late")] }, actor("late"), 0), /reserved/);
  store.apply({ type: "append", messages: [{ role: "user", content: [{ type: "tool_result", toolCallId: "call", content: [] }] }] }, actor("save"), 0);
  release();
  assert.equal(store.snapshot().revision, 1);
});

test("a stale release cannot clear a later reservation for the same operation", () => {
  const store = new ContextStore([]);
  const releaseFirst = store.reserve("save", 0);
  releaseFirst();
  const releaseSecond = store.reserve("save", 0);
  releaseFirst();
  assert.throws(() => store.apply({ type: "append", messages: [message("late")] }, actor("late"), 0), /reserved/);
  releaseSecond();
  store.apply({ type: "append", messages: [message("after")] }, actor("after"), 0);
  assert.equal(store.snapshot().revision, 1);
});

test("persisted tool-result references close pairs and reject orphans and duplicates", () => {
  const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] };
  const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result_reference", toolCallId: "call",
    path: "/tmp/result.txt", originalBytes: 100, preview: "preview", hasMore: true }] };
  assert.doesNotThrow(() => validateCompletedToolProjection([call, result]));
  assert.throws(() => new ContextStore([result]), /Unpaired/);
  assert.throws(() => new ContextStore([call, result, result]), /Unpaired/);
});
