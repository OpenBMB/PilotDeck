import { randomUUID } from "node:crypto";
import { commitTranscript } from "../runtime/context/CommitReceipt.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { sameModelInvocationAccounting, validateModelInvocationIdentity } from "../../session/events/ModelInvocationSettlement.js";
import { snapshotCandidate } from "../../session/metadata/snapshotCandidate.js";
export class AgentSessionEventRecorder {
    transcript;
    turns = new Map();
    pendingCompactions = new Map();
    instructionBaselineRecorded = false;
    instructionLayers = new Map();
    completedTurnId;
    uuid;
    settlementTails = new Map();
    constructor(transcript, options = {}) {
        this.transcript = transcript;
        this.uuid = options.uuid ?? randomUUID;
        this.restoreInstructionState(options.restoredEntries ?? []);
        this.restoreTurnState(options.restoredEntries ?? []);
    }
    nextCompactionOperationId() {
        return this.uuid();
    }
    async recordModelInvocationSettlement(identity, accounting) {
        validateModelInvocationIdentity(identity);
        if (accounting.invocationId !== identity.invocationId) {
            throw new Error("Model invocation settlement accounting identity does not match the execution identity.");
        }
        if (!this.transcript.queryInvocationAccounting) {
            throw new Error("Model invocation settlement persistence is unavailable for this transcript host.");
        }
        const key = JSON.stringify([identity.sessionId, identity.turnId, identity.runId, identity.operationId, identity.invocationId]);
        const prior = this.settlementTails.get(key) ?? Promise.resolve();
        const current = prior.then(async () => {
            const query = await this.queryModelInvocationSettlement(identity);
            if (query.state === "settled") {
                if (!sameModelInvocationAccounting(query.accounting, accounting)) {
                    throw new Error(`Model invocation settlement ${identity.invocationId} conflicts with an existing fact.`);
                }
                return;
            }
            await this.transcript.recordSessionEvent(identity.sessionId, identity.turnId, {
                type: "model_invocation_settled",
                schemaVersion: 1,
                runId: identity.runId,
                operationId: identity.operationId,
                invocationId: identity.invocationId,
                accounting: structuredClone(accounting),
            });
        });
        this.settlementTails.set(key, current);
        try {
            await current;
        }
        finally {
            if (this.settlementTails.get(key) === current)
                this.settlementTails.delete(key);
        }
    }
    async queryModelInvocationSettlement(identity) {
        if (!this.transcript.queryInvocationAccounting)
            return { state: "unknown" };
        return this.transcript.queryInvocationAccounting(identity);
    }
    recordSubagentDescriptor(sessionId, turnId, descriptor) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "subagent_descriptor",
            descriptor,
        });
    }
    async startTurn(sessionId, turnId, inboxItemId) {
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "turn_started",
            ...(inboxItemId ? { inboxItemId } : {}),
        });
        this.completedTurnId = undefined;
        this.turns.set(turnId, { nextStep: 1 });
    }
    recordTurnEnqueued(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "agent_turn_enqueued",
            ...draft,
        });
    }
    recordTurnDiscarded(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "agent_turn_discarded",
            ...draft,
        });
    }
    /**
     * Returns the step identity that the next model-admission fact will use.
     * This is deliberately a read-only preview: the durable step is opened only
     * when context/model facts are successfully committed.
     */
    peekAdmissionStep(turnId) {
        const state = this.requireTurn(turnId);
        return state.openStep !== undefined && !state.modelRequested
            ? state.openStep
            : state.nextStep;
    }
    /** Return the currently open step after admission has started. */
    currentStep(turnId) {
        const step = this.requireTurn(turnId).openStep;
        if (step === undefined)
            throw new Error(`Durable turn ${turnId} has no open step.`);
        return step;
    }
    async recordModelRequest(sessionId, turnId, prepared) {
        const state = this.requireTurn(turnId);
        if (state.openStep === undefined || state.modelRequested) {
            await this.openNextStep(sessionId, turnId);
        }
        const step = this.requireOpenStep(turnId);
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "model_request",
            step,
            request: prepared.request,
        });
        state.modelRequested = true;
        return step;
    }
    async recordContextMaterialization(sessionId, turnId, materialization) {
        const state = this.requireTurn(turnId);
        const admissionStep = this.peekAdmissionStep(turnId);
        if (materialization.stepId !== undefined && materialization.stepId !== admissionStep) {
            throw new Error(`Context materialization step ${materialization.stepId} does not match durable admission step ${admissionStep}.`);
        }
        if (state.openStep === undefined || state.modelRequested) {
            await this.openNextStep(sessionId, turnId);
        }
        const step = this.requireOpenStep(turnId);
        if (!state.contextRecorded) {
            await this.transcript.recordSessionEvent(sessionId, turnId, {
                type: "context_snapshot",
                step,
                ...(materialization.promptGeneration !== undefined
                    ? { promptGeneration: materialization.promptGeneration }
                    : {}),
                contexts: materialization.runtimeContexts.map((context) => ({ ...context })),
                ...(materialization.runtimeContextMessages
                    ? { runtimeContextMessages: materialization.runtimeContextMessages.map((message) => structuredClone(message)) }
                    : {}),
            });
            state.contextRecorded = true;
        }
        if (materialization.instructionLayers === undefined)
            return;
        const nextLayers = new Map(materialization.instructionLayers.map((layer) => [instructionLayerKey(layer), { ...layer }]));
        const baseline = !this.instructionBaselineRecorded;
        const changes = baseline
            ? [...nextLayers.values()].map((layer) => ({
                action: "set",
                ...layer,
            }))
            : diffInstructionLayers(this.instructionLayers, nextLayers);
        if (!baseline && changes.length === 0)
            return;
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "agent_instructions",
            step,
            baseline,
            ...(baseline ? { layers: [...nextLayers.values()].map((layer) => ({ ...layer })) } : {}),
            changes,
        });
        this.instructionBaselineRecorded = true;
        this.instructionLayers = nextLayers;
    }
    async recordModelEvent(sessionId, turnId, event) {
        const step = this.requireOpenStep(turnId);
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "model_stream_event",
            step,
            event: stripRawFields(event),
        });
    }
    async recordToolCalls(sessionId, turnId, calls) {
        const step = this.requireOpenStep(turnId);
        for (const call of calls) {
            await this.transcript.recordSessionEvent(sessionId, turnId, {
                type: "tool_call",
                step,
                call: stripRawFields(call),
            });
        }
    }
    async recordToolResults(sessionId, turnId, results) {
        const state = this.requireTurn(turnId);
        const step = state.openStep ?? state.nextStep - 1;
        if (step < 1)
            throw new Error(`Durable turn ${turnId} has no open step.`);
        const stable = snapshotCandidate(results.map(result => stripRawFields(result)));
        const expectedEntries = [
            ...stable.map(result => ({ type: "tool_result", step, result })),
            { type: "step_completed", step, outcome: "completed" },
        ];
        await commitTranscript(this.transcript, `${turnId}:step:${step}:tool-results`, stable, async (recovery) => {
            for (const event of expectedEntries.slice(recovery.nextEntryIndex)) {
                await this.transcript.recordSessionEvent(sessionId, turnId, event);
            }
        }, { sessionId, turnId, expectedEntries });
        state.openStep = undefined;
        state.contextRecorded = false;
        state.modelRequested = false;
    }
    recordInboxMutation(sessionId, turnId, mutation) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "inbox_mutation",
            ...mutation,
        });
    }
    async recordCompactionStarted(sessionId, turnId, draft) {
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "compaction_started",
            ...draft,
        });
        const key = compactionKey(sessionId, turnId);
        const pending = this.pendingCompactions.get(key) ?? [];
        pending.push({ sessionId, turnId, operationId: draft.operationId });
        this.pendingCompactions.set(key, pending);
    }
    async recordCompactionCompleted(sessionId, turnId, draft) {
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "compaction_completed",
            ...draft,
        });
        this.removePendingCompaction(sessionId, turnId, draft.operationId);
    }
    async recordCompactionFailed(sessionId, turnId, draft) {
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "compaction_failed",
            ...draft,
        });
        this.removePendingCompaction(sessionId, turnId, draft.operationId);
    }
    /**
     * Hold the terminal lifecycle fact until a compact replacement surface has
     * been durably committed. This keeps provider success from being reported
     * when the model-visible replacement was never persisted.
     */
    deferCompactionCompletion(sessionId, turnId, draft) {
        const pending = this.findPendingCompaction(sessionId, turnId, draft.operationId);
        pending.completion = draft;
    }
    async commitDeferredCompaction(sessionId, turnId) {
        const pending = this.findDeferredCompaction(sessionId, turnId);
        if (!pending?.completion)
            return;
        await this.recordCompactionCompleted(sessionId, turnId, pending.completion);
    }
    async failDeferredCompaction(sessionId, turnId, error) {
        const pending = this.findDeferredCompaction(sessionId, turnId);
        if (!pending)
            return;
        await this.recordCompactionFailed(sessionId, turnId, {
            operationId: pending.operationId,
            error: error instanceof Error ? error.message : String(error),
        });
    }
    recordQuestionStarted(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "question_started",
            ...draft,
        });
    }
    recordQuestionCompleted(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "question_completed",
            ...draft,
        });
    }
    recordQuestionFailed(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "question_failed",
            ...draft,
        });
    }
    recordPermissionStarted(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "permission_started",
            ...draft,
        });
    }
    recordPermissionCompleted(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "permission_completed",
            ...draft,
        });
    }
    recordPermissionFailed(sessionId, turnId, draft) {
        return this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "permission_failed",
            ...draft,
        });
    }
    findPendingCompaction(sessionId, turnId, operationId) {
        const pending = this.pendingCompactions.get(compactionKey(sessionId, turnId)) ?? [];
        const match = pending.find((candidate) => candidate.operationId === operationId);
        if (!match) {
            throw new Error(`Compaction ${operationId} has no pending durable lifecycle.`);
        }
        return match;
    }
    findDeferredCompaction(sessionId, turnId) {
        const pending = this.pendingCompactions.get(compactionKey(sessionId, turnId)) ?? [];
        return pending.find((candidate) => candidate.completion !== undefined);
    }
    removePendingCompaction(sessionId, turnId, operationId) {
        const key = compactionKey(sessionId, turnId);
        const pending = this.pendingCompactions.get(key);
        if (!pending)
            return;
        const remaining = pending.filter((candidate) => candidate.operationId !== operationId);
        if (remaining.length === 0)
            this.pendingCompactions.delete(key);
        else
            this.pendingCompactions.set(key, remaining);
    }
    async completeTurn(result) {
        if (this.completedTurnId === result.turnId)
            return;
        const outcome = result.type === "aborted"
            ? "aborted"
            : result.type === "error"
                ? "failed"
                : "completed";
        await this.completeStep(result.sessionId, result.turnId, outcome);
        const receipt = await commitTranscript(this.transcript, `${result.turnId}:result`, result, () => this.transcript.recordTurnResult(result.sessionId, result.turnId, result), {
            sessionId: result.sessionId, turnId: result.turnId, expectedEntries: [{ type: "turn_result", result }],
        });
        RuntimeObservation.current()?.record("commit", "turn.committed", { receipt, resultType: result.type });
        this.turns.delete(result.turnId);
        this.completedTurnId = result.turnId;
    }
    async completeStep(sessionId, turnId, outcome) {
        const state = this.requireTurn(turnId);
        if (state.openStep === undefined)
            return;
        const step = state.openStep;
        await this.transcript.recordSessionEvent(sessionId, turnId, {
            type: "step_completed",
            step,
            outcome,
        });
        state.openStep = undefined;
        state.contextRecorded = false;
        state.modelRequested = false;
    }
    async openNextStep(sessionId, turnId) {
        const state = this.requireTurn(turnId);
        if (state.openStep !== undefined) {
            await this.completeStep(sessionId, turnId, "completed");
        }
        const step = state.nextStep;
        await this.transcript.recordSessionEvent(sessionId, turnId, { type: "step_started", step });
        state.openStep = step;
        state.contextRecorded = false;
        state.modelRequested = false;
        state.nextStep += 1;
        return step;
    }
    restoreInstructionState(entries) {
        for (const entry of entries) {
            if (entry.type !== "agent_instructions")
                continue;
            if (entry.baseline) {
                this.instructionBaselineRecorded = true;
                this.instructionLayers = new Map((entry.layers ?? []).map((layer) => [instructionLayerKey(layer), { ...layer }]));
            }
            for (const change of entry.changes) {
                const key = instructionLayerKey(change);
                if (change.action === "remove") {
                    this.instructionLayers.delete(key);
                }
                else {
                    this.instructionLayers.set(key, {
                        scope: change.scope,
                        path: change.path,
                        content: change.content ?? "",
                    });
                }
            }
        }
    }
    restoreTurnState(entries) {
        for (const entry of entries) {
            if (entry.type === "turn_started") {
                this.turns.set(entry.turnId, { nextStep: 1 });
                this.completedTurnId = undefined;
                continue;
            }
            const state = this.turns.get(entry.turnId);
            if (!state)
                continue;
            if (entry.type === "step_started") {
                state.openStep = entry.step;
                state.nextStep = entry.step + 1;
                state.contextRecorded = false;
                state.modelRequested = false;
            }
            else if (entry.type === "context_snapshot") {
                state.contextRecorded = true;
            }
            else if (entry.type === "model_request") {
                state.modelRequested = true;
            }
            else if (entry.type === "step_completed") {
                state.openStep = undefined;
                state.contextRecorded = false;
                state.modelRequested = false;
            }
            else if (entry.type === "turn_result") {
                this.turns.delete(entry.turnId);
                this.completedTurnId = entry.turnId;
            }
        }
    }
    requireTurn(turnId) {
        const state = this.turns.get(turnId);
        if (!state)
            throw new Error(`Durable turn ${turnId} has not started.`);
        return state;
    }
    requireOpenStep(turnId) {
        const step = this.requireTurn(turnId).openStep;
        if (step === undefined)
            throw new Error(`Durable turn ${turnId} has no open step.`);
        return step;
    }
}
function instructionLayerKey(layer) {
    return `${layer.scope}\u0000${layer.path}`;
}
function compactionKey(sessionId, turnId) {
    return `${sessionId}\u0000${turnId}`;
}
function diffInstructionLayers(previous, next) {
    const changes = [];
    for (const [key, layer] of next) {
        const prior = previous.get(key);
        if (!prior) {
            changes.push({ action: "set", ...layer });
        }
        else if (prior.content !== layer.content) {
            changes.push({ action: "replace", ...layer });
        }
    }
    for (const [key, layer] of previous) {
        if (!next.has(key)) {
            changes.push({ action: "remove", scope: layer.scope, path: layer.path });
        }
    }
    return changes.sort((left, right) => left.scope < right.scope ? -1 : left.scope > right.scope ? 1 : left.path.localeCompare(right.path));
}
function stripRawFields(value) {
    if (Array.isArray(value))
        return value.map(stripRawFields);
    if (!value || typeof value !== "object")
        return value;
    const sanitized = {};
    for (const [key, child] of Object.entries(value)) {
        if (key !== "raw")
            sanitized[key] = stripRawFields(child);
    }
    return sanitized;
}
