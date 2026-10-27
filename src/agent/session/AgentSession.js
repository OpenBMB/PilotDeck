import { randomUUID } from "node:crypto";
import { appendPermissionDenials, cloneSessionStateForRuntimeReload, createInitialAgentSessionState, mergeSessionUsage, snapshotAgentSessionState, } from "./AgentSessionState.js";
import { AGENT_TRANSCRIPT_PROJECTION_NAMES, } from "../../session/projection/AgentTranscriptProjections.js";
import { requireSessionProjectionValue, } from "../../session/projection/SessionProjection.js";
import { SteerMailbox } from "./SteerMailbox.js";
import { AgentTurnInbox, } from "./AgentTurnInbox.js";
import { planColdSteerSeed } from "./ColdSteerRecovery.js";
import { sessionModuleAssembly, sessionModuleAssemblySnapshot, } from "../../session/storage/SessionModuleAssembly.js";
export class AgentSession {
    options;
    moduleAssemblyRecords;
    moduleAssembly;
    assemblyGenerationId = randomUUID();
    state;
    steerMailbox;
    eventRecorder;
    turnInbox;
    constructor(options) {
        this.options = options;
        this.state = options.initialState ?? createInitialAgentSessionState(options.sessionId);
        const recorder = options.eventRecorder ?? options.turnRunner.sessionEventRecorder;
        this.eventRecorder = recorder;
        this.turnInbox = new AgentTurnInbox({
            sessionId: options.sessionId,
            recorder,
            restoredEntries: options.restoredEntries,
        });
        this.steerMailbox = new SteerMailbox({
            recordMutation: (turnId, mutation) => recorder.recordInboxMutation(options.sessionId, turnId, mutation),
        });
        this.moduleAssemblyRecords = Object.freeze([Object.freeze({ ...sessionModuleAssembly({
                    moduleId: "session.agent", scope: { kind: "session", id: `${options.sessionId}:${this.assemblyGenerationId}` },
                    implementationId: "AgentSession", owner: "AgentSession", port: this,
                    requiredMethods: ["submit", "abort", "snapshot", "enqueueTurn", "discardQueuedTurns"],
                    state: [{ entity: "agent.session", field: "turn state/inbox/steer", kind: "authority",
                            source: "Original AgentSession", revision: "session instance", persistenceOwner: "Original transcript and projection owners" }],
                    entities: ["agent.session"],
                    lifecycle: { activate: "Original constructor initializes state and inbox.", ready: "Original TurnRunner and recorder selected.",
                        stopAccepting: "Original AgentHandle owns admission cutoff.", drain: "Original Handle waits admitted work and active iterators.",
                        dispose: "Original runtime resources retain cleanup ownership; session adds no disposer.",
                        rollback: "Original Handle retains failed cleanup and cached rejection." },
                }), instanceId: `session.agent:${this.assemblyGenerationId}`, instancePolicy: "parallel" })]);
        this.moduleAssembly = sessionModuleAssemblySnapshot(this.moduleAssemblyRecords, this.moduleAssemblyRecords.map(record => ({ value: this, record })));
    }
    getModuleAssemblySnapshot() {
        return this.moduleAssembly;
    }
    get sessionId() {
        return this.options.sessionId;
    }
    describeUnits() {
        return this.options.turnRunner.describeUnits();
    }
    subscribeUnitEvents(handler) {
        return this.options.turnRunner.subscribeUnitEvents(handler);
    }
    /** Write a status through the exact live session runtime. */
    recordAgentStatusMessage(turnId, status) {
        return this.options.turnRunner.recordAgentStatusMessage(this.options.sessionId, turnId, status);
    }
    async *submit(input, submitOptions = {}) {
        yield* this.submitInternal(input, submitOptions, false);
    }
    async compact(input) {
        const controller = this.options.manualCompactionController;
        if (!controller) {
            throw new Error("Manual compaction is unavailable for this agent session.");
        }
        if (this.state.status === "running" || this.state.currentTurnId !== undefined) {
            throw new Error("Agent session is not idle for manual compaction.");
        }
        this.state.status = "running";
        this.state.currentTurnId = input.turnId;
        try {
            const result = await controller.compact(input);
            return result;
        }
        finally {
            this.state.currentTurnId = undefined;
            // Manual maintenance is terminalized in the durable turn result. A
            // failed/aborted command must leave the agent reusable for a retry;
            // live busy ownership is held by AgentHandle rather than this snapshot.
            this.state.status = "idle";
        }
    }
    get pendingTurnCount() {
        return this.turnInbox.size;
    }
    pendingTurns() {
        return this.turnInbox.snapshot();
    }
    enqueueTurn(turn) {
        return this.turnInbox.enqueue(turn);
    }
    recordSubagentDescriptor(turnId, descriptor) {
        return this.eventRecorder.recordSubagentDescriptor(this.options.sessionId, turnId, descriptor);
    }
    discardQueuedTurn(itemId, reason) {
        return this.turnInbox.discard(itemId, reason);
    }
    discardQueuedTurns(reason) {
        return this.turnInbox.discardAll(reason);
    }
    async *submitQueuedTurn(turn) {
        const pending = this.turnInbox.peek();
        if (!pending || pending.itemId !== turn.itemId || pending.turnId !== turn.turnId) {
            throw new Error(`Queued turn ${turn.itemId} is not the next FIFO admission.`);
        }
        await this.eventRecorder.startTurn(this.options.sessionId, turn.turnId, turn.itemId);
        this.turnInbox.markStarted(turn.itemId, turn.turnId);
        yield* this.submitInternal(turn.input, {
            ...turn.submitOptions,
            turnId: turn.turnId,
        }, true);
    }
    async *submitInternal(input, submitOptions, turnAlreadyStarted) {
        const turnId = submitOptions.turnId ?? this.nextId();
        this.state.status = "running";
        this.state.currentTurnId = turnId;
        this.state.abortController = new AbortController();
        const controller = this.state.abortController;
        const execution = submitOptions.execution;
        const hookExecution = execution?.runId?.trim() && execution.operationId?.trim() ? {
            sessionId: this.state.sessionId,
            turnId,
            runId: execution.runId,
            operationId: execution.operationId,
            ...(execution.idempotencyKey !== undefined ? { idempotencyKey: execution.idempotencyKey } : {}),
        } : undefined;
        let settled = false;
        let sessionEndReason = "other";
        const settle = (result) => {
            if (settled || this.state.currentTurnId !== turnId || this.state.abortController !== controller)
                return;
            settled = true;
            if (result && !this.options.projections) {
                this.state.messages = result.messages;
                this.state.usage = mergeSessionUsage(this.state.usage, result.result.usage);
                this.state.permissionDenials = appendPermissionDenials(this.state.permissionDenials, result.result.permissionDenials);
            }
            this.state.status = result
                ? result.result.type === "aborted" ? "aborted" : result.result.type === "error" ? "failed" : "idle"
                : controller.signal.aborted ? "aborted" : "failed";
            this.state.currentTurnId = undefined;
            this.steerMailbox.finish(turnId);
        };
        try {
            yield { type: "session_started", sessionId: this.state.sessionId };
            const hasColdSteer = this.options.restoredEntries?.some(entry => entry.type === "inbox_mutation");
            const recovery = hasColdSteer ? await this.options.readRecoveryEntries?.() : undefined;
            if (recovery?.diagnostics.some(diagnostic => diagnostic.severity === "error")) {
                throw new Error("Cold Steer recovery source has invalid entries");
            }
            const durable = this.projectedDurableState();
            if (hasColdSteer && !durable)
                throw new Error("Cold Steer recovery requires an exact conversation mapping");
            const seed = hasColdSteer ? planColdSteerSeed({
                sessionId: this.state.sessionId,
                entries: recovery?.entries ?? this.options.restoredEntries,
                conversation: durable.conversation,
                abortSignal: controller.signal,
            }) : undefined;
            yield* this.options.turnRunner.run({
                hostLifecycle: {
                    start: async () => {
                        await this.options.lifecycle?.dispatch({
                            event: "SessionStart",
                            ...(hookExecution ? { execution: hookExecution } : {}),
                            baseInput: {
                                sessionId: this.state.sessionId,
                                transcriptPath: this.options.transcriptPath ?? "",
                                cwd: this.options.cwd ?? process.cwd(),
                            },
                            payload: { source: "startup" },
                            matchQuery: "SessionStart",
                            signal: controller.signal,
                        });
                        await this.options.lifecycle?.dispatch({
                            event: "Setup",
                            ...(hookExecution ? { execution: hookExecution } : {}),
                            baseInput: {
                                sessionId: this.state.sessionId,
                                transcriptPath: this.options.transcriptPath ?? "",
                                cwd: this.options.cwd ?? process.cwd(),
                            },
                            payload: {},
                            matchQuery: "Setup",
                            signal: controller.signal,
                        });
                    },
                    end: async (result) => {
                        sessionEndReason = result?.type === "aborted" || controller.signal.aborted ? "other" : "prompt_input_exit";
                        await this.options.lifecycle?.dispatch({
                            event: "SessionEnd",
                            ...(hookExecution ? { execution: hookExecution } : {}),
                            baseInput: {
                                sessionId: this.state.sessionId,
                                transcriptPath: this.options.transcriptPath ?? "",
                                cwd: this.options.cwd ?? process.cwd(),
                            },
                            payload: { reason: sessionEndReason },
                            matchQuery: "SessionEnd",
                            signal: controller.signal,
                        });
                    },
                    settle,
                },
                sessionId: this.state.sessionId,
                turnId,
                messages: seed?.messages ?? durable?.conversation.messages ?? this.state.messages,
                messageEntries: seed?.messageEntries ?? durable?.conversation.messageEntries,
                savedSteer: seed?.savedSteer,
                input,
                execution: submitOptions.execution,
                workspaceId: submitOptions.workspaceId,
                storageConfigVersion: submitOptions.storageConfigVersion,
                invocationLogSink: submitOptions.invocationLogSink,
                observation: submitOptions.observation,
                maxTurns: submitOptions.maxTurns,
                runMode: submitOptions.runMode,
                permissionMode: submitOptions.permissionMode,
                allowedReadFiles: submitOptions.allowedReadFiles,
                basePermissionMode: submitOptions.basePermissionMode,
                allowPlanModeTools: submitOptions.allowPlanModeTools,
                canPrompt: submitOptions.canPrompt,
                canElicit: submitOptions.canElicit,
                permissionRules: submitOptions.permissionRules,
                syntheticMessages: submitOptions.syntheticMessages,
                modelOverride: submitOptions.modelOverride,
                modelSelection: submitOptions.modelSelection,
                abortSignal: controller.signal,
                steer: {
                    open: () => this.steerMailbox.start(turnId),
                    drain: () => this.steerMailbox.drain(turnId),
                    drainOrClose: () => this.steerMailbox.drainOrClose(turnId),
                    claim: (itemId) => this.steerMailbox.claim(turnId, itemId),
                    ack: (itemId) => this.steerMailbox.ack(turnId, itemId),
                    close: () => this.steerMailbox.close(turnId),
                },
                turnAlreadyStarted,
            });
            yield { type: "session_ended", sessionId: this.state.sessionId, reason: sessionEndReason };
        }
        finally {
            settle(undefined);
        }
    }
    async dispose() {
        if (this.state.status === "running")
            this.abort("session_closed");
        await this.options.turnRunner.dispose?.();
    }
    abort(reason) {
        this.state.abortController.abort(reason === "acp_cancel" ? new DOMException(reason, "AbortError") : reason);
        this.state.status = "aborted";
    }
    steer(input) {
        if (this.state.status !== "running" || !this.state.currentTurnId) {
            return Promise.resolve({ accepted: false, reason: "no_active_turn" });
        }
        return this.steerMailbox.enqueue(input.turnId, {
            itemId: input.itemId,
            message: input.message,
            allowedReadFiles: input.allowedReadFiles,
        });
    }
    cancelSteer(input) {
        if (this.state.status !== "running" || !this.state.currentTurnId) {
            return Promise.resolve({ cancelled: false, reason: "no_active_turn" });
        }
        return this.steerMailbox.cancel(input.turnId, input.itemId);
    }
    snapshot() {
        return this.snapshotFromProjection();
    }
    snapshotForRuntimeReload() {
        const runtime = this.options.turnRunner.snapshotForRuntimeReload();
        const durable = this.projectedDurableState();
        return {
            state: cloneSessionStateForRuntimeReload(this.snapshotFromProjection(durable)),
            cwd: runtime.runtimeContext.cwd,
            transcriptPath: runtime.runtimeContext.transcriptPath,
            transcriptWriterState: runtime.transcriptWriterState,
            fileState: this.options.turnRunner.snapshotFileState(),
            metadata: durable?.metadata ?? runtime.metadata,
        };
    }
    async seedReadState(filePath, mtimeMs) {
        if (this.state.status === "running") {
            const error = Object.assign(new Error("Cannot seed file read state while a turn is active."), {
                code: "SESSION_BUSY",
            });
            throw error;
        }
        return this.options.turnRunner.seedReadState(filePath, mtimeMs);
    }
    async *replay() {
        for (const event of this.options.replayEvents ?? []) {
            yield event;
        }
    }
    nextId() {
        return this.options.uuid?.() ?? randomUUID();
    }
    projectedMessages() {
        return this.projectedDurableState()?.conversation.messages ?? this.state.messages;
    }
    snapshotFromProjection(durable = this.projectedDurableState()) {
        const snapshot = snapshotAgentSessionState(this.state);
        if (!durable)
            return snapshot;
        snapshot.messages = durable.conversation.messages;
        snapshot.usage = { ...durable.turnSummary.usage };
        snapshot.permissionDenials = durable.turnSummary.permissionDenials.map((denial) => ({ ...denial }));
        return snapshot;
    }
    projectedDurableState() {
        if (!this.options.projections)
            return undefined;
        const snapshot = this.options.projections.snapshot([
            AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation,
            AGENT_TRANSCRIPT_PROJECTION_NAMES.turnSummary,
            AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata,
        ]);
        return {
            conversation: requireSessionProjectionValue(snapshot, AGENT_TRANSCRIPT_PROJECTION_NAMES.conversation),
            turnSummary: requireSessionProjectionValue(snapshot, AGENT_TRANSCRIPT_PROJECTION_NAMES.turnSummary),
            metadata: requireSessionProjectionValue(snapshot, AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata),
        };
    }
}
export function createAgentSessionStateFromReplay(sessionId, replay) {
    return {
        ...createInitialAgentSessionState(sessionId),
        messages: replay.messages,
        usage: replay.usage,
        permissionDenials: replay.permissionDenials,
    };
}
