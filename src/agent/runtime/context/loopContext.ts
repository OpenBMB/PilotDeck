import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentLoopInput } from "../../loop/AgentLoopInput.js";
import { classifyDurableMessageEntry } from "../../../session/transcript/TranscriptEntry.js";
import { ContextStore, type ContextOperation, type SourceMapping } from "./ContextStore.js";
import { CommitResultUnknownError, type CommitReceipt } from "./CommitReceipt.js";
import { RuntimeObservation } from "../observation/RuntimeObservation.js";
import { logLoopCatch } from "../../loop/catchLogging.js";

const contexts = new WeakMap<AgentLoopInput, ContextStore>();
const pendingReceipts = new WeakMap<AgentLoopInput, { receipt: CommitReceipt; messages?: CanonicalMessage[]; submitted?: CanonicalMessage[]; release?: () => void }>();
const failedProjections = new WeakMap<AgentLoopInput, { receipt: CommitReceipt; operation: ContextOperation; actor: string; revision: number }>();
const unconfirmedCommits = new WeakMap<AgentLoopInput, CommitReceipt>();
function rememberUnknownError(input: AgentLoopInput, error: unknown): void {
  if (error instanceof CommitResultUnknownError) unconfirmedCommits.set(input, structuredClone(error.receipt));
}
export function bindLoopContext(input: AgentLoopInput, store: ContextStore): void { contexts.set(input, store); }
export function readLoopContext(input: AgentLoopInput): ContextStore | undefined { return contexts.get(input); }

/** Verify the host's final seed without resuming a source turn or mutating Context. */
export function verifySeededSteerProjections(input: AgentLoopInput): void {
  const saved = input.turn.savedSteer;
  if (saved === undefined || (Array.isArray(saved) && saved.length === 0)) return;
  const invalid = () => Object.assign(new Error("Saved Steer recovery conflicts with the final Context entry mapping or candidate."),
    { code: "INVALID_SAVED_STEER_INPUT" });
  if (!Array.isArray(saved)) throw invalid();
  const store = contexts.get(input);
  const snapshot = store?.snapshot();
  const entries = input.turn.messageEntries;
  if (!snapshot || !entries || entries.length !== snapshot.messages.length) throw invalid();
  const items = new Set<string>();
  const refs = new Set<string>();
  const receipts = new Set<string>();
  const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
  for (const item of saved) {
    if (item?.receipt?.confirmation === "unknown") throw new CommitResultUnknownError(item.receipt);
    const receipt = item?.receipt;
    const ref = receipt?.entries?.[0];
    const identity = JSON.stringify([item?.sourceTurnId, item?.itemId]);
    if (!item || item.sessionId !== input.turn.sessionId || !text(item.sourceTurnId) || !text(item.itemId)
      || item.message?.role !== "user" || !Array.isArray(item.message.content)
      || item.message.metadata?.queueItemId !== item.itemId
      || !receipt || receipt.confirmation !== "entries" || receipt.owner !== "transcript"
      || !text(receipt.receiptId) || receipt.operationId !== `${item.sourceTurnId}:steer:${item.itemId}`
      || !Array.isArray(receipt.entries) || receipt.entries.length !== 1 || !ref || !text(ref.entryId)
      || !Number.isSafeInteger(ref.sequence) || ref.sequence <= 0
      || ref.recordKind !== classifyDurableMessageEntry(item.message)
      || items.has(identity) || refs.has(ref.entryId) || receipts.has(receipt.receiptId)) throw invalid();
    const positions: number[] = entries.flatMap((entry, index) => entry?.entryId === ref.entryId ? [index] : []);
    const position = positions[0];
    const current = snapshot.messages[position];
    if (positions.length !== 1 || entries[position]?.position !== 0
      || current?.messageId !== `${snapshot.contextId}:entry:${ref.entryId}:0`
      || !isDeepStrictEqual(current.value, item.message)) throw invalid();
    items.add(identity); refs.add(ref.entryId); receipts.add(receipt.receiptId);
  }
  // Publish associations only after the complete set passes; observations are not recovery authority.
  for (const item of saved) RuntimeObservation.current()?.record("commit", "context.saved-steer-linked", {
    receipt: item.receipt, sessionId: item.sessionId, sourceTurnId: item.sourceTurnId, itemId: item.itemId,
    contextId: snapshot.contextId, revision: snapshot.revision, projection: "present",
  });
}

