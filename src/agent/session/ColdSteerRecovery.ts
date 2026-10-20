import { isDeepStrictEqual } from "node:util";
import type { CanonicalMessage } from "../../model/index.js";
import { validateSessionEventLog } from "../../session/events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../../session/events/SessionDomainValidation.js";
import { AGENT_TRANSCRIPT_PROJECTION_NAMES, createAgentTranscriptProjectionRegistry,
  type AgentConversationProjectionResult } from "../../session/projection/AgentTranscriptProjections.js";
import { readCompactSnapshot } from "../../session/transcript/CompactSnapshot.js";
import { classifyDurableMessageEntry, type AgentTranscriptEntry } from "../../session/transcript/TranscriptEntry.js";
import { confirmTranscriptCommitEntries } from "../runtime/context/CommitReceipt.js";
import type { AgentLoopSavedSteer } from "../loop/AgentLoopInput.js";

export type VerifiedSavedSteer = AgentLoopSavedSteer;

export type ColdSteerFact = Readonly<{
  sourceTurnId: string;
  itemId: string;
  state: "pending" | "cancelled" | "discarded" | "claim_unknown" | "saved";
  projection?: "present" | "seeded" | "superseded";
}>;

export type ColdSteerSeed = {
  messages: CanonicalMessage[];
  messageEntries: Array<{ entryId: string; position: number } | null>;
  savedSteer: readonly VerifiedSavedSteer[];
  facts: readonly ColdSteerFact[];
};

