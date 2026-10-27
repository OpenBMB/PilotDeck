import { logCaughtError } from "../diagnostics/catchLog.js";
import { basename, dirname, join, relative } from "node:path";
import { attributeCommitDraft, acknowledgeCommitEntry, rejectSkippedCommit } from "../../agent/runtime/context/CommitReceipt.js";
import { JsonlSessionEventStore } from "../events/JsonlSessionEventStore.js";
import { SessionRuntime } from "../events/SessionRuntime.js";
import { classifyDurableMessageEntry, truncatePreview, SUBAGENT_PROMPT_PREVIEW_BYTES, SUBAGENT_SUMMARY_PREVIEW_BYTES, } from "./TranscriptEntry.js";
import { findModelInvocationSettlements, sameModelInvocationAccounting, validateModelInvocationIdentity, validateModelInvocationSettlementEntry } from "../events/ModelInvocationSettlement.js";
export class JsonlTranscriptWriter {
    options;
    eventStore;
    now;
    writeTail = Promise.resolve();
    closed = false;
    closePromise;
    writeFailure;
    constructor(options) {
        this.options = options;
        this.now = options.now ?? (() => new Date());
        if (options.eventStore) {
            this.eventStore = options.eventStore;
        }
        else if (options.appendEntry) {
            const eventStore = new SessionRuntime({ now: this.now, uuid: options.uuid });
            eventStore.subscribe((entry) => options.appendEntry(options.path, entry), { failureMode: "propagate" });
            this.eventStore = eventStore;
        }
        else {
            this.eventStore = new JsonlSessionEventStore({
                path: options.path,
                now: this.now,
                uuid: options.uuid,
            });
        }
    }
    /**
     * Re-seed the writer's monotonic counters from a previously persisted
     * transcript so that new entries continue with unique, ascending values.
     * Called by the resume path after `readTranscript` has loaded the
     * existing entries.
     */
    restoreState(maxSequence, lastEntryId) {
        this.eventStore.restoreState({ sequence: maxSequence, lastEntryId });
    }
    snapshotState() {
        return this.eventStore.snapshotState();
    }
    async queryCommitEntries(operationId) {
        await this.writeTail;
        const history = await this.eventStore.read();
        if (history.diagnostics.some(diagnostic => diagnostic.severity === "error")) {
            throw new Error("Cannot confirm commit entries from an incomplete transcript");
        }
        return history.entries.filter(entry => entry.runtimeCommit?.operationId === operationId);
    }
    async queryInvocationAccounting(identity) {
        validateModelInvocationIdentity(identity);
        await this.writeTail;
        const history = await this.eventStore.read();
        if (history.diagnostics.some(diagnostic => diagnostic.severity === "error")) {
            throw new Error("Cannot confirm model settlement from an incomplete transcript");
        }
        const matches = findModelInvocationSettlements(history.entries, identity);
        for (const match of matches)
            validateModelInvocationSettlementEntry(match);
        const first = matches[0];
        if (!first)
            return { state: "unknown" };
        if (matches.some(match => !sameModelInvocationAccounting(match.accounting, first.accounting))) {
            throw new Error("Conflicting model invocation settlement facts.");
        }
        return { state: "settled", accounting: structuredClone(first.accounting) };
    }
    recordSessionEvent(sessionId, turnId, event) {
        return this.append(sessionId, turnId, event);
    }
    recordAcceptedInput(sessionId, turnId, messages, metadata) {
        return this.append(sessionId, turnId, {
            type: "accepted_input",
            messages,
            ...(metadata && Object.keys(metadata).length > 0 ? { metadata } : {}),
        });
    }
    recordDurableMessage(sessionId, turnId, message) {
        const type = classifyDurableMessageEntry(message);
        return this.append(sessionId, turnId, {
            type,
            message,
        });
    }
    recordAgentStatusMessage(sessionId, turnId, status) {
        return this.append(sessionId, turnId, {
            type: "agent_status_message",
            event: status.event,
            kind: status.kind,
            text: status.text,
            ...(status.detail && Object.keys(status.detail).length > 0 ? { detail: status.detail } : {}),
        });
    }
    recordFileArtifacts(sessionId, turnId, artifacts) {
        if (artifacts.length === 0)
            return Promise.resolve();
        return this.append(sessionId, turnId, {
            type: "file_artifacts",
            artifacts,
        });
    }
    recordFileHistorySnapshot(sessionId, turnId, snapshot, snapshotKind) {
        return this.append(sessionId, turnId, {
            type: "file_snapshot_recorded",
            snapshotKind,
            ...snapshot,
        });
    }
    recordTurnResult(sessionId, turnId, result) {
        return this.append(sessionId, turnId, {
            type: "turn_result",
            result,
        });
    }
    recordSessionMetadata(sessionId, turnId, metadata) {
        return this.append(sessionId, turnId, {
            type: "session_metadata",
            metadata,
        });
    }
    recordControlBoundary(sessionId, turnId, boundary) {
        return this.append(sessionId, turnId, {
            type: "control_boundary",
            boundary,
        });
    }
    recordCompactionReplacement(sessionId, turnId, boundary, messages) {
        return this.append(sessionId, turnId, {
            type: "control_boundary",
            boundary: {
                ...boundary,
                snapshot: { version: 1, messages: messages.map((message) => structuredClone(message)) },
            },
        });
    }
    recordEntry(entry) {
        const stableEntry = structuredClone(entry);
        return this.enqueueWrite(() => this.eventStore.appendRecorded(stableEntry));
    }
    recordFileSnapshot(sessionId, turnId, snapshot) {
        return this.append(sessionId, turnId, { type: "file_snapshot_recorded", ...snapshot });
    }
    close() {
        if (this.closePromise)
            return this.closePromise;
        this.closed = true;
        this.closePromise = (async () => {
            await this.writeTail;
            const errors = this.writeFailure ? [this.writeFailure.error] : [];
            for (const cleanup of [() => this.eventStore.flush(), () => this.eventStore.close?.()]) {
                try {
                    await cleanup();
                }
                catch (error) {
                    logCaughtError("transcript.close", error, {});
                    if (!errors.includes(error))
                        errors.push(error);
                }
            }
            if (errors.length === 1)
                throw errors[0];
            if (errors.length > 1)
                throw new AggregateError(errors, "Failed to close transcript writer");
        })();
        return this.closePromise;
    }
    /**
     * C3.S1 — record the parent-side `subagent_started` reference. The full
     * directive lives in the sidechain transcript; we keep only a truncated
     * preview to bound the parent transcript size.
     */
    async recordSubagentStarted(sessionId, turnId, args) {
        const { preview, truncated } = truncatePreview(args.prompt, SUBAGENT_PROMPT_PREVIEW_BYTES);
        return this.append(sessionId, turnId, {
            type: "subagent_started",
            ...(args.toolCallId !== undefined ? { toolCallId: args.toolCallId } : {}),
            subagentId: args.subagentId,
            subagentType: args.subagentType,
            promptPreview: preview,
            promptTruncated: truncated,
            transcriptRelativePath: args.transcriptRelativePath,
            subagentSessionId: args.subagentSessionId,
        });
    }
    /** C3.S1 — record the parent-side `subagent_completed` reference. */
    async recordSubagentCompleted(sessionId, turnId, args) {
        const { preview, truncated } = truncatePreview(args.summary, SUBAGENT_SUMMARY_PREVIEW_BYTES);
        return this.append(sessionId, turnId, {
            type: "subagent_completed",
            subagentId: args.subagentId,
            subagentType: args.subagentType,
            summaryPreview: preview,
            summaryTruncated: truncated,
            usage: args.usage,
            turns: args.turns,
            durationMs: args.durationMs,
            errored: args.errored,
        });
    }
    /**
     * C3.S2 — derive a sidechain writer for a forked subagent. The new writer
     * is independent (its own sequence counter, its own file path) so the
     * subagent's turn-by-turn entries do not interleave with the parent.
     */
    forSubagent(subagentId, now) {
        const path = this.options.subagentTranscriptPath?.(subagentId) ??
            defaultSubagentPath(this.options.path, subagentId);
        const writer = new JsonlTranscriptWriter({
            path,
            now: now ?? this.now,
            uuid: this.options.uuid,
            ...(this.options.appendEntry ? { appendEntry: this.options.appendEntry } : {}),
        });
        return { subagentId, writer, transcriptPath: path };
    }
    /**
     * Helper for emitting the relative path to the sidechain that goes into
     * `subagent_started.transcriptRelativePath`. Computed against the parent
     * transcript's directory.
     */
    relativeSubagentPath(subagentId) {
        const sidechain = this.options.subagentTranscriptPath?.(subagentId) ??
            defaultSubagentPath(this.options.path, subagentId);
        return relative(dirname(this.options.path), sidechain);
    }
    append(sessionId, turnId, event) {
        // Capture before queuing IO. Compaction callers can release or reuse the
        // source message array as soon as this method returns.
        const stableEvent = structuredClone(attributeCommitDraft(this, event, sessionId, turnId));
        return this.enqueueWrite(() => this.eventStore.append(sessionId, turnId, stableEvent).then(entry => { acknowledgeCommitEntry(this, entry); }));
    }
    enqueueWrite(operation) {
        if (this.closed) {
            try {
                rejectSkippedCommit(this);
                throw new Error("Transcript writer is closed; append was not persisted");
            }
            catch (error) {
                logCaughtError("src/session/transcript/JsonlTranscriptWriter.ts:318 JsonlTranscriptWriter.enqueueWrite", error, {});
                return Promise.reject(error);
            }
        }
        const write = this.writeTail.then(operation);
        this.writeTail = write.then(() => undefined, (caughtError) => {
            if (this.closed)
                this.writeFailure ??= { error: caughtError };
            logCaughtError("src/session/transcript/JsonlTranscriptWriter.ts:326 JsonlTranscriptWriter.enqueueWrite rejection continuation", caughtError, {});
        });
        return write;
    }
}
function defaultSubagentPath(parentPath, subagentId) {
    // Default layout: <parentPath dirname>/<parentBaseStem>/subagents/<subagentId>.jsonl
    const dir = dirname(parentPath);
    const stem = basename(parentPath).replace(/\.jsonl$/i, "");
    return join(dir, stem, "subagents", `${subagentId}.jsonl`);
}