export function appendLoopContext(input: AgentLoopInput, fallback: CanonicalMessage[], messages: readonly CanonicalMessage[], actor: string): CanonicalMessage[] {
  const unconfirmed = unconfirmedCommits.get(input);
  if (unconfirmed) throw new CommitResultUnknownError(unconfirmed);
  if (failedProjections.has(input)) throw new Error("A committed Context projection requires reconciliation");
  const store = contexts.get(input);
  const pending = pendingReceipts.get(input);
  const receipt = pending?.receipt;
  pendingReceipts.delete(input);
  try {
    if (pending?.messages && !isDeepStrictEqual(messages, pending.messages)
      && !isDeepStrictEqual(messages, pending.submitted)) throw new Error("Saved Context candidate differs from projection");
    const candidate = pending?.messages ?? messages;
    if (!store) return [...fallback, ...structuredClone(candidate)];
    store.apply({ type: "append", messages: candidate, ...(receipt ? { commitReceiptId: receipt.receiptId } : {}) },
      { operationId: receipt?.operationId ?? randomUUID(), actor, reason: "append" }, store.snapshot().revision);
  } catch (error) {
    logLoopCatch("loop-context:append", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
    if (receipt && store) failedProjections.set(input, { receipt, operation: { type: "append", messages: pending?.messages ?? structuredClone(messages), commitReceiptId: receipt.receiptId },
      actor, revision: store.snapshot().revision });
    if (receipt) RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", {
      receipt, targetRevision: store ? store.snapshot().revision + 1 : undefined, operation: { type: "append", messages } });
    throw error;
  } finally { pending?.release?.(); }
  if (receipt) RuntimeObservation.current()?.record("commit", "context.commit-linked", { receipt,
    contextId: store?.snapshot().contextId, revision: store?.snapshot().revision });
  return store!.messages();
}

export function rememberContextCommit(input: AgentLoopInput, receipt: CommitReceipt, release?: () => void, messages?: CanonicalMessage[], submitted?: CanonicalMessage[]): void {
  requireConfirmedCommit(input, receipt);
  pendingReceipts.set(input, { receipt, release, messages: messages ? structuredClone(messages) : undefined,
    submitted: submitted ? structuredClone(submitted) : undefined });
}

function requireConfirmedCommit(input: AgentLoopInput, receipt: CommitReceipt): void {
  if (receipt.confirmation !== "unknown") return;
  const stable = structuredClone(receipt);
  unconfirmedCommits.set(input, stable);
  RuntimeObservation.current()?.record("diagnostic", "operation.commit-unconfirmed", { receipt: stable });
  throw new CommitResultUnknownError(stable);
}

/** Reconcile only the saved candidate. This path has no persistence capability. */
export function recoverCommittedProjection(input: AgentLoopInput): CanonicalMessage[] {
  const failed = failedProjections.get(input);
  const store = contexts.get(input);
  if (!failed || !store) throw new Error("No committed projection to recover");
  store.apply(failed.operation, { operationId: failed.receipt.operationId, actor: failed.actor, reason: "recover-committed-projection" }, failed.revision);
  failedProjections.delete(input);
  return store.messages();
}

function assertProjectionReady(input: AgentLoopInput): void {
  const unconfirmed = unconfirmedCommits.get(input);
  if (unconfirmed) throw new CommitResultUnknownError(unconfirmed);
  if (failedProjections.has(input)) throw new Error("A committed Context projection requires reconciliation");
  if (pendingReceipts.has(input)) throw new Error("A committed Context projection is still pending");
}

export async function commitLoopSteer(input: AgentLoopInput, itemId: string, message: CanonicalMessage) {
  assertProjectionReady(input);
  const candidate = structuredClone(message);
  const submitted = structuredClone(candidate);
  const store = contexts.get(input);
  const revision = store?.snapshot().revision;
  store?.validate({ type: "append", messages: [candidate] }, revision!);
  const reservation = randomUUID();
  const release = store?.reserve(reservation, revision!);
  try {
    const committed = await input.host!.steer!.commitSteerMessage!(itemId, candidate);
    requireConfirmedCommit(input, committed.receipt);
    // The owner chooses its operation ID. Transfer the reservation without an async gap.
    release?.();
    const finalRelease = store?.reserve(committed.receipt.operationId, revision!);
    rememberContextCommit(input, committed.receipt, finalRelease, [committed.message], [submitted]);
    return committed;
  } catch (error) {
    logLoopCatch("loop-context:steer", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
    rememberUnknownError(input, error); release?.(); throw error;
  }
}

export async function commitContextCompaction(input: AgentLoopInput, messages: CanonicalMessage[],
  save: (operationId: string, candidate: CanonicalMessage[]) => Promise<CommitReceipt | void>, actor: string): Promise<CanonicalMessage[]> {
  assertProjectionReady(input);
  const store = contexts.get(input);
  const operationId = randomUUID();
  const revision = store?.snapshot().revision;
  const sources = messages.map((_message, outputIndex) => ({ outputIndex,
    sources: store?.snapshot().messages.map(({ messageId, version }) => ({ messageId, version })) ?? [] }));
  const candidate = structuredClone(messages);
  const operation: ContextOperation = { type: "compact", messages: candidate, sources, commitReceiptId: "pending" };
  store?.validate(operation, revision!);
  const release = store?.reserve(operationId, revision!);
  let receipt: CommitReceipt | undefined;
  try {
    receipt = await save(operationId, candidate) ?? { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
      confirmation: input.host?.persistence?.onCompactPersisted ? "confirmation-only" : "not-persisted" };
    requireConfirmedCommit(input, receipt);
    if (store) store.apply({ ...operation, commitReceiptId: receipt.receiptId }, { operationId, actor, reason: "compact" }, revision!);
    RuntimeObservation.current()?.record("commit", "context.compaction-linked", { receipt,
      contextId: store?.snapshot().contextId, revision: store?.snapshot().revision });
    return store?.messages() ?? structuredClone(candidate);
  } catch (error) {
    logLoopCatch("loop-context:compact", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId });
    rememberUnknownError(input, error);
    if (receipt && receipt.confirmation !== "unknown") failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! });
    if (receipt && receipt.confirmation !== "unknown") RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt,
      targetRevision: revision! + 1, operation });
    throw error;
  } finally { release?.(); }
}

