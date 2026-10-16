import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentLoopInput } from "../../loop/AgentLoopInput.js";
import { ContextStore, type ContextOperation, type SourceMapping } from "./ContextStore.js";
import type { CommitReceipt } from "./CommitReceipt.js";
import { RuntimeObservation } from "../observation/RuntimeObservation.js";

const contexts = new WeakMap<AgentLoopInput, ContextStore>();
const pendingReceipts = new WeakMap<AgentLoopInput, { receipt: CommitReceipt; messages?: CanonicalMessage[]; release?: () => void }>();
const failedProjections = new WeakMap<AgentLoopInput, { receipt: CommitReceipt; operation: ContextOperation; actor: string; revision: number }>();
export function bindLoopContext(input: AgentLoopInput, store: ContextStore): void { contexts.set(input, store); }
export function readLoopContext(input: AgentLoopInput): ContextStore | undefined { return contexts.get(input); }

export function appendLoopContext(input: AgentLoopInput, fallback: CanonicalMessage[], messages: readonly CanonicalMessage[], actor: string): CanonicalMessage[] {
  if (failedProjections.has(input)) throw new Error("A committed Context projection requires reconciliation");
  const store = contexts.get(input);
  if (!store) return [...fallback, ...structuredClone(messages)];
  const pending = pendingReceipts.get(input);
  const receipt = pending?.receipt;
  pendingReceipts.delete(input);
  try {
    if (pending?.messages && !isDeepStrictEqual(messages, pending.messages)) throw new Error("Saved Context candidate differs from projection");
    store.apply({ type: "append", messages, ...(receipt ? { commitReceiptId: receipt.receiptId } : {}) },
      { operationId: receipt?.operationId ?? randomUUID(), actor, reason: "append" }, store.snapshot().revision);
  } catch (error) {
    if (receipt) failedProjections.set(input, { receipt, operation: { type: "append", messages: pending?.messages ?? structuredClone(messages), commitReceiptId: receipt.receiptId },
      actor, revision: store.snapshot().revision });
    if (receipt) RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", {
      receipt, targetRevision: store.snapshot().revision + 1, operation: { type: "append", messages } });
    throw error;
  } finally { pending?.release?.(); }
  if (receipt) RuntimeObservation.current()?.record("commit", "context.commit-linked", { receipt,
    contextId: store.snapshot().contextId, revision: store.snapshot().revision });
  return store.messages();
}

export function rememberContextCommit(input: AgentLoopInput, receipt: CommitReceipt, release?: () => void, messages?: CanonicalMessage[]): void {
  pendingReceipts.set(input, { receipt, release, messages: messages ? structuredClone(messages) : undefined });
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
  if (failedProjections.has(input)) throw new Error("A committed Context projection requires reconciliation");
  if (pendingReceipts.has(input)) throw new Error("A committed Context projection is still pending");
}

export async function commitLoopSteer(input: AgentLoopInput, itemId: string, message: CanonicalMessage) {
  assertProjectionReady(input);
  const store = contexts.get(input);
  const revision = store?.snapshot().revision;
  store?.validate({ type: "append", messages: [message] }, revision!);
  const reservation = randomUUID();
  const release = store?.reserve(reservation, revision!);
  try {
    const committed = await input.host!.steer!.commitSteerMessage!(itemId, message);
    // The owner chooses its operation ID. Transfer the reservation without an async gap.
    release?.();
    const finalRelease = store?.reserve(committed.receipt.operationId, revision!);
    rememberContextCommit(input, committed.receipt, finalRelease, [committed.message]);
    return committed;
  } catch (error) { release?.(); throw error; }
}

export async function commitContextCompaction(input: AgentLoopInput, messages: CanonicalMessage[],
  save: (operationId: string) => Promise<CommitReceipt | void>, actor: string): Promise<CanonicalMessage[]> {
  assertProjectionReady(input);
  const store = contexts.get(input);
  const operationId = randomUUID();
  const revision = store?.snapshot().revision;
  const sources = messages.map((_message, outputIndex) => ({ outputIndex,
    sources: store?.snapshot().messages.map(({ messageId, version }) => ({ messageId, version })) ?? [] }));
  const operation: ContextOperation = { type: "compact", messages: structuredClone(messages), sources, commitReceiptId: "pending" };
  store?.validate(operation, revision!);
  const release = store?.reserve(operationId, revision!);
  let receipt: CommitReceipt | undefined;
  try {
    receipt = await save(operationId) ?? { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
      confirmation: input.host?.persistence?.onCompactPersisted ? "confirmation-only" : "not-persisted" };
    if (store) store.apply({ ...operation, commitReceiptId: receipt.receiptId }, { operationId, actor, reason: "compact" }, revision!);
    RuntimeObservation.current()?.record("commit", "context.compaction-linked", { receipt,
      contextId: store?.snapshot().contextId, revision: store?.snapshot().revision });
    return store?.messages() ?? structuredClone(messages);
  } catch (error) {
    if (receipt) failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! });
    if (receipt) RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt,
      targetRevision: revision! + 1, operation });
    throw error;
  } finally { release?.(); }
}

export async function persistLoopMessage(input: AgentLoopInput, message: CanonicalMessage): Promise<CommitReceipt> {
  assertProjectionReady(input);
  const persistence = input.host?.persistence;
  const operationId = randomUUID();
  const store = contexts.get(input);
  const revision = store?.snapshot().revision;
  if (store) store.validate({ type: "append", messages: [message] }, revision!);
  const release = store?.reserve(operationId, revision!);
  try {
    let receipt: CommitReceipt;
    if (persistence?.commitMessage) receipt = await persistence.commitMessage(message, operationId);
    else {
      await persistence?.onDurableMessage?.(message);
      receipt = { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
        confirmation: persistence?.onDurableMessage ? "confirmation-only" : "not-persisted" };
    }
    rememberContextCommit(input, receipt, release, [message]);
    RuntimeObservation.current()?.record("commit", "operation.committed", { receipt });
    return receipt;
  } catch (error) { release?.(); throw error; }
}

/** Save one result and apply its complete candidate under the same revision reservation. */
export async function persistProjectedLoopMessage(input: AgentLoopInput, base: CanonicalMessage[],
  message: CanonicalMessage, actor: string): Promise<CanonicalMessage[]> {
  assertProjectionReady(input);
  const store = contexts.get(input);
  const operationId = randomUUID();
  const revision = store?.snapshot().revision;
  const operation: ContextOperation = { type: "replace", messages: structuredClone([...base, message]), sources: [] };
  store?.validate(operation, revision!);
  const release = store?.reserve(operationId, revision!);
  let receipt: CommitReceipt | undefined;
  try {
    const persistence = input.host?.persistence;
    if (persistence?.commitMessage) receipt = await persistence.commitMessage(message, operationId);
    else {
      await persistence?.onDurableMessage?.(message);
      receipt = { receiptId: randomUUID(), operationId, owner: "host.persistence", entries: [],
        confirmation: persistence?.onDurableMessage ? "confirmation-only" : "not-persisted" };
    }
    if (store) store.apply({ ...operation, commitReceiptId: receipt.receiptId }, { operationId, actor, reason: "tool-projection" }, revision!);
    RuntimeObservation.current()?.record("commit", "context.commit-linked", { receipt,
      contextId: store?.snapshot().contextId, revision: store?.snapshot().revision });
    return store?.messages() ?? structuredClone(operation.messages) as CanonicalMessage[];
  } catch (error) {
    if (receipt) failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! });
    if (receipt) RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt, operation,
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
