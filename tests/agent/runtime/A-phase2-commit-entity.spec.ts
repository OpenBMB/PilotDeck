import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitTranscript, CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import type { EntityChange } from "../../../src/agent/runtime/observation/EntityTracking.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "saved once" }] };
const descriptor = { sessionId: "session", turnId: "turn", expectedEntries: [{ type: "durable_message" as const, message }] };

test("native commit entity retains the original receipt and saves once across repeated submission and cold confirmation", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-commit-entity-"));
  const path = join(root, "transcript.jsonl");
  const writer = new JsonlTranscriptWriter({ path });
  let cold: JsonlTranscriptWriter | undefined;
  t.after(async () => {
    await cold?.close();
    await writer.close();
    await rm(root, { recursive: true, force: true });
  });
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ projectId: "project", sessionId: "session", turnId: "turn",
    operationId: "outer-operation" }, { emit: record => records.push(record) });
  let saves = 0;
  const submit = () => observation.run(() => commitTranscript(writer, "commit-operation", message, async () => {
    saves++;
    await writer.recordDurableMessage("session", "turn", message);
  }, descriptor));
  const receipt = await submit();
  assert.equal(await submit(), receipt);
  assert.equal(saves, 1);
  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.name, "operation.committed");
  assert.deepEqual(record.data.receipt, receipt);
  assert.deepEqual(record.data.entityChange, { entity: { type: "session.commit", id: "commit-operation",
    owner: "transcript", scope: "session" }, action: "commit", phase: "confirmed", receiptId: receipt.receiptId });
  assert.deepEqual(record.correlation, observation.correlation);
  assert.equal(receipt.confirmation, "entries");
  assert.equal(receipt.entries.length, 1);
  await writer.close();
  cold = new JsonlTranscriptWriter({ path });
  const recovered = await commitTranscript(cold, "commit-operation", message, () => { saves++; }, descriptor);
  assert.deepEqual(recovered, receipt);
  const entries = await cold.queryCommitEntries("commit-operation");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].runtimeCommit?.receiptId, (record.data.entityChange as EntityChange).receiptId);
  assert.equal(saves, 1);
  assert.equal(records.length, 1);
});

test("native acknowledgement loss remains result_unknown with the owner's receipt and no confirmed entity", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-commit-unknown-"));
  const writer = new JsonlTranscriptWriter({ path: join(root, "transcript.jsonl") });
  t.after(async () => {
    await writer.close();
    await rm(root, { recursive: true, force: true });
  });
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "session", turnId: "turn", operationId: "outer" },
    { emit: record => records.push(record) });
  const cause = new Error("native acknowledgement lost");
  let saves = 0;
  let unknown: CommitResultUnknownError | undefined;
  await assert.rejects(observation.run(() => commitTranscript(writer, "unknown-operation", message, async () => {
    saves++;
    await writer.recordDurableMessage("session", "turn", message);
    throw cause;
  }, descriptor)), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    assert.equal(error.cause, cause);
    assert.equal(error.outcome, "result_unknown");
    unknown = error;
    return true;
  });
  assert.ok(unknown);
  assert.equal(saves, 1);
  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.name, "operation.commit-unconfirmed");
  assert.equal(record.data.confirmation, "unknown");
  assert.deepEqual(record.correlation, observation.correlation);
  assert.deepEqual(record.data.entityChange, { entity: { type: "session.commit", id: "unknown-operation",
    owner: "transcript", scope: "session" }, action: "commit", phase: "result_unknown" });
  assert.equal(unknown.receipt.confirmation, "unknown");
  const entries = await writer.queryCommitEntries("unknown-operation");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].runtimeCommit?.receiptId, unknown.receipt.receiptId);
  assert.equal(records.some(row => (row.data.entityChange as EntityChange).phase === "confirmed"), false);
});