export async function persistLoopMessage(input: AgentLoopInput, message: CanonicalMessage): Promise<CommitReceipt> {
  assertProjectionReady(input);
  const candidate = structuredClone(message);
  const submitted = structuredClone(candidate);
  const persistence = input.host?.persistence;
  const operationId = randomUUID();
  const store = contexts.get(input);
  const revision = store?.snapshot().revision;
  if (store) store.validate({ type: "append", messages: [candidate] }, revision!);
  const release = store?.reserve(operationId, revision!);
  try {
    let receipt: CommitReceipt;
    if (persistence?.commitMessage) receipt = await persistence.commitMessage(candidate, operationId);
    else {
      await persistence?.onDurableMessage?.(candidate);
      receipt = { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
        confirmation: persistence?.onDurableMessage ? "confirmation-only" : "not-persisted" };
    }
    rememberContextCommit(input, receipt, release, [candidate], [submitted]);
    RuntimeObservation.current()?.record("commit", "operation.committed", { receipt });
    return receipt;
  } catch (error) {
    logLoopCatch("loop-context:persist-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId });
    rememberUnknownError(input, error); release?.(); throw error;
  }
}

/** Save one result and apply its complete candidate under the same revision reservation. */
export async function persistProjectedLoopMessage(input: AgentLoopInput, base: CanonicalMessage[],
  message: CanonicalMessage, actor: string): Promise<CanonicalMessage[]> {
  assertProjectionReady(input);
  const store = contexts.get(input);
  const operationId = randomUUID();
  const revision = store?.snapshot().revision;
  const candidate = structuredClone(message);
  const operation: ContextOperation = { type: "replace", messages: [...structuredClone(base), candidate], sources: [] };
  store?.validate(operation, revision!);
  const release = store?.reserve(operationId, revision!);
  let receipt: CommitReceipt | undefined;
  try {
    const persistence = input.host?.persistence;
    if (persistence?.commitMessage) receipt = await persistence.commitMessage(candidate, operationId);
    else {
      await persistence?.onDurableMessage?.(candidate);
      receipt = { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
        confirmation: persistence?.onDurableMessage ? "confirmation-only" : "not-persisted" };
    }
    requireConfirmedCommit(input, receipt);
    if (store) store.apply({ ...operation, commitReceiptId: receipt.receiptId }, { operationId, actor, reason: "tool-projection" }, revision!);
    RuntimeObservation.current()?.record("commit", "context.commit-linked", { receipt,
      contextId: store?.snapshot().contextId, revision: store?.snapshot().revision });
    return store?.messages() ?? structuredClone(operation.messages) as CanonicalMessage[];
  } catch (error) {
    logLoopCatch("loop-context:project-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId });
    rememberUnknownError(input, error);
    if (receipt && receipt.confirmation !== "unknown") failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! });
    if (receipt && receipt.confirmation !== "unknown") RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt, operation,
      targetRevision: revision! + 1 });
    throw error;
  } finally { release?.(); }
}

export function replaceLoopContext(input: AgentLoopInput, messages: CanonicalMessage[], actor: string,
  sources: readonly SourceMapping[] = []): CanonicalMessage[] {
  assertProjectionReady(input);
  const store = contexts.get(input);
  if (!store) return structuredClone(messages);
  store.apply({ type: "replace", messages, sources }, { operationId: randomUUID(), actor, reason: "replace" }, store.snapshot().revision);
  return store.messages();
}
