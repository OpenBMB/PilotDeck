import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { createDurableContextRuntime } from "../modules/context/durableContextRuntime.js";
import { isAgentLoopResultUnknownError } from "../modules/transport/operationLedger.js";
/**
 * Session-owned manual compaction consumer.
 *
 * It reserves an AgentHandle maintenance slot outside this class, writes the
 * same durable bracket used by automatic compaction, and never runs the main
 * AgentLoop or accepts a synthetic user input.
 */
export class ManualCompactionController {
    options;
    now;
    uuid;
    context;
    constructor(options) {
        this.options = options;
        this.now = options.now ?? (() => new Date());
        this.uuid = options.uuid ?? randomUUID;
        this.context = options.context
            ? createDurableContextRuntime(options.context, options.recorder)
            : undefined;
    }
    async compact(request) {
        const turnId = request.turnId ?? this.uuid();
        const startedAt = this.now().toISOString();
        await this.options.recorder.startTurn(this.options.sessionId, turnId);
        if (!this.context?.tryAutoCompact) {
            const operationId = this.options.recorder.nextCompactionOperationId();
            await this.options.recorder.recordCompactionStarted(this.options.sessionId, turnId, {
                operationId,
                trigger: "manual",
                messageCount: this.options.messages().length,
            });
            await this.options.recorder.recordCompactionCompleted(this.options.sessionId, turnId, {
                operationId,
                status: "skipped",
                messageCount: this.options.messages().length,
            });
            const result = successTurnResult(this.options.sessionId, turnId, startedAt, this.now().toISOString(), {});
            await this.options.recorder.completeTurn(result);
            return { type: "skipped", turnId, reason: "unavailable", usage: {} };
        }
        try {
            throwIfAborted(request.abortSignal);
            const compactInput = {
                sessionId: this.options.sessionId,
                turnId,
                ...(request.execution ? {
                    execution: {
                        ...request.execution,
                        sessionId: this.options.sessionId,
                        turnId,
                        abortSignal: request.abortSignal,
                    },
                } : {}),
                trigger: "manual",
                manualForce: true,
                messages: this.options.messages(),
                abortSignal: request.abortSignal,
            };
            const compact = request.observation
                ? await request.observation.run(() => this.context.tryAutoCompact(compactInput))
                : await this.context.tryAutoCompact(compactInput);
            throwIfAborted(request.abortSignal);
            if (compact.type === "skipped") {
                const result = successTurnResult(this.options.sessionId, turnId, startedAt, this.now().toISOString(), {});
                await this.options.recorder.completeTurn(result);
                return { type: "skipped", turnId, reason: "no_compactable_history", usage: {} };
            }
            const compaction = compact.result;
            if (!compaction || compaction.error !== undefined || compaction.summaryMessage === undefined) {
                throw new Error("Manual compaction provider returned no durable replacement result.");
            }
            await this.persistReplacement(turnId, compact, compaction);
            const usage = compaction.summaryUsage ?? {};
            const result = successTurnResult(this.options.sessionId, turnId, startedAt, this.now().toISOString(), usage);
            await this.options.recorder.completeTurn(result);
            return {
                type: "compacted",
                turnId,
                compactionId: compaction.compactionId,
                preTokens: compaction.preTokens,
                postTokens: compact.snapshot.tokens,
                messagesSummarized: compaction.messagesSummarized,
                usage,
            };
        }
        catch (error) {
            logCaughtError("src/agent/session/ManualCompactionController.ts:118 ManualCompactionController.compact", error, { turnId: turnId, sessionId: this.options.sessionId });
            if (isUnknownExecutionResult(error))
                throw error;
            const aborted = request.abortSignal.aborted;
            const message = errorMessage(error);
            // `tryAutoCompact` defers a successful compact lifecycle until its
            // replacement is written. Cancellation can arrive in that small window;
            // close the pending bracket before terminalizing this maintenance turn.
            await this.options.recorder.failDeferredCompaction(this.options.sessionId, turnId, error).catch((caughtError) => {
                logCaughtError("src/agent/session/ManualCompactionController.ts:124 ManualCompactionController.compact", caughtError, { turnId: turnId, sessionId: this.options.sessionId });
            });
            const result = aborted
                ? abortedTurnResult(this.options.sessionId, turnId, startedAt, this.now().toISOString())
                : failedTurnResult(this.options.sessionId, turnId, startedAt, this.now().toISOString(), message);
            await this.options.recorder.completeTurn(result);
            return aborted
                ? { type: "aborted", turnId, error: message, usage: {} }
                : { type: "failed", turnId, error: message, usage: {} };
        }
    }
    async persistReplacement(turnId, compact, result) {
        if (!this.options.transcript.recordCompactionReplacement) {
            const error = new Error("Transcript writer does not support atomic compaction replacement.");
            await this.options.recorder.failDeferredCompaction(this.options.sessionId, turnId, error).catch((caughtError) => {
                logCaughtError("src/agent/session/ManualCompactionController.ts:142 ManualCompactionController.persistReplacement", caughtError, { turnId: turnId, sessionId: this.options.sessionId });
            });
            throw error;
        }
        const boundary = compactBoundary(compact, result);
        try {
            await this.options.transcript.recordCompactionReplacement(this.options.sessionId, turnId, boundary, markCompactReplacementMessages(compact.messages, result.compactionId));
            await this.options.recorder.commitDeferredCompaction(this.options.sessionId, turnId);
        }
        catch (error) {
            logCaughtError("src/agent/session/ManualCompactionController.ts:154 ManualCompactionController.persistReplacement", error, { turnId: turnId, sessionId: this.options.sessionId });
            if (isUnknownExecutionResult(error))
                throw error;
            await this.options.recorder.failDeferredCompaction(this.options.sessionId, turnId, error).catch((caughtError) => {
                logCaughtError("src/agent/session/ManualCompactionController.ts:155 ManualCompactionController.persistReplacement", caughtError, { turnId: turnId, sessionId: this.options.sessionId });
            });
            throw error;
        }
    }
}
function compactBoundary(compact, result) {
    return {
        kind: "compact",
        subtype: "compact_boundary",
        compactMetadata: {
            compactionId: result.compactionId,
            trigger: result.trigger,
            preTokens: result.preTokens,
            postTokens: compact.snapshot.tokens,
            messagesSummarized: result.messagesSummarized,
            ...(result.targetPostTokens !== undefined ? { targetTokens: result.targetPostTokens } : {}),
            summaryGenerated: result.summaryGenerated ?? result.summaryMessage !== undefined,
            checkpointMerged: result.checkpointMerged ?? result.cacheReset === true,
            finalRatio: compact.snapshot.ratio,
            extra: {
                tier: compact.tier,
                summarySucceeded: result.error === undefined && result.summaryMessage !== undefined,
                ...(result.cacheReset ? { cacheReset: true } : {}),
                ...(compact.error
                    ? {
                        finalBudgetTokens: compact.snapshot.maxContextTokens,
                        finalUsedTokens: compact.snapshot.tokens,
                        finalBudgetRatio: compact.snapshot.ratio,
                        error: compact.error,
                    }
                    : {}),
            },
        },
    };
}
function markCompactReplacementMessages(messages, compactionId) {
    return messages.map((message) => ({
        ...message,
        metadata: {
            ...(message.metadata ?? {}),
            compactReplacement: true,
            compactSnapshotId: compactionId,
        },
    }));
}
function successTurnResult(sessionId, turnId, startedAt, completedAt, usage) {
    return {
        type: "success",
        sessionId,
        turnId,
        stopReason: "completed",
        usage,
        permissionDenials: [],
        turns: 0,
        startedAt,
        completedAt,
    };
}
function abortedTurnResult(sessionId, turnId, startedAt, completedAt) {
    return {
        type: "aborted",
        sessionId,
        turnId,
        stopReason: "aborted_streaming",
        usage: {},
        permissionDenials: [],
        turns: 0,
        startedAt,
        completedAt,
    };
}
function failedTurnResult(sessionId, turnId, startedAt, completedAt, message) {
    return {
        type: "error",
        sessionId,
        turnId,
        stopReason: "model_error",
        usage: {},
        permissionDenials: [],
        turns: 0,
        startedAt,
        completedAt,
        errors: [{ code: "agent_invalid_state", message }],
    };
}
function throwIfAborted(signal) {
    if (!signal.aborted)
        return;
    throw signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason ?? "manual compaction aborted"));
}
function isUnknownExecutionResult(error) {
    return isAgentLoopResultUnknownError(error)
        || Boolean(error && typeof error === "object" && error.code === "RESULT_UNKNOWN");
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
