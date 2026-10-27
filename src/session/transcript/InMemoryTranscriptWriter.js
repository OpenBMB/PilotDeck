import { attributeCommitDraft, acknowledgeCommitEntry } from "../../agent/runtime/context/CommitReceipt.js";
import { InMemorySessionEventStore } from "../events/InMemorySessionEventStore.js";
import { classifyDurableMessageEntry, truncatePreview, SUBAGENT_PROMPT_PREVIEW_BYTES, SUBAGENT_SUMMARY_PREVIEW_BYTES, } from "./TranscriptEntry.js";
import { findModelInvocationSettlements, sameModelInvocationAccounting, validateModelInvocationIdentity, validateModelInvocationSettlementEntry } from "../events/ModelInvocationSettlement.js";
export class InMemoryTranscriptWriter {
    eventStore;
    subagentWriters = new Map();
    constructor(options = {}) {
        this.eventStore = options.eventStore ?? new InMemorySessionEventStore(options);
    }
    get entries() {
        return this.eventStore.entries;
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
        return this.append(sessionId, turnId, { type: classifyDurableMessageEntry(message), message });
    }
    recordAgentStatusMessage(sessionId, turnId, status) {
        return this.append(sessionId, turnId, { type: "agent_status_message", ...status });
    }
    recordFileArtifacts(sessionId, turnId, artifacts) {
        return this.append(sessionId, turnId, { type: "file_artifacts", artifacts });
    }
    recordFileHistorySnapshot(sessionId, turnId, snapshot, snapshotKind) {
        return this.append(sessionId, turnId, {
            type: "file_snapshot_recorded",
            snapshotKind,
            ...snapshot,
        });
    }
    recordTurnResult(sessionId, turnId, result) {
        return this.append(sessionId, turnId, { type: "turn_result", result });
    }
    recordSessionMetadata(sessionId, turnId, metadata) {
        return this.append(sessionId, turnId, { type: "session_metadata", metadata });
    }
    recordControlBoundary(sessionId, turnId, boundary) {
        return this.append(sessionId, turnId, { type: "control_boundary", boundary });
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
        return this.eventStore.appendRecorded(entry);
    }
    recordFileSnapshot(sessionId, turnId, snapshot) {
        return this.append(sessionId, turnId, { type: "file_snapshot_recorded", ...snapshot });
    }
    recordSubagentStarted(sessionId, turnId, args) {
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
    recordSubagentCompleted(sessionId, turnId, args) {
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
     * Keeps sidechain state in the same process for ephemeral Gateway sessions.
     * The returned path is an identifier only; no transcript file is created.
     */
    forSubagent(subagentId, _now) {
        let writer = this.subagentWriters.get(subagentId);
        if (!writer) {
            writer = new InMemoryTranscriptWriter();
            this.subagentWriters.set(subagentId, writer);
        }
        return {
            subagentId,
            writer,
            transcriptPath: `memory://pilotdeck/subagents/${encodeURIComponent(subagentId)}`,
        };
    }
    relativeSubagentPath(subagentId) {
        return `subagents/${encodeURIComponent(subagentId)}.jsonl`;
    }
    restoreState(_maxSequence, _lastEntryId) {
        // Ephemeral sessions never resume from durable storage.
    }
    snapshotState() {
        return this.eventStore.snapshotState();
    }
    async queryCommitEntries(operationId) {
        return structuredClone(this.entries.filter(entry => entry.runtimeCommit?.operationId === operationId));
    }
    async queryInvocationAccounting(identity) {
        validateModelInvocationIdentity(identity);
        const matches = findModelInvocationSettlements(this.entries, identity);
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
    append(sessionId, turnId, event) {
        return this.eventStore.append(sessionId, turnId, attributeCommitDraft(this, event, sessionId, turnId)).then(entry => { acknowledgeCommitEntry(this, entry); });
    }
}
