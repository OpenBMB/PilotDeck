import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext, rememberContextCommit, appendLoopContext, recoverCommittedProjection } from "../../../src/agent/runtime/context/loopContext.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { commitTranscript, type CommitReceipt } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { JsonlSessionEventStore } from "../../../src/session/events/JsonlSessionEventStore.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";
import { replayTranscriptEntries } from "../../../src/session/transcript/TranscriptReplay.js";
import { classifyDurableMessageEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import { createAgentTranscriptProjectionRegistry, AGENT_TRANSCRIPT_PROJECTION_NAMES,
  type AgentConversationProjectionResult } from "../../../src/session/projection/AgentTranscriptProjections.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "original guidance" }],
  metadata: { purpose: "mid_turn_steer", queueItemId: "item" } };
const descriptor = { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] };

for (const point of ["cancelled", "discarded", "claimed", "saved", "applied", "applied-completed"] as const) {
  test(`cold Steer ${point}: existing facts confirm only the saved candidate and never replay unknown apply`, async t => {
    const root = await mkdtemp(join(tmpdir(), "b-cold-steer-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const recorder = new AgentSessionEventRecorder(writer);
    await recorder.startTurn("s", "t");
    const mailbox = new SteerMailbox({ recordMutation: (turnId, mutation) => recorder.recordInboxMutation("s", turnId, mutation) });
    let projections = 0, saves = 0;
    const delivery = new TurnSteerDelivery("s", "t", {
      open: () => mailbox.start("t"), drain: () => mailbox.drain("t"), drainOrClose: () => mailbox.drainOrClose("t"),
      claim: id => mailbox.claim("t", id), ack: id => mailbox.ack("t", id), close: () => mailbox.close("t"),
    }, (candidate, itemId) => commitTranscript(writer, `t:steer:${itemId}`, candidate, async () => {
      saves++; await writer.recordDurableMessage("s", "t", candidate);
    }, descriptor), () => { projections++; });
    delivery.open();
    await mailbox.enqueue("t", { itemId: "item", message });
    const saved = point === "saved" || point === "applied" || point === "applied-completed";
    const applied = point === "applied" || point === "applied-completed";
    const completed = point === "applied-completed";
    let receipt: CommitReceipt | undefined;
    if (point === "cancelled") assert.deepEqual(await mailbox.cancel("t", "item"), { cancelled: true });
    else if (point === "discarded") await delivery.close();
    else {
      await delivery.host.drainSteerMessages!();
      if (!saved) await mailbox.claim("t", "item");
      else {
        const committed = await delivery.host.commitSteerMessage!("item", message);
        receipt = committed.receipt;
        const beforeApply = await readFile(path, "utf8");
        if (applied) delivery.host.onSteerApplied!("item", committed.message);
        assert.equal(await readFile(path, "utf8"), beforeApply, "live apply/ack has no separate durable confirmation");
      }
    }
    if (completed) await recorder.completeTurn({ type: "success", sessionId: "s", turnId: "t", stopReason: "completed",
      turns: 1, permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now" });
    await writer.close();
    const bytes = await readFile(path, "utf8");
    const history = await readTranscript(path);
    assert.equal(history.diagnostics.filter(diagnostic => diagnostic.severity === "error").length, 0);
    assert.deepEqual(history.entries.filter(entry => entry.type === "inbox_mutation").map(entry => entry.mutation),
      ["insert", point === "cancelled" ? "cancel" : point === "discarded" ? "discard" : "claim"]);
    const replay = replayTranscriptEntries(history.entries);
    assert.deepEqual(replay.messages, completed ? [message] : []);
    assert.equal(replay.diagnostics.length, saved && !completed ? 1 : 0);
    const conversation = createAgentTranscriptProjectionRegistry().project<AgentConversationProjectionResult>(
      AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation, history.entries);
    const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: conversation.messages,
      messageEntries: conversation.messageEntries } };
    const context = new ContextStore(input.turn.messages, undefined, { entries: input.turn.messageEntries });
    bindLoopContext(input, context);
    assert.throws(() => recoverCommittedProjection(input), /No committed projection to recover/);
    const store = new JsonlSessionEventStore({ path });
    store.restore(history.entries);
    const cold = new JsonlTranscriptWriter({ path, eventStore: store });
    try {
      const found = await cold.queryCommitEntries("t:steer:item");
      assert.equal(found.length, saved ? 1 : 0);
      let recoverySaves = 0;
      if (found.length) {
        // Explicit recovery checks the exact saved operation; an empty query is never retried here.
        const restored = await commitTranscript(cold, "t:steer:item", message, () => { recoverySaves++; }, descriptor);
        assert.equal(restored.receiptId, receipt!.receiptId);
        assert.deepEqual(restored.entries, receipt!.entries);
        assert.deepEqual(restored, receipt);
        assert.equal(restored.confirmation, "entries");
        const reconcile = () => {
          // Check native entry identity before applying; text equality cannot prove prior projection.
          const ref = restored.entries[0];
          const prior = context.snapshot().messages.filter(value =>
            value.messageId === `${context.snapshot().contextId}:entry:${ref.entryId}:0`);
          const linked = context.receipts().some(value => value.operationId === restored.operationId
            && value.commitReceiptId === restored.receiptId);
          if (prior.length || linked) {
            assert.equal(context.messages().filter(value => value.metadata?.queueItemId === "item").length, 1);
            assert.deepEqual(prior[0]?.value ?? context.messages()[0], message);
            return;
          }
          rememberContextCommit(input, restored, undefined, [message], [message]);
          appendLoopContext(input, context.messages(), [message], "cold-steer-reconciliation");
        };
        reconcile();
        reconcile();
        assert.deepEqual(context.messages(), [message]);
        assert.equal(context.snapshot().revision, completed ? 0 : 1);
        assert.equal(context.receipts().length, completed ? 0 : 1);
        // This harness supplies the missing local assembly; it never confirms an old apply or ack.
      }
      assert.equal(recoverySaves, 0);
      assert.equal(await readFile(path, "utf8"), bytes);
      const freshMailbox = new SteerMailbox();
      freshMailbox.start("t");
      assert.deepEqual(await freshMailbox.drain("t"), []);
      await assert.rejects(freshMailbox.claim("t", "item"), /not offered/);
      assert.equal(saves, saved ? 1 : 0);
      assert.equal(projections, applied ? 1 : 0);
      if (!saved) assert.deepEqual(context.messages(), []);
    } finally { await cold.close(); }
  });
}
