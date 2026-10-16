import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { AgentTranscriptWriter } from "../../../session/transcript/TranscriptWriter.js";
import type { SessionEventDraft } from "../../../session/events/SessionEventStore.js";
import type { AgentTranscriptEntry } from "../../../session/transcript/TranscriptEntry.js";
import { RuntimeObservation } from "../observation/RuntimeObservation.js";
import { freezeDeep } from "./ContextStore.js";

export interface CommitReceipt {
  readonly receiptId: string;
  readonly operationId: string;
  readonly owner: string;
  readonly confirmation: "entries" | "confirmation-only" | "not-persisted" | "unknown";
  readonly entries: readonly { entryId: string; sequence: number; recordKind: string }[];
}

interface CommitScope {
  operationId: string;
  receiptId: string;
  input: unknown;
  entries: Array<{ entryId: string; sequence: number; recordKind: string }>;
}
const scopes = new AsyncLocalStorage<CommitScope>();
const ledgers = new WeakMap<AgentTranscriptWriter, Map<string, { input: unknown; promise: Promise<CommitReceipt> }>>();

export function rejectSkippedCommit(): void {
  if (scopes.getStore()) throw new Error("Transcript writer is closed; commit was not persisted");
}

/** The writer embeds this fact in the same append as the business event. */
export function attributeCommitDraft(event: SessionEventDraft): SessionEventDraft {
  const scope = scopes.getStore();
  return scope ? { ...event, runtimeCommit: { receiptId: scope.receiptId, operationId: scope.operationId, owner: "transcript", input: scope.input } } : event;
}

export function acknowledgeCommitEntry(entry: AgentTranscriptEntry): void {
  const scope = scopes.getStore();
  if (scope && entry.entryId) scope.entries.push({ entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type });
}

/** One owner operation is cached even after rejection; unknown writes are never retried here. */
export function commitTranscript(writer: AgentTranscriptWriter, operationId: string, input: unknown,
  save: () => void | Promise<void>): Promise<CommitReceipt> {
  let ledger = ledgers.get(writer);
  if (!ledger) { ledger = new Map(); ledgers.set(writer, ledger); }
  const previous = ledger.get(operationId);
  if (previous) {
    let comparable: unknown;
    try { comparable = JSON.parse(JSON.stringify(structuredClone(input))); }
    catch (error) { return Promise.reject(error); }
    if (!isDeepStrictEqual(previous.input, comparable)) return Promise.reject(new Error("Commit operation payload conflict"));
    return previous.promise;
  }
  let stableInput: unknown;
  try { stableInput = JSON.parse(JSON.stringify(structuredClone(input))); }
  catch (error) { return Promise.reject(error); }
  const scope: CommitScope = { operationId, receiptId: randomUUID(), input: stableInput, entries: [] };
  // Register before invoking owner code, which can synchronously reenter this port.
  const promise = Promise.resolve().then(() => scopes.run(scope, async () => {
    try {
      const restored = await writer.queryCommitEntries?.(operationId);
      if (restored?.length) {
        const first = restored[0].runtimeCommit!;
        if (!isDeepStrictEqual(first.input, stableInput)) throw new Error("Commit operation payload conflict");
        const receipt: CommitReceipt = freezeDeep({ receiptId: first.receiptId, operationId, owner: first.owner,
          confirmation: "entries", entries: restored.map(entry => ({ entryId: entry.entryId!, sequence: entry.sequence, recordKind: entry.type })) });
        RuntimeObservation.current()?.record("commit", "operation.recovered", { receipt });
        return receipt;
      }
      await save();
      const receipt: CommitReceipt = freezeDeep({ receiptId: scope.receiptId, operationId, owner: "transcript",
        confirmation: scope.entries.length ? "entries" : "confirmation-only", entries: structuredClone(scope.entries) });
      RuntimeObservation.current()?.record("commit", "operation.committed", { receipt });
      return receipt;
    } catch (error) {
      RuntimeObservation.current()?.record("diagnostic", "operation.commit-unconfirmed", { operationId,
        confirmation: "unknown", entries: scope.entries, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }));
  ledger.set(operationId, { input: stableInput, promise });
  return promise;
}
