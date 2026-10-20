import assert from "node:assert/strict";
import test from "node:test";
import { commitTranscript, type CommitReceipt } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "saved" }] };

test("a commit receipt includes only entries written by its operation owner", async () => {
  const owner = new InMemoryTranscriptWriter();
  const other = new InMemoryTranscriptWriter();
  const receipt = await commitTranscript(owner, "parent", message, async () => {
    await other.recordDurableMessage("other", "other-turn", message);
    await owner.recordDurableMessage("parent", "parent-turn", message);
  });
  assert.deepEqual(receipt.entries, [{ entryId: owner.entries[0].entryId, sequence: 1, recordKind: "durable_message" }]);
  assert.equal(other.entries[0].runtimeCommit, undefined);
  assert.equal(owner.entries[0].runtimeCommit?.receiptId, receipt.receiptId);
});

test("nested writer commitments retain their independent owner scopes", async () => {
  const parent = new InMemoryTranscriptWriter();
  const child = new InMemoryTranscriptWriter();
  let childReceipt: CommitReceipt | undefined;
  const parentReceipt = await commitTranscript(parent, "parent", message, async () => {
    childReceipt = await commitTranscript(child, "child", message,
      () => child.recordDurableMessage("child", "child-turn", message));
    await parent.recordDurableMessage("parent", "parent-turn", message);
  });
  assert.ok(childReceipt);
  assert.equal(child.entries[0].runtimeCommit?.receiptId, childReceipt.receiptId);
  assert.equal(parentReceipt.entries.length, 1);
  assert.notEqual(childReceipt.receiptId, parentReceipt.receiptId);
});