/** Build only a current Context seed. This never resumes the source turn or acknowledges its mailbox. */
export function planColdSteerSeed(options: {
  sessionId: string;
  entries: readonly AgentTranscriptEntry[];
  conversation: AgentConversationProjectionResult;
  abortSignal?: AbortSignal;
}): ColdSteerSeed {
  options.abortSignal?.throwIfAborted();
  const { sessionId, entries, conversation } = options;
  if (entries.some(entry => entry.sessionId !== sessionId)) throw new Error("Cold Steer session scope conflict");
  validateSessionEventLog(entries);
  validateSessionDomainLog(entries);
  const items = new Map<string, { sourceTurnId: string; itemId: string; message?: CanonicalMessage;
    state: ColdSteerFact["state"]; saved?: AgentTranscriptEntry }>();
  for (const entry of entries) {
    if (entry.type === "inbox_mutation") {
      const key = JSON.stringify([entry.turnId, entry.itemId]);
      const prior = items.get(key);
      if (entry.mutation === "insert") {
        if (prior) throw new Error("Cold Steer duplicate item identity");
        items.set(key, { sourceTurnId: entry.turnId, itemId: entry.itemId, message: entry.message, state: "pending" });
      } else if (entry.mutation === "cancel" && !prior) {
        items.set(key, { sourceTurnId: entry.turnId, itemId: entry.itemId, state: "cancelled" });
      } else {
        if (!prior || prior.saved) throw new Error("Cold Steer mutation conflicts with saved item");
        prior.state = entry.mutation === "claim" ? "claim_unknown"
          : entry.mutation === "cancel" ? "cancelled" : "discarded";
      }
    } else if ((entry.type === "durable_message" || entry.type === "assistant_message" || entry.type === "tool_result_message")
      && entry.message.metadata?.queueItemId) {
      const itemId = entry.message.metadata.queueItemId;
      const prior = items.get(JSON.stringify([entry.turnId, itemId]));
      if (!prior || prior.state !== "claim_unknown" || prior.saved || prior.message?.role !== "user"
        || prior.message.metadata?.queueItemId !== itemId
        || !isDeepStrictEqual(withoutTimeline(prior.message), withoutTimeline(entry.message))) {
        throw new Error("Cold Steer saved candidate conflicts with original user input");
      }
      prior.state = "saved";
      prior.saved = entry;
    }
  }
  const saved = [...items.values()].filter(item => item.saved);
  const result: ColdSteerSeed = { messages: structuredClone(conversation.messages),
    messageEntries: structuredClone(conversation.messageEntries), savedSteer: [], facts: [] };
  const facts: ColdSteerFact[] = [];
  const verified: VerifiedSavedSteer[] = [];
  if (saved.length) {
    const original = createAgentTranscriptProjectionRegistry().project<AgentConversationProjectionResult>(
      AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation, entries);
    if (!isDeepStrictEqual(conversation.messages, original.messages)
      || !isDeepStrictEqual(conversation.messageEntries, original.messageEntries)
      || conversation.lastCompactBoundaryIndex !== original.lastCompactBoundaryIndex) {
      throw new Error("Cold Steer conversation mapping conflicts with original entries");
    }
  }
  const byId = new Map(entries.filter(entry => entry.entryId).map(entry => [entry.entryId!, entry]));
  const additions: Array<{ message: CanonicalMessage; entryId: string; sequence: number }> = [];
  for (const item of items.values()) {
    options.abortSignal?.throwIfAborted();
    const fact: ColdSteerFact = { sourceTurnId: item.sourceTurnId, itemId: item.itemId, state: item.state };
    if (!item.saved) { facts.push(fact); continue; }
    if (item.saved.type !== "durable_message" && item.saved.type !== "assistant_message"
      && item.saved.type !== "tool_result_message") throw new Error("Cold Steer saved entry is not a message");
    const message = item.saved.message;
    const operationId = `${item.sourceTurnId}:steer:${item.itemId}`;
    const found = entries.filter(entry => entry.runtimeCommit?.operationId === operationId);
    const receipt = confirmTranscriptCommitEntries(operationId, message, {
      sessionId, turnId: item.sourceTurnId,
      expectedEntries: [{ type: classifyDurableMessageEntry(message), message }],
    }, found);
    const ref = receipt.entries[0];
    const boundaryIndex = conversation.lastCompactBoundaryIndex;
    if (boundaryIndex >= 0 && entries.indexOf(item.saved) < boundaryIndex) {
      const boundary = entries[boundaryIndex];
      if (boundary?.type !== "control_boundary" || boundary.boundary.kind !== "compact"
        || !("subtype" in boundary.boundary) || boundary.boundary.subtype !== "compact_boundary"
        || (!readCompactSnapshot(boundary) && (!boundary.boundary.replacementMessages
          || !entries.some(entry => entry.type === "turn_result" && entry.turnId === boundary.turnId)))) {
        throw new Error("Cold Steer compact boundary is not an effective mapped replacement");
      }
      facts.push({ ...fact, projection: "superseded" });
      continue;
    }
    const positions = conversation.messageEntries.flatMap((entry, index) => entry?.entryId === ref.entryId ? [index] : []);
    if (positions.length) {
      const position = positions[0];
      if (positions.length !== 1 || conversation.messageEntries[position]?.position !== 0
        || !isDeepStrictEqual(conversation.messages[position], message)) throw new Error("Cold Steer entry projection conflict");
      facts.push({ ...fact, projection: "present" });
    } else {
      if (conversation.messages.some(candidate => candidate.metadata?.queueItemId === item.itemId)) {
        throw new Error("Cold Steer item has no exact entry mapping");
      }
      additions.push({ message, entryId: ref.entryId, sequence: ref.sequence });
      facts.push({ ...fact, projection: "seeded" });
    }
    verified.push(structuredClone({ sessionId, sourceTurnId: item.sourceTurnId, itemId: item.itemId, message, receipt }));
  }
  if (additions.length) {
    // Reordered snapshots need an explicit insertion mapping; sequence alone cannot reconstruct them.
    let previousSequence = 0, previousPosition = -1;
    const ordered = conversation.messages.map((message, index) => {
      const ref = conversation.messageEntries[index];
      const source = ref && byId.get(ref.entryId);
      if (!ref || !source || source.sequence < previousSequence
        || (source.sequence === previousSequence && ref.position <= previousPosition)) {
        throw new Error("Cold Steer insertion needs an exact ordered entry mapping");
      }
      previousPosition = ref.position;
      previousSequence = source.sequence;
      return { message, entryId: ref.entryId, sequence: source.sequence, position: ref.position };
    });
    ordered.push(...additions.map(entry => ({ ...entry, position: 0 })));
    ordered.sort((a, b) => a.sequence - b.sequence || a.position - b.position);
    result.messages = structuredClone(ordered.map(entry => entry.message));
    result.messageEntries = ordered.map(entry => ({ entryId: entry.entryId, position: entry.position }));
  }
  options.abortSignal?.throwIfAborted();
  return { ...result, savedSteer: verified, facts };
}

function withoutTimeline(message: CanonicalMessage): CanonicalMessage {
  const result = structuredClone(message);
  for (const block of result.content) delete block.timeline;
  return result;
}
