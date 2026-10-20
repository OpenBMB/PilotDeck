import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import { commitTranscript, type CommitReceipt } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { classifyDurableMessageEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

for (const state of ["discarded", "claimed", "saved", "applied"] as const) {
  test(`native cold Steer ${state} exposes original item facts without inventing applied confirmation`, async () => {
    const root = await mkdtemp(join(tmpdir(), "cold-steer-"));
    const sessionId = "session", turnId = "turn", itemId = "item";
    const operationId = `${turnId}:steer:${itemId}`;
    const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "guidance" }], metadata: { queueItemId: itemId } };
    const descriptor = { sessionId, turnId, expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] };
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let saves = 0, projections = 0, acks = 0;
    let originalReceipt: CommitReceipt | undefined;
    try {
      await storage.restore();
      const recorder = new AgentSessionEventRecorder(storage.transcript);
      await recorder.startTurn(sessionId, turnId);
      const mailbox = new SteerMailbox({ recordMutation: (turn, mutation) => recorder.recordInboxMutation(sessionId, turn, mutation) });
      const delivery = new TurnSteerDelivery(sessionId, turnId, {
        open: () => mailbox.start(turnId), drain: () => mailbox.drain(turnId),
        drainOrClose: () => mailbox.drainOrClose(turnId), claim: id => mailbox.claim(turnId, id),
        ack: id => { acks++; return mailbox.ack(turnId, id); }, close: () => mailbox.close(turnId),
      }, candidate => commitTranscript(storage.transcript, operationId, candidate, async () => {
        saves++;
        await storage.transcript.recordDurableMessage(sessionId, turnId, candidate);
      }, descriptor), () => { projections++; });
      delivery.open();
      assert.deepEqual(await mailbox.enqueue(turnId, { itemId, message }), { accepted: true });
      if (state === "discarded") await delivery.close();
      else {
        await delivery.host.drainSteerMessages!();
        if (state === "claimed") await mailbox.claim(turnId, itemId);
        else {
          const saved = await delivery.host.commitSteerMessage!(itemId, message);
          originalReceipt = saved.receipt;
          if (state === "applied") {
            delivery.host.onSteerApplied!(itemId, saved.message);
            await delivery.close();
          }
        }
      }
      await storage.dispose();
      const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      try {
        await cold.restore();
        const entries = (await cold.persistence.load()).entries;
        const mutations = entries.filter(entry => entry.type === "inbox_mutation");
        assert.deepEqual(mutations.map(entry => [entry.mutation, entry.itemId]),
          [["insert", itemId], [state === "discarded" ? "discard" : "claim", itemId]]);
        const found = await cold.transcript.queryCommitEntries!(operationId);
        assert.equal(found.length, state === "saved" || state === "applied" ? 1 : 0);
        if (originalReceipt) {
          assert.deepEqual(found[0]!.runtimeCommit?.input, message);
          const restored = await commitTranscript(cold.transcript, operationId, message,
            () => { saves++; throw new Error("cold confirmed item must not be saved again"); }, descriptor);
          assert.deepEqual(restored, originalReceipt);
        }
        // Saving consumes the domain claim; applying/acking adds no durable item fact.
        assert.deepEqual(entries.map(entry => entry.type), state === "saved" || state === "applied"
          ? ["turn_started", "inbox_mutation", "inbox_mutation", "durable_message"]
          : ["turn_started", "inbox_mutation", "inbox_mutation"]);
        assert.equal(saves, state === "saved" || state === "applied" ? 1 : 0);
        assert.equal(projections, state === "applied" ? 1 : 0);
        assert.equal(acks, state === "applied" ? 1 : 0);
        assert.equal(found.every(entry => entry.sessionId === sessionId && entry.turnId === turnId), true);
      } finally { await cold.dispose(); }
    } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
  });
}
