import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitTranscript, CommitResultUnknownError, confirmTranscriptCommitEntries } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { SessionEventDraft } from "../../../src/session/events/SessionEventStore.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const sessionId = "session";
const requestId = "request";
const operationId = `gateway:dialog-recovery:${requestId}`;
const turnId = operationId;
const request = { type: "user_dialog_request", requestId, dialogKind: "input",
  toolCallId: "tool-call", toolName: "request_user_input", prompt: "Answer" };
const input = { sessionId, requestId, request, result: { behavior: "answered", value: "original answer" } };
const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "Recovered answer: original answer" }],
  metadata: { synthetic: true, purpose: `gateway:dialog-recovery:${requestId}`, toolCallId: request.toolCallId } };
const timestamp = "2026-10-20T16:00:00.000Z";
const result: AgentTurnResult = { type: "aborted", sessionId, turnId, stopReason: "aborted_tools", usage: {},
  permissionDenials: [], turns: 0, startedAt: timestamp, completedAt: timestamp };
const events: SessionEventDraft[] = [{ type: "durable_message", message }, { type: "turn_result", result }];
const descriptor = { sessionId, turnId, expectedEntries: events };

for (const savedCount of [1, 2]) {
  test(`native recovered answer with ${savedCount} saved events reconciles cold without replaying the answer`, async t => {
    const root = await mkdtemp(join(tmpdir(), "A-dialog-receipt-"));
    const options = { projectRoot: root, pilotHome: root, sessionId };
    const source = createAgentProjectSessionStorage(options);
    let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
    t.after(async () => {
      await cold?.dispose();
      await source.dispose();
      await rm(root, { recursive: true, force: true });
    });
    await source.restore();
    const cause = new Error("Recovery acknowledgement lost");
    let uncertain: CommitResultUnknownError | undefined;
    await assert.rejects(commitTranscript(source.transcript, operationId, input, async () => {
      for (const event of events.slice(0, savedCount)) await source.transcript.recordSessionEvent(sessionId, turnId, event);
      throw cause;
    }, descriptor), error => {
      assert.ok(error instanceof CommitResultUnknownError);
      assert.equal(error.cause, cause);
      uncertain = error;
      return true;
    });
    assert.ok(uncertain);
    const original = await source.transcript.queryCommitEntries!(operationId);
    assert.equal(original.length, savedCount);
    assert.equal(original[0].runtimeCommit?.receiptId, uncertain.receipt.receiptId);
    await source.dispose();
    cold = createAgentProjectSessionStorage(options);
    await cold.restore();
    const before = await cold.transcript.queryCommitEntries!(operationId);
    const bytesBeforeQuery = await readFile(cold.transcriptPath!, "utf8");
    if (savedCount === 1) {
      assert.throws(() => confirmTranscriptCommitEntries(operationId, input, descriptor, before), /Incomplete/);
    } else {
      assert.equal(confirmTranscriptCommitEntries(operationId, input, descriptor, before).receiptId, uncertain.receipt.receiptId);
    }
    assert.equal(await readFile(cold.transcriptPath!, "utf8"), bytesBeforeQuery);
    const appended: string[] = [];
    const owner = cold;
    const receipt = await commitTranscript(owner.transcript, operationId, input, async recovery => {
      assert.equal(recovery.nextEntryIndex, savedCount);
      for (const event of events.slice(recovery.nextEntryIndex)) {
        appended.push(event.type);
        await owner.transcript.recordSessionEvent(sessionId, turnId, event);
      }
    }, descriptor);
    assert.equal(receipt.receiptId, uncertain.receipt.receiptId);
    assert.equal(receipt.confirmation, "entries");
    assert.deepEqual(appended, savedCount === 1 ? ["turn_result"] : []);
    const complete = await owner.transcript.queryCommitEntries!(operationId);
    assert.deepEqual(confirmTranscriptCommitEntries(operationId, input, descriptor, complete), receipt);
    assert.deepEqual(complete.map(entry => entry.type), ["durable_message", "turn_result"]);
    assert.equal((await owner.events.read()).entries.length, 2);
    assert.deepEqual(await commitTranscript(owner.transcript, operationId, structuredClone(input), () => {
      assert.fail("Repeated answer must not append or execute an effect");
    }, descriptor), receipt);
    await assert.rejects(commitTranscript(owner.transcript, operationId,
      { ...input, result: { behavior: "answered", value: "conflicting answer" } }, () => {
        assert.fail("Conflicting answer must not append or execute an effect");
      }, descriptor), /conflict/);
    await owner.dispose();
    cold = createAgentProjectSessionStorage(options);
    await cold.restore();
    const confirmed = await cold.transcript.queryCommitEntries!(operationId);
    assert.deepEqual(confirmTranscriptCommitEntries(operationId, input, descriptor, confirmed), receipt);
    const conflicting = { ...input, result: { behavior: "answered", value: "late conflict" } };
    await assert.rejects(commitTranscript(cold.transcript, operationId, conflicting, () => {
      assert.fail("Cold conflicting answer must not append");
    }, descriptor), error => error instanceof CommitResultUnknownError && /conflict/.test(String(error.cause)));
    assert.equal((await cold.events.read()).entries.length, 2);
  });
}

test("legacy purpose and an absent operation cannot prove a recovered answer receipt", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-dialog-legacy-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  await storage.restore();
  await storage.transcript.recordDurableMessage(sessionId, turnId, message);
  await storage.transcript.recordTurnResult(sessionId, turnId, result);
  const history = (await storage.events.read()).entries;
  assert.equal(history.length, 2);
  assert.equal((await storage.transcript.queryCommitEntries!(operationId)).length, 0);
  assert.throws(() => confirmTranscriptCommitEntries(operationId, input, descriptor, []), /Incomplete/);
  assert.throws(() => confirmTranscriptCommitEntries(operationId, input, descriptor, history), /conflict/);
});
