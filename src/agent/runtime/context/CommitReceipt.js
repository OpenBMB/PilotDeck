import { logCaughtError } from "../../../session/diagnostics/catchLog.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { RuntimeObservation } from "../observation/RuntimeObservation.js";
import { freezeDeep } from "./ContextStore.js";
/** Carries the existing host unknown-result contract across persistence adapters. */
export class CommitResultUnknownError extends Error {
    receipt;
    code = "AGENT_LOOP_RESULT_UNKNOWN";
    outcome = "result_unknown";
    constructor(receipt, cause) {
        super(`Commit ${receipt.operationId} is unknown or unconfirmed${cause instanceof Error ? `: ${cause.message}` : ""}`, cause === undefined ? undefined : { cause });
        this.receipt = receipt;
        this.name = "CommitResultUnknownError";
    }
}
const scopes = new AsyncLocalStorage();
const ledgers = new WeakMap();
export function rejectSkippedCommit(writer) {
    if (scopes.getStore()?.writer === writer)
        throw new Error("Transcript writer is closed; commit was not persisted");
}
/** The writer embeds this fact in the same append as the business event. */
export function attributeCommitDraft(writer, event, sessionId, turnId) {
    const scope = scopes.getStore();
    if (scope?.writer === writer && scope.descriptor) {
        if (sessionId !== scope.descriptor.sessionId || turnId !== scope.descriptor.turnId
            || !isDeepStrictEqual(jsonValue(event), scope.descriptor.expectedEntries[scope.entries.length])) {
            throw new Error("Commit operation scope or entry payload conflict");
        }
    }
    return scope?.writer === writer ? { ...event, runtimeCommit: { receiptId: scope.receiptId, operationId: scope.operationId, owner: "transcript", input: scope.input } } : event;
}
export function acknowledgeCommitEntry(writer, entry) {
    const scope = scopes.getStore();
    if (scope?.writer === writer && entry.entryId)
        scope.entries.push(entry);
}
/** Only the owner can append a verified missing suffix; business effects are never replayed here. */
export function commitTranscript(writer, operationId, input, save, descriptor) {
    let ledger = ledgers.get(writer);
    if (!ledger) {
        ledger = new Map();
        ledgers.set(writer, ledger);
    }
    let stableInput;
    let stableDescriptor;
    try {
        stableInput = jsonValue(input);
        stableDescriptor = descriptor ? jsonValue(descriptor) : undefined;
        if (stableDescriptor && (!stableDescriptor.sessionId || !stableDescriptor.turnId
            || !Array.isArray(stableDescriptor.expectedEntries) || !stableDescriptor.expectedEntries.length)) {
            throw new Error("Commit requires a scope and a nonempty complete entry set");
        }
    }
    catch (error) {
        logCaughtError("src/agent/runtime/context/CommitReceipt.ts:95 commitTranscript", error, { operationId: operationId });
        return Promise.reject(error);
    }
    const key = JSON.stringify([stableDescriptor?.sessionId, stableDescriptor?.turnId, operationId]);
    const previous = ledger.get(key);
    if (previous) {
        if (!isDeepStrictEqual(previous.input, stableInput) || !isDeepStrictEqual(previous.descriptor, stableDescriptor)) {
            return Promise.reject(new Error("Commit operation payload conflict"));
        }
        if (!stableDescriptor)
            return previous.failed ? previous.promise : Promise.reject(unknownCommit(operationId));
        if (!previous.failed)
            return previous.promise;
    }
    const scope = { writer, operationId, receiptId: randomUUID(), input: stableInput,
        descriptor: stableDescriptor, entries: [] };
    const pending = { input: stableInput, descriptor: stableDescriptor,
        failed: false, promise: undefined };
    // Register before invoking owner code, which can synchronously reenter this port.
    const promise = Promise.resolve().then(() => scopes.run(scope, async () => {
        try {
            let found;
            try {
                found = await writer.queryCommitEntries?.(operationId);
            }
            catch (error) {
                logCaughtError("src/agent/runtime/context/CommitReceipt.ts:115 commitTranscript.promise", error, { operationId: operationId });
                throw unknownCommit(operationId, [], error);
            }
            const restored = stableDescriptor ? (found ?? []).filter(entry => entry.sessionId === stableDescriptor.sessionId
                && entry.turnId === stableDescriptor.turnId) : found ?? [];
            if (restored.length) {
                if (!stableDescriptor)
                    throw unknownCommit(operationId, restored);
                try {
                    validateConfirmedEntries(scope, restored);
                }
                catch (error) {
                    logCaughtError("src/agent/runtime/context/CommitReceipt.ts:123 commitTranscript.promise", error, { operationId: operationId });
                    throw unknownCommit(operationId, restored, error);
                }
                scope.receiptId = restored[0].runtimeCommit.receiptId;
                scope.entries.push(...restored);
            }
            else if (previous?.failed) {
                throw unknownCommit(operationId);
            }
            if (!stableDescriptor || scope.entries.length < stableDescriptor.expectedEntries.length) {
                try {
                    await save(freezeDeep({ confirmedEntries: structuredClone(scope.entries), nextEntryIndex: scope.entries.length }));
                }
                catch (error) {
                    logCaughtError("src/agent/runtime/context/CommitReceipt.ts:132 commitTranscript.promise", error, { operationId: operationId });
                    throw error instanceof CommitResultUnknownError ? error : unknownCommit(operationId, scope.entries, error);
                }
            }
            if (stableDescriptor) {
                validateConfirmedEntries(scope, scope.entries);
                if (scope.entries.length !== stableDescriptor.expectedEntries.length)
                    throw unknownCommit(operationId, scope.entries);
            }
            const receipt = freezeDeep({ receiptId: scope.receiptId, operationId, owner: "transcript",
                confirmation: scope.entries.length ? "entries" : "confirmation-only", entries: scope.entries.map(entry => ({
                    entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type,
                })) });
            const observation = RuntimeObservation.current();
            observation?.record("commit", "operation.committed", { receipt, entityChange: {
                    entity: { type: "session.commit", id: operationId, owner: "transcript", scope: "session" },
                    action: "commit", phase: "confirmed", receiptId: receipt.receiptId,
                } });
            return receipt;
        }
        catch (error) {
            logCaughtError("src/agent/runtime/context/CommitReceipt.ts:146 commitTranscript.promise", error, { operationId: operationId });
            pending.failed = true;
            const observation = RuntimeObservation.current();
            observation?.record("diagnostic", "operation.commit-unconfirmed", { operationId,
                confirmation: "unknown", entries: scope.entries, error: error instanceof Error ? error.message : String(error),
                entityChange: {
                    entity: { type: "session.commit", id: operationId, owner: "transcript", scope: "session" },
                    action: "commit", phase: "result_unknown",
                },
            });
            throw error;
        }
    }));
    pending.promise = promise;
    ledger.set(key, pending);
    return promise;
}
function jsonValue(value) {
    return JSON.parse(JSON.stringify(structuredClone(value)));
}
/** Confirm original saved facts without invoking a writer or replaying an effect. */
export function confirmTranscriptCommitEntries(operationId, input, descriptor, entries) {
    if (!descriptor.sessionId || !descriptor.turnId || !descriptor.expectedEntries.length
        || entries.length !== descriptor.expectedEntries.length)
        throw new Error("Incomplete saved commit descriptor");
    const scope = { operationId, input: jsonValue(input), descriptor: jsonValue(descriptor) };
    validateConfirmedEntries(scope, entries);
    return freezeDeep({ receiptId: entries[0].runtimeCommit.receiptId, operationId, owner: "transcript",
        confirmation: "entries", entries: entries.map(entry => ({ entryId: entry.entryId, sequence: entry.sequence,
            recordKind: entry.type })) });
}
function validateConfirmedEntries(scope, entries) {
    const descriptor = scope.descriptor;
    const entryIds = new Set();
    for (const [index, entry] of entries.entries()) {
        const { sessionId, turnId, sequence, createdAt: _createdAt, entryId, parentEntryId: _parentEntryId, runtimeCommit, ...draft } = entry;
        if (sessionId !== descriptor.sessionId || turnId !== descriptor.turnId || !entryId || entryIds.has(entryId)
            || !Number.isSafeInteger(sequence) || sequence <= (entries[index - 1]?.sequence ?? 0)
            || runtimeCommit?.operationId !== scope.operationId || runtimeCommit.owner !== "transcript"
            || !runtimeCommit.receiptId || runtimeCommit.receiptId !== entries[0].runtimeCommit?.receiptId
            || !isDeepStrictEqual(runtimeCommit.input, scope.input)
            || !isDeepStrictEqual(draft, descriptor.expectedEntries[index])) {
            throw new Error("Commit operation scope or entry payload conflict");
        }
        entryIds.add(entryId);
    }
}
function unknownCommit(operationId, entries = [], cause) {
    return new CommitResultUnknownError({ receiptId: entries[0]?.runtimeCommit?.receiptId ?? randomUUID(),
        operationId, owner: "transcript", confirmation: "unknown", entries: entries.map(entry => ({
            entryId: entry.entryId, sequence: entry.sequence, recordKind: entry.type,
        })) }, cause);
}
