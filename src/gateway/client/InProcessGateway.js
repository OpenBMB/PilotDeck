import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { isAbsolute, resolve } from "node:path";
import { parseAgentRunMode } from "../../agent/protocol/input.js";
import { isAgentLoopResultUnknownError } from "../../agent/modules/transport/operationLedger.js";
import { buildGuardTripMessage, FailureGuard, } from "../../agent/policy/FailureGuard.js";
import { SUBAGENT_DEFINITIONS } from "../../agent/sub/builtinSubagentTypes.js";
import { isPilotDeckHookEvent } from "../../extension/hooks/protocol/events.js";
import { GatewayUserDialogBus, } from "../user-dialog/GatewayUserDialogBus.js";
import { AsyncQueue } from "../util/AsyncQueue.js";
import { isPermissionMode, permissionSettingsToRuleSet, readPermissionSettings, } from "../../permission/index.js";
import { GatewaySessionPermissionModeRegistry, } from "../permission/GatewaySessionPermissionModeRegistry.js";
import { SkillManagerError } from "../../extension/skills/index.js";
import { getPilotDeckInstallCommand } from "../../mcp/runtime/projectMcpSpec.js";
import { createVisibleErrorStatusDetail } from "../../status/agentStatus.js";
import { DialogGatewayError } from "../dialog/errors.js";
import { normalizeSessionModelSelection } from "../dialog/modelCatalog.js";
import { GatewayAttachmentTurnComposer } from "../dialog/GatewayAttachmentTurnComposer.js";
import { GatewayAgentEventProjector } from "./GatewayAgentEventProjector.js";
import { GatewayAgentEventTelemetryObserver } from "./GatewayAgentEventTelemetryObserver.js";
import { GatewayTurnEventCoordinator } from "./GatewayTurnEventCoordinator.js";
import { GatewayTurnTelemetryContextResolver } from "./GatewayTurnTelemetryContextResolver.js";
import { GatewayTurnReplacementCoordinator } from "./GatewayTurnReplacementCoordinator.js";
import { GatewayInteractionCoordinator } from "./GatewayInteractionCoordinator.js";
import { GatewayTurnCompletionFence } from "./GatewayTurnCompletionFence.js";
import { GatewayManualCompactionCoordinator } from "./GatewayManualCompactionCoordinator.js";
import { listProjectFiles } from "../dialog/projectFiles.js";
import { isPathWithinRoot } from "../../tool/builtin/filesystem/pathSafety.js";
import { RouterRuntimeError } from "../../router/index.js";
import { RunRegistryError } from "../run/RunRegistry.js";
import { createTurnObservation } from "../../agent/runtime/observation/TraceStore.js";
export { mapAgentEvent } from "./GatewayAgentEventProjector.js";
const PLAN_COMMAND_USAGE = "用法：/plan <任务>\n例如：/plan 设计一个新功能";
const COMPACT_COMMAND_USAGE = "用法：/compact";
const DEFAULT_REPLACEMENT_TRANSACTION_TIMEOUT_MS = 60_000;
const DEFAULT_ABORT_TURN_TIMEOUT_MS = 30_000;
const DEFAULT_ASYNC_HOOK_TIMEOUT_MS = 60_000;
const ASYNC_HOOK_OUTCOME_RETENTION_MS = 5 * 60_000;
const DEFAULT_USER_DIALOG_LEASE_MS = 30_000;
const MIN_USER_DIALOG_LEASE_MS = 1_000;
const MAX_USER_DIALOG_LEASE_MS = 5 * 60_000;
const MAX_REMOTE_UPLOAD_PART_BYTES = 8 * 1024 * 1024;
function toGatewayRunRecord(record) {
    return {
        sessionKey: record.sessionKey,
        ...(record.projectKey === undefined ? {} : { projectKey: record.projectKey }),
        runId: record.runId,
        state: record.state,
        revision: record.revision,
        lastSeq: record.lastSeq,
        acceptedAt: record.acceptedAt,
        updatedAt: record.updatedAt,
        ...(record.result === undefined ? {} : { result: structuredClone(record.result) }),
    };
}
/** A configured host ceiling also supplies the default when callers omit it. */
function capGatewayTurnLimit(value, cap) {
    if (cap === undefined)
        return value;
    return value === undefined ? cap : Math.min(value, cap);
}
function validateGatewayTurnLimits(limits) {
    if (!limits)
        return;
    if (limits.maxTurns !== undefined && (!Number.isSafeInteger(limits.maxTurns) || limits.maxTurns <= 0)) {
        throw new DialogGatewayError("INVALID_GATEWAY_TURN_LIMIT", "turnLimits.maxTurns must be a positive safe integer.");
    }
    const removedBudget = validateRemovedBudgetOptions(limits);
    if (removedBudget)
        throw new DialogGatewayError("UNSUPPORTED_BUDGET_OPTION", removedBudget);
}
function turnKey(sessionKey, runId) {
    return `${sessionKey}\0${runId}`;
}
async function settlesWithin(promise, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            promise.then(() => true, (caughtError) => { logCaughtError("gateway/client/InProcessGateway.settlesWithin:513", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return true; }),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve(false), timeoutMs);
            }),
        ]);
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
}
export class InProcessGateway {
    router;
    options;
    now;
    uuid;
    attachmentTurnComposer;
    agentEventProjector;
    ownsAgentEventProjector;
    disposed = false;
    projectionClosePromise;
    disposeAsyncPromise;
    disposalFailed = false;
    disposalFailure;
    agentEventTelemetryObserver;
    turnEventCoordinator;
    turnTelemetryContextResolver;
    turnReplacementCoordinator;
    interactionCoordinator;
    permissionModes;
    permissionMutations = new Map();
    sessionCloseDrains = new Map();
    permissionProjectKeys = new Map();
    projectCloseDrains = new Map();
    pausedPermissionProjects = new Set();
    permissionLifecycleDrain;
    turnCompletionFence;
    manualCompactionCoordinator;
    abortTurnTimeoutMs;
    pendingAsyncHooks = new Map();
    asyncHookOutcomes = new Map();
    asyncHookDeliveries = new Set();
    asyncHookDrain;
    userDialogBus;
    /** Project identity used only to scope observational dialog notifications. */
    dialogProjectKeys = new Map();
    activeFailureGuards = new Map();
    abortedTurnReasons = new Map();
    /** One active turn at a time for a host workspace, across session keys. */
    workspaceAdmissions = new Map();
    constructor(router, options = {}) {
        this.router = router;
        this.options = options;
        this.now = options.now ?? (() => new Date());
        this.uuid = options.uuid ?? randomUUID;
        this.abortTurnTimeoutMs = Math.max(1, options.abortTurnTimeoutMs ?? DEFAULT_ABORT_TURN_TIMEOUT_MS);
        this.userDialogBus = new GatewayUserDialogBus({
            now: this.now,
            uuid: this.uuid,
            onChange: (change) => {
                const projectKey = this.dialogProjectKeys.get(change.sessionKey);
                options.onUserDialogChange?.({
                    ...change,
                    ...(projectKey ? { projectKey } : {}),
                });
            },
        });
        validateGatewayTurnLimits(options.turnLimits);
        this.attachmentTurnComposer = options.attachmentTurnComposer ?? new GatewayAttachmentTurnComposer({
            ...(options.attachmentResolver ? { attachmentResolver: options.attachmentResolver } : {}),
        });
        this.ownsAgentEventProjector = !options.agentEventProjector;
        this.agentEventProjector = options.agentEventProjector ?? new GatewayAgentEventProjector({
            toolResultArtifacts: options.toolResultArtifacts,
            toolResultsDir: options.toolResultsDir,
        });
        this.agentEventTelemetryObserver = options.agentEventTelemetryObserver
            ?? new GatewayAgentEventTelemetryObserver({ telemetry: options.telemetry });
        this.turnEventCoordinator = options.turnEventCoordinator
            ?? new GatewayTurnEventCoordinator({ replayStore: options.turnReplayStore });
        this.turnTelemetryContextResolver = options.turnTelemetryContextResolver
            ?? new GatewayTurnTelemetryContextResolver();
        this.turnReplacementCoordinator = options.turnReplacementCoordinator
            ?? new GatewayTurnReplacementCoordinator({
                storage: {
                    replaceLastTurn: options.replaceLastTurn,
                    finalizeLastTurnReplacement: options.finalizeLastTurnReplacement,
                },
                session: {
                    activeTurnRunId: (sessionKey) => this.router.activeTurnRunId(sessionKey),
                    hasActiveTurn: (sessionKey) => this.router.hasActiveTurn(sessionKey),
                    abortExpectedTurn: (sessionKey, runId) => this.abortTurn({
                        sessionKey,
                        runId,
                        reason: "message_replaced",
                    }),
                    closeSession: (sessionKey) => this.router.close(sessionKey),
                },
                timeoutMs: options.replacementTransactionTimeoutMs ?? DEFAULT_REPLACEMENT_TRANSACTION_TIMEOUT_MS,
                deferFinalizationUntilDrained: options.deferReplacementFinalizationUntilDrained,
            });
        this.interactionCoordinator = options.interactionCoordinator
            ?? new GatewayInteractionCoordinator({
                permissionGrants: options.permissionGrants,
            });
        this.permissionModes = options.permissionModes ?? new GatewaySessionPermissionModeRegistry();
        this.turnCompletionFence = options.turnCompletionFence ?? new GatewayTurnCompletionFence();
        this.manualCompactionCoordinator = options.manualCompactionCoordinator
            ?? new GatewayManualCompactionCoordinator({ router: this.router });
    }
    /**
     * B1 — exposed so per-session bridge channels can find the bus / emit
     * sink without going through `respondElicitation`. Caller MUST already
     * hold a sessionKey.
     */
    getElicitationBus() {
        return this.interactionCoordinator.getElicitationBus();
    }
    getUserDialogBus() {
        return this.userDialogBus;
    }
    async sopStatus(input) {
        if (!this.options.sopStatus)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "StaffDeck SOP status is unavailable.");
        return this.options.sopStatus(input);
    }
    async sopExecution(input) {
        if (!this.options.sopExecution)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "SOP execution unavailable");
        return this.options.sopExecution(input);
    }
    async resumeSop(input) {
        if (!this.options.resumeSop)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "StaffDeck SOP resume is unavailable.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot resume StaffDeck SOP while a turn is active.");
        try {
            return await this.options.resumeSop(input);
        }
        catch (error) {
            logCaughtError("gateway/client/InProcessGateway.InProcessGateway.resumeSop:634", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, requestId: input?.requestId }));
            if (error instanceof DialogGatewayError)
                throw error;
            const code = typeof error === "object" && error !== null && typeof error.code === "string"
                ? error.code
                : "SOP_RESUME_FAILED";
            const status = typeof error === "object" && error !== null ? error.status : undefined;
            throw new DialogGatewayError(code, error instanceof Error ? error.message : String(error), typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599 ? { httpStatus: status } : undefined);
        }
    }
    /**
     * Web Phase 2 — exposed so per-session bridge channels (or tests) can
     * register pending permission decisions and emit `permission_request`
     * events.
     */
    getPermissionBus() {
        return this.interactionCoordinator.getPermissionBus();
    }
    getInteractionReconnectPort() {
        return this.interactionCoordinator.getReconnectPort();
    }
    getInteractionBinding(sessionKey) {
        return this.interactionCoordinator.getBinding(sessionKey);
    }
    reconnectInteraction(input) {
        return this.interactionCoordinator.reconnect(input);
    }
    disconnectInteraction(input) {
        return this.interactionCoordinator.disconnect(input);
    }
    /**
     * Push a synthesized {@link GatewayEvent} into the active `submitTurn`
     * stream for the given session. Returns true when a sink existed and
     * the event was queued, false otherwise (e.g. no turn currently in
     * progress for that session).
     *
     * Used by per-session bridge hooks (notably the interactive
     * permission hook) that need to surface UI prompts mid-turn without
     * waiting for the agent's own event loop to emit them.
     */
    emitForSession(sessionKey, event) {
        return this.turnEventCoordinator.emit(sessionKey, event);
    }
    /**
     * Registers an SDK HTTP-hook marker against the currently active turn.
     * This is a default-absent protocol adapter: ordinary native hooks never
     * allocate a deferred record or change their lifecycle behavior.
     */
    registerAsyncHook(input) {
        if (this.disposed)
            return;
        const runId = this.router.activeTurnRunId(input.sessionKey);
        if (!runId || !input.invocationId.trim())
            return;
        const existing = this.pendingAsyncHooks.get(input.invocationId);
        if (existing) {
            if (existing.sessionKey === input.sessionKey && existing.runId === runId)
                return;
            throw new DialogGatewayError("ASYNC_HOOK_INVOCATION_CONFLICT", "Async hook invocation id is already owned by another active turn.");
        }
        const timeoutMs = Math.max(1, input.timeoutMs ?? DEFAULT_ASYNC_HOOK_TIMEOUT_MS);
        const pending = {
            invocationId: input.invocationId,
            sessionKey: input.sessionKey,
            runId,
            hookName: input.hookName,
            hookEvent: input.hookEvent,
            expiresAt: Date.now() + timeoutMs,
            includeHookEvents: input.includeHookEvents,
        };
        pending.timeout = setTimeout(() => this.expireAsyncHook(pending), timeoutMs);
        pending.timeout.unref?.();
        this.pendingAsyncHooks.set(pending.invocationId, pending);
    }
    broadcastRetryProgress(detail) {
        if (!detail.turnId || this.router.activeTurnRunId(detail.sessionId) !== detail.turnId)
            return;
        const event = {
            type: "agent_status",
            event: "retry_progress",
            detail: {
                attempt: detail.attempt,
                maxAttempts: detail.maxAttempts,
                delayMs: detail.delayMs,
                reason: detail.reason,
                provider: detail.provider,
                model: detail.model,
            },
        };
        this.emitForSession(detail.sessionId, event);
        const active = this.activeFailureGuards.get(detail.sessionId);
        if (active?.runId === detail.turnId && !active.guard.isTripped) {
            const trip = active.guard.onModelFailure();
            if (trip)
                void active.trip(trip, { provider: detail.provider, model: detail.model });
        }
    }
    async *submitTurn(input) {
        const permissionProjectKey = input.projectKey ? resolve(input.projectKey) : this.permissionProjectKeys.get(input.sessionKey);
        if (permissionProjectKey && this.pausedPermissionProjects.has(permissionProjectKey)) {
            yield { type: "error", code: "SESSION_BUSY", message: "Project is closed.", recoverable: true };
            return;
        }
        if (this.preparingSessions.has(input.sessionKey)) {
            yield { type: "error", code: "SESSION_BUSY", message: "Session preparation is in progress.", recoverable: true };
            return;
        }
        input = {
            ...input,
            ...(input.modelSelection
                ? { modelSelection: normalizeSessionModelSelection(input.modelSelection) }
                : {}),
            ...(input.modelOverride
                ? { modelOverride: normalizeSessionModelSelection(input.modelOverride) }
                : {}),
        };
        if (input.projectKey)
            this.dialogProjectKeys.set(input.sessionKey, input.projectKey);
        if (input.interactionBinding) {
            const reconnect = this.interactionCoordinator.reconnectForTurn(input.sessionKey, input.interactionBinding);
            if (reconnect.outcome === "stale_binding") {
                yield {
                    type: "error",
                    code: "interaction_reconnect_required",
                    message: "This session has reconnectable interaction requests. Reconnect with the previous binding before submitting a new turn.",
                    recoverable: true,
                };
                return;
            }
        }
        const invalidPermission = validateGatewayPermissionModes(input);
        if (invalidPermission) {
            yield {
                type: "error",
                code: "INVALID_PERMISSION_MODE",
                message: invalidPermission,
                recoverable: true,
            };
            return;
        }
        const invalidRunId = validateGatewayRunId(input.runId);
        if (invalidRunId) {
            yield { type: "error", runId: typeof input.runId === "string" ? input.runId : undefined, code: "INVALID_RUN_ID", message: invalidRunId, recoverable: true };
            return;
        }
        const invalidTrustedContext = validateGatewayTrustedContext(input.trustedContext);
        if (invalidTrustedContext) {
            yield { type: "error", runId: input.runId, code: "INVALID_TRUSTED_CONTEXT", message: invalidTrustedContext, recoverable: true };
            return;
        }
        const invalidBudgetOptions = validateRemovedBudgetOptions(input);
        if (invalidBudgetOptions) {
            yield {
                type: "error",
                code: "UNSUPPORTED_BUDGET_OPTION",
                message: invalidBudgetOptions,
                recoverable: true,
            };
            return;
        }
        const compactCommand = parseCompactCommand(input.message);
        if (compactCommand.isCompactCommand) {
            if (!compactCommand.valid) {
                yield { type: "assistant_text_delta", text: COMPACT_COMMAND_USAGE };
                yield { type: "turn_completed", usage: {}, finishReason: "completed" };
                return;
            }
            const runId = input.runId ?? this.uuid();
            yield* this.manualCompactionCoordinator.execute({
                sessionKey: input.sessionKey,
                runId,
                timeoutMs: input.timeoutMs,
            });
            return;
        }
        const plannedInput = normalizePlanCommandInput(input);
        if (!plannedInput) {
            yield {
                type: "assistant_text_delta",
                text: PLAN_COMMAND_USAGE,
            };
            yield {
                type: "turn_completed",
                usage: {},
                finishReason: "completed",
            };
            return;
        }
        input = plannedInput;
        let authorizedTrustedContext;
        if (input.trustedContext && input.trustedContext.length > 0) {
            const authorizer = this.options.trustedContextAuthorizer;
            if (!authorizer) {
                yield {
                    type: "error",
                    runId: input.runId,
                    code: "CAPABILITY_UNAVAILABLE",
                    message: "trustedContext requires a Gateway trusted-context authorizer.",
                    recoverable: true,
                };
                return;
            }
            try {
                authorizedTrustedContext = await Promise.all(input.trustedContext.map(async (context) => {
                    const decision = await authorizer.authorize({
                        sessionKey: input.sessionKey,
                        projectKey: input.projectKey,
                        channelKey: input.channelKey,
                        context,
                    });
                    if (!decision || typeof decision.principal !== "string" || !decision.principal.trim()
                        || typeof decision.source !== "string" || !decision.source.trim()) {
                        throw new DialogGatewayError("INVALID_TRUSTED_CONTEXT_AUTHORIZATION", "Trusted context authorizer returned an invalid decision.");
                    }
                    return { context: { ...context, source: decision.source }, authorizedPrincipal: decision.principal };
                }));
            }
            catch (error) {
                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:869", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, runId: input?.runId }));
                yield {
                    type: "error",
                    runId: input.runId,
                    code: error instanceof DialogGatewayError ? error.code : "TRUSTED_CONTEXT_UNAUTHORIZED",
                    message: error instanceof Error ? error.message : String(error),
                    recoverable: true,
                };
                return;
            }
        }
        if (input.sdkPermissionMode) {
            // Older SDK callers may send the adapter mode as a turn field. Fold it
            // into the same session-config path so the runtime has one ownership
            // boundary and native permission mode remains untouched.
            input = {
                ...input,
                sdkSessionConfig: {
                    ...(input.sdkSessionConfig ?? {}),
                    permissionMode: input.sdkPermissionMode,
                },
            };
        }
        const runId = input.runId ?? this.uuid();
        if (this.options.runRegistry) {
            try {
                const accepted = await this.options.runRegistry.accept({
                    sessionKey: input.sessionKey,
                    projectKey: input.projectKey,
                    runId,
                    requestMaterial: serializeRunRequestMaterial(input),
                });
                if (accepted.duplicate) {
                    const replay = await this.options.runRegistry.events({ sessionKey: input.sessionKey, runId, projectKey: input.projectKey });
                    for (const item of replay)
                        yield item.event;
                    return;
                }
            }
            catch (error) {
                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:907", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                const isConflict = error instanceof RunRegistryError && error.code === "conflict";
                yield {
                    type: "error",
                    runId,
                    code: isConflict ? "conflict" : "result_unknown",
                    message: error instanceof Error ? error.message : String(error),
                    recoverable: isConflict,
                    ...(isConflict ? {} : {
                        userHint: "Gateway acceptance could not be durably confirmed. Inspect the run state before retrying.",
                    }),
                };
                return;
            }
        }
        const persistPreflightEvent = async (event) => {
            if (!this.options.runRegistry)
                return event;
            try {
                await this.options.runRegistry.append({
                    sessionKey: input.sessionKey,
                    projectKey: input.projectKey,
                    runId,
                    event,
                });
            }
            catch (error) {
                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.persistPreflightEvent:931", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                return {
                    type: "error",
                    runId,
                    code: "result_unknown",
                    message: "Gateway could not durably persist the preflight result.",
                    recoverable: false,
                    userHint: "Do not resubmit this run automatically. Inspect the Gateway run state before retrying.",
                };
            }
            return event;
        };
        const workspaceId = this.options.workspaceId ?? this.options.workspaceIdResolver?.(input.projectKey);
        const setSdkSessionConfig = this.options.setSdkSessionConfig;
        const replacementClaim = this.turnReplacementCoordinator.claimForSubmit(input.sessionKey, runId);
        let turnReserved = false;
        let workspaceReserved = false;
        const workspaceTurnKey = turnKey(input.sessionKey, runId);
        const releaseWorkspace = () => {
            if (!workspaceReserved || !workspaceId)
                return;
            if (this.workspaceAdmissions.get(workspaceId) === workspaceTurnKey)
                this.workspaceAdmissions.delete(workspaceId);
            workspaceReserved = false;
        };
        const reserveWorkspace = () => {
            if (!workspaceId)
                return true;
            const owner = this.workspaceAdmissions.get(workspaceId);
            if (owner && owner !== workspaceTurnKey)
                return false;
            this.workspaceAdmissions.set(workspaceId, workspaceTurnKey);
            workspaceReserved = true;
            return true;
        };
        let turnCompletion;
        let confirmationHandle;
        let confirmation = "unknown";
        const reserveCompletionFence = () => {
            turnCompletion ??= this.turnCompletionFence.begin(input.sessionKey, runId);
            confirmationHandle = turnCompletion;
        };
        const releasePreflight = () => {
            if (turnReserved) {
                this.router.endTurn(input.sessionKey, runId);
                turnReserved = false;
            }
            releaseWorkspace();
            if (turnCompletion) {
                this.turnCompletionFence.settleConfirmation?.(turnCompletion, "unknown");
                this.turnCompletionFence.complete(input.sessionKey, turnCompletion);
                turnCompletion = undefined;
            }
            this.turnReplacementCoordinator.releaseSubmitClaim(input.sessionKey, runId);
        };
        if (replacementClaim === "conflict") {
            const message = "This session is waiting for its edited replacement turn to be accepted.";
            yield await persistPreflightEvent({
                type: "error",
                runId,
                code: "replace_turn_pending",
                message,
                recoverable: true,
                userHint: "Wait for the edited message transaction to finish, then try again.",
            });
            return;
        }
        if (this.turnReplacementCoordinator.hasTranscriptWriteReservation(input.sessionKey)) {
            releasePreflight();
            yield await persistPreflightEvent({
                type: "error",
                runId,
                code: "replace_turn_pending",
                message: "This session transcript is currently being updated.",
                recoverable: true,
                userHint: "Wait for the session update to finish, then try again.",
            });
            return;
        }
        if (input.sdkSessionConfig) {
            if (!setSdkSessionConfig) {
                releasePreflight();
                yield await persistPreflightEvent({
                    type: "error",
                    runId,
                    code: "CAPABILITY_UNAVAILABLE",
                    message: "sdk_session_config is unavailable.",
                    recoverable: true,
                });
                return;
            }
            try {
                validateSdkSessionConfig(input.sdkSessionConfig);
            }
            catch (error) {
                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1018", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                releasePreflight();
                yield await persistPreflightEvent({
                    type: "error",
                    runId,
                    code: error instanceof DialogGatewayError ? error.code : "INVALID_SDK_SESSION_CONFIG",
                    message: error instanceof Error ? error.message : String(error),
                    recoverable: true,
                });
                return;
            }
        }
        if (this.preparingSessions.has(input.sessionKey) || !this.router.beginTurn(input.sessionKey, runId)) {
            releasePreflight();
            const sdkConfigAdmission = input.sdkSessionConfig !== undefined;
            const message = sdkConfigAdmission
                ? "Cannot change SDK session configuration while a turn is active."
                : `Session ${input.sessionKey} already has an active turn.`;
            const userHint = "Wait for the current turn to finish or stop it before sending another message.";
            if (!sdkConfigAdmission) {
                yield {
                    type: "agent_status",
                    event: "session_busy",
                    detail: createVisibleErrorStatusDetail({
                        message,
                        code: "session_busy",
                        userHint,
                        scope: "session",
                        source: "gateway",
                    }),
                };
            }
            yield await persistPreflightEvent({
                type: "error",
                runId,
                code: sdkConfigAdmission ? "SESSION_BUSY" : "session_busy",
                message,
                recoverable: true,
                ...(sdkConfigAdmission ? {} : { userHint }),
            });
            return;
        }
        turnReserved = true;
        if (!reserveWorkspace()) {
            releasePreflight();
            const event = {
                type: "error",
                runId,
                code: "workspace_busy",
                message: `Workspace ${workspaceId} already has an active turn.`,
                recoverable: true,
                userHint: "Wait for the active workspace turn to finish before retrying.",
            };
            yield await persistPreflightEvent(event);
            return;
        }
        try {
            reserveCompletionFence();
            if (input.sdkSessionConfig) {
                try {
                    const configUpdate = await setSdkSessionConfig(input.sessionKey, input.sdkSessionConfig, input.projectKey, turnCompletion.signal);
                    if (turnCompletion.signal.aborted) {
                        releasePreflight();
                        yield await persistPreflightEvent({ type: "turn_completed", runId, usage: {}, finishReason: "aborted_streaming" });
                        return;
                    }
                    if (configUpdate.changed)
                        this.router.markSessionDirty(input.sessionKey, "sdk_session_config_changed");
                }
                catch (error) {
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1089", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                    if (turnCompletion?.signal.aborted) {
                        releasePreflight();
                        yield await persistPreflightEvent({ type: "turn_completed", runId, usage: {}, finishReason: "aborted_streaming" });
                        return;
                    }
                    releasePreflight();
                    yield await persistPreflightEvent({
                        type: "error",
                        runId,
                        code: error instanceof DialogGatewayError ? error.code : "INVALID_SDK_SESSION_CONFIG",
                        message: error instanceof Error ? error.message : String(error),
                        recoverable: true,
                    });
                    return;
                }
            }
            const explicitModel = input.modelSelection?.mode === "model"
                ? input.modelSelection
                : input.modelOverride;
            if (this.options.assertSdkModelAllowed) {
                try {
                    this.options.assertSdkModelAllowed(input.sessionKey, explicitModel, input.projectKey);
                }
                catch (error) {
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1112", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                    releasePreflight();
                    yield await persistPreflightEvent({
                        type: "error",
                        runId,
                        code: error instanceof DialogGatewayError ? error.code : "INVALID_SDK_SESSION_CONFIG",
                        message: error instanceof Error ? error.message : String(error),
                        recoverable: true,
                    });
                    return;
                }
            }
            try {
                await this.options.clearRecoveredUserDialogs?.({
                    sessionKey: input.sessionKey,
                    projectKey: input.projectKey,
                });
                if (turnCompletion.signal.aborted) {
                    releasePreflight();
                    yield await persistPreflightEvent({ type: "turn_completed", runId, usage: {}, finishReason: "aborted_streaming" });
                    return;
                }
            }
            catch (error) {
                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1134", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                releasePreflight();
                yield await persistPreflightEvent({
                    type: "error",
                    runId,
                    code: "gateway_dialog_recovery_cleanup_failed",
                    message: error instanceof Error ? error.message : String(error),
                    recoverable: true,
                    userHint: "Retry the turn after the Gateway storage is available.",
                });
                return;
            }
            const activeTurnCompletion = turnCompletion;
            let observation;
            try {
                observation = this.options.createTurnObservation
                    ? this.options.createTurnObservation({ sessionKey: input.sessionKey, projectKey: input.projectKey, runId, workspaceId })
                    : createTurnObservation({ workspaceId, execution: { runId, operationId: runId } }, input.sessionKey, runId);
            }
            catch (error) {
                logCaughtError("gateway.observation_factory", error, "warn", { runId, sessionId: input.sessionKey });
                releasePreflight();
                yield await persistPreflightEvent({ type: "error", runId, code: "gateway_observation_setup_failed",
                    message: error instanceof Error ? error.message : String(error), recoverable: true });
                return;
            }
            const releaseObservation = observation.retainProducer();
            observation.record("lifecycle", "gateway.run.started", { entityChange: {
                    entity: { type: "gateway.run", id: runId, owner: "InProcessGateway", scope: "session" }, action: "execute", phase: "started",
                } });
            const queue = new AsyncQueue();
            const pendingRunRegistryWrites = new Set();
            // Host completion is already finalized. Buffer its public terminal until
            // the compatible event stream drains so RunRegistry closes delivery last.
            const deferredTerminalEvents = [];
            let registryPersistenceFailure;
            let registryFailurePublished = false;
            const enqueueGatewayEvent = (event) => {
                if (!this.options.runRegistry) {
                    queue.enqueue(event);
                    return;
                }
                const write = this.options.runRegistry.append({
                    sessionKey: input.sessionKey,
                    projectKey: input.projectKey,
                    runId,
                    event,
                }).then(() => {
                    queue.enqueue(event);
                }).catch((error) => {
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.enqueueGatewayEvent.write:1163", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                    registryPersistenceFailure ??= error;
                    if (!registryFailurePublished) {
                        registryFailurePublished = true;
                        queue.enqueue({
                            type: "error",
                            runId,
                            code: "result_unknown",
                            message: "Gateway could not durably persist the run result.",
                            recoverable: false,
                            userHint: "Do not resubmit this run automatically. Inspect the Gateway run state before retrying.",
                        });
                    }
                });
                pendingRunRegistryWrites.add(write);
                void write.finally(() => pendingRunRegistryWrites.delete(write));
            };
            this.turnEventCoordinator.start(input.sessionKey, runId, enqueueGatewayEvent);
            const stopCancelledAdmission = () => {
                if (!activeTurnCompletion.signal.aborted)
                    return false;
                enqueueGatewayEvent({ type: "turn_completed", runId, usage: {}, finishReason: "aborted_streaming" });
                return true;
            };
            const emitGatewayFailureStatus = async (status) => {
                await this.recordGatewayStatusMessage({
                    sessionKey: input.sessionKey,
                    turnId: runId,
                    projectKey: input.projectKey,
                    status,
                });
                const statusEvent = {
                    type: "agent_status",
                    runId,
                    event: status.event,
                    detail: status.detail,
                };
                this.turnEventCoordinator.record(input.sessionKey, statusEvent);
                enqueueGatewayEvent(statusEvent);
            };
            if (input.workspaceCwd && this.options.setSessionCwd) {
                this.options.setSessionCwd(input.sessionKey, input.workspaceCwd);
            }
            const telemetryContext = this.turnTelemetryContextResolver.resolve(input);
            let timeoutHandle;
            let timeoutSettlement;
            let timedOut = false;
            let uploadedAttachmentLease;
            let failureGuard;
            let guardTripSettlement;
            let sessionWorkspaceDir;
            let preSnapshotCommitted = false;
            let turnSucceeded = false;
            let postFailureKind;
            let postFailureReason;
            let workspaceStable = true;
            let statusPersistenceFailure;
            let confirmationFailed = false;
            let consumedNaturally = false;
            const capturePostAgentSnapshot = async () => {
                if (!this.options.snapshotRecorder || !workspaceId || !sessionWorkspaceDir
                    || !preSnapshotCommitted || turnSucceeded)
                    return;
                const abortReason = this.abortedTurnReasons.get(turnKey(input.sessionKey, runId));
                const failureKind = timedOut
                    ? "timeout"
                    : postFailureKind ?? (abortReason ? "interrupted" : "unknown");
                const failureReason = postFailureReason ?? abortReason ?? "turn_failed_or_aborted";
                try {
                    const result = await this.options.snapshotRecorder.capturePostAgent({
                        workspaceId,
                        sessionId: input.sessionKey,
                        turnId: runId,
                        runId,
                        workspaceDir: sessionWorkspaceDir,
                        workspaceStable,
                        failureKind,
                        failureReason,
                    });
                    if (result.state === "failed") {
                        confirmationFailed = true;
                        console.error(`[pilotdeck] post_agent workspace snapshot failed session=${input.sessionKey} run=${runId}: ${result.error ?? "unknown error"}`);
                    }
                }
                catch (error) {
                    confirmationFailed = true;
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.capturePostAgentSnapshot:1253", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", () => ({ runId: runId, sessionId: input?.sessionKey }));
                }
            };
            const timingStart = performance.now();
            let timingPrevious = timingStart;
            const timingStages = {};
            const markTiming = (stage) => {
                const current = performance.now();
                timingStages[stage] = Math.round(current - timingPrevious);
                timingPrevious = current;
            };
            let completedEventAt;
            // Background pump: agent events → queue.
            let pumpFinished = false;
            const pump = (async () => {
                try {
                    // Refresh only after beginTurn has reserved the session. Replacement
                    // submissions claim their transaction before this await, so an
                    // expiration callback cannot roll the transcript back underneath a
                    // submission that is already starting.
                    if (this.options.refreshConfigBeforeTurn) {
                        try {
                            await this.options.refreshConfigBeforeTurn();
                        }
                        catch (caughtError) {
                            logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1282", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                            // Keep streaming on the previous snapshot rather than failing a
                            // turn over a transient yaml read error.
                        }
                    }
                    if (stopCancelledAdmission())
                        return;
                    markTiming("configMs");
                    const failureGuardConfig = this.options.resolveRunPolicy?.()?.failureGuard;
                    failureGuard = failureGuardConfig?.enabled ? new FailureGuard(failureGuardConfig) : undefined;
                    const session = await this.router.getOrCreate({
                        sessionKey: input.sessionKey,
                        projectKey: input.projectKey,
                        channelKey: input.channelKey,
                        allowedTools: input.allowedTools,
                        disallowedTools: input.disallowedTools,
                    });
                    if (stopCancelledAdmission())
                        return;
                    if (this.options.snapshotRecorder && workspaceId) {
                        sessionWorkspaceDir = session.snapshotForRuntimeReload().cwd;
                    }
                    if (failureGuard) {
                        const trip = (guardTrip, model) => {
                            const settlement = (async () => {
                                const built = buildGuardTripMessage(guardTrip, model);
                                try {
                                    await emitGatewayFailureStatus(createGatewayFailureStatus({
                                        event: "run_policy_stopped",
                                        code: built.code,
                                        message: built.message,
                                        userHint: built.message,
                                        detail: { kind: guardTrip.kind, ...built.detail },
                                    }));
                                }
                                finally {
                                    try {
                                        session.abort(`run_policy:${built.code}`);
                                    }
                                    catch (caughtError) {
                                        confirmationFailed = true;
                                        logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump.trip.settlement:1317", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                                        // The existing AgentSession terminal path remains authoritative.
                                    }
                                }
                            })();
                            guardTripSettlement = settlement;
                            return settlement;
                        };
                        this.activeFailureGuards.set(input.sessionKey, { runId, guard: failureGuard, trip });
                    }
                    const operationDeadline = operationDeadlineForTimeout(input.timeoutMs, this.now);
                    if (input.timeoutMs !== undefined && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0) {
                        const settleTimeout = async () => {
                            timedOut = true;
                            turnSucceeded = false;
                            const message = `Turn exceeded the ${input.timeoutMs}ms timeout.`;
                            const timeoutStatus = createGatewayFailureStatus({
                                event: "turn_timeout",
                                code: "turn_timeout",
                                message,
                                userHint: "The turn exceeded its wall-clock limit. Retry with a smaller task or increase the timeout.",
                                detail: { timeoutMs: input.timeoutMs },
                            });
                            this.interactionCoordinator.rejectPendingTurn(input.sessionKey, "turn_timeout");
                            try {
                                session.abort(`timeout:${runId}`);
                            }
                            catch (caughtError) {
                                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump.settleTimeout:1343", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                                // Persistence and publication below still settle the timed-out
                                // operation when an injected session cannot abort cleanly.
                            }
                            try {
                                await this.recordAgentStatusMessage({
                                    sessionKey: input.sessionKey,
                                    turnId: runId,
                                    projectKey: input.projectKey,
                                    status: timeoutStatus,
                                });
                                const statusEvent = {
                                    type: "agent_status",
                                    runId,
                                    event: timeoutStatus.event,
                                    detail: timeoutStatus.detail,
                                };
                                this.turnEventCoordinator.record(input.sessionKey, statusEvent);
                                enqueueGatewayEvent(statusEvent);
                            }
                            catch (error) {
                                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump.settleTimeout:1362", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                            }
                            const gatewayEvent = {
                                type: "error",
                                runId,
                                code: "turn_timeout",
                                message,
                                recoverable: false,
                                userHint: "The turn exceeded its wall-clock limit. Retry with a smaller task or increase the timeout.",
                            };
                            this.turnEventCoordinator.record(input.sessionKey, gatewayEvent);
                            enqueueGatewayEvent(gatewayEvent);
                            await Promise.all(pendingRunRegistryWrites);
                            queue.close();
                        };
                        timeoutHandle = setTimeout(() => {
                            timeoutSettlement = settleTimeout().catch((error) => {
                                logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1379", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                                queue.close();
                            });
                        }, input.timeoutMs);
                    }
                    const permissionSettings = readPermissionSettings();
                    const requestedInputMode = normalizeGatewayModeForLegacyInput(input.mode);
                    const inputMode = requestedInputMode ?? this.permissionModes.get(input.sessionKey);
                    const runMode = normalizeGatewayRunMode(input.runMode)
                        ?? (inputMode === "plan" ? "plan" : "agent");
                    const livePermissionMode = this.permissionModes.get(input.sessionKey);
                    const permissionMode = inputMode
                        ?? livePermissionMode
                        ?? this.options.defaultPermissionMode
                        ?? (permissionSettings.skipPermissions ? "bypassPermissions" : undefined);
                    const basePermissionMode = normalizeGatewayModeForLegacyInput(input.basePermissionMode) ?? this.permissionModes.getBase?.(input.sessionKey)
                        ?? (requestedInputMode !== "plan" ? requestedInputMode : undefined)
                        ?? this.options.defaultPermissionMode;
                    const allowPlanModeTools = input.allowPlanModeTools ?? inputMode === "plan";
                    const persistedRules = permissionSettingsToRuleSet(permissionSettings);
                    const sessionAllowRules = this.interactionCoordinator.sessionAllowRules(input.sessionKey);
                    this.options.telemetry?.trackFeatureLoopStage({
                        module: "session",
                        ownerModule: telemetryContext.ownerModule,
                        executionKind: telemetryContext.executionKind,
                        phase: telemetryContext.phase,
                        loopStage: "loop_start",
                        outcome: "success",
                        sessionId: input.sessionKey,
                        metadata: {
                            runId,
                            channelKey: input.channelKey,
                            permissionMode: permissionMode ?? "default",
                        },
                    });
                    // Promote a text-only turn to blocks when the host channel attached
                    // files/images. UI uploads come through this path; resolving them here
                    // keeps attachment semantics in the gateway for every client.
                    uploadedAttachmentLease = input.uploadedAttachments?.length
                        ? await this.resolveUploadedAttachments(input)
                        : undefined;
                    if (stopCancelledAdmission())
                        return;
                    const attachments = [...(input.attachments ?? []), ...(uploadedAttachmentLease?.attachments ?? [])];
                    const { agentInput, allowedReadFiles } = await this.prepareAttachmentTurn(input.message, attachments, input.projectKey, input.sessionKey);
                    if (stopCancelledAdmission())
                        return;
                    const syntheticMessages = [
                        ...(input.syntheticMessages ?? []).map((s) => ({
                            role: "user",
                            content: [{ type: "text", text: s.text }],
                            metadata: { synthetic: true, purpose: s.purpose ?? "channel_hint" },
                        })),
                        ...(authorizedTrustedContext ?? []).map(({ context, authorizedPrincipal }) => ({
                            role: "user",
                            content: [{ type: "text", text: context.text }],
                            metadata: {
                                synthetic: true,
                                purpose: "trusted_context",
                                trustedContext: {
                                    source: context.source,
                                    purpose: context.purpose,
                                    scope: context.scope,
                                    authorizedPrincipal,
                                },
                            },
                        })),
                    ];
                    const modelSelection = this.options.resolveTurnModelSelection
                        ? await this.options.resolveTurnModelSelection(input)
                        : input.modelSelection?.mode === "auto"
                            ? { source: "router" }
                            : input.modelSelection?.mode === "model" || input.modelOverride
                                ? { selection: input.modelSelection?.mode === "model" ? input.modelSelection : input.modelOverride, source: "turn" }
                                : { source: "default" };
                    if (stopCancelledAdmission())
                        return;
                    markTiming("selectionMs");
                    let lastEmittedModel;
                    let actualRequestModel;
                    if (modelSelection.selection) {
                        const event = {
                            type: "model_selection_changed",
                            provider: modelSelection.selection.provider,
                            model: modelSelection.selection.model,
                            source: modelSelection.source,
                            reasoning: modelSelection.selection.reasoning,
                            temperature: modelSelection.selection.temperature,
                            speed: modelSelection.selection.speed,
                            runId,
                        };
                        this.turnEventCoordinator.record(input.sessionKey, event);
                        enqueueGatewayEvent(event);
                        lastEmittedModel = `${modelSelection.selection.provider}\0${modelSelection.selection.model}`;
                    }
                    // A wall-clock timeout can fire while the Gateway is still resolving
                    // attachments, config, or model selection. Do not admit a new
                    // AgentSession turn after that timeout: submit() creates a fresh
                    // abort controller and would otherwise revive a closed operation.
                    if (timedOut || stopCancelledAdmission())
                        return;
                    for await (const event of session.submit(agentInput, {
                        turnId: runId,
                        workspaceId,
                        storageConfigVersion: this.options.storageConfigVersion,
                        invocationLogSink: this.options.invocationLogSink,
                        observation,
                        modelSelection: input.modelSelection,
                        execution: {
                            runId,
                            operationId: runId,
                            ...(operationDeadline ? { operationDeadline } : {}),
                        },
                        maxTurns: capGatewayTurnLimit(input.maxTurns, this.options.turnLimits?.maxTurns),
                        runMode,
                        permissionMode,
                        basePermissionMode,
                        allowPlanModeTools,
                        canPrompt: input.canPrompt,
                        canElicit: input.canElicit,
                        allowedReadFiles,
                        permissionRules: {
                            ...persistedRules,
                            allow: [...sessionAllowRules, ...persistedRules.allow],
                        },
                        ...(syntheticMessages.length > 0 ? { syntheticMessages } : {}),
                        ...(modelSelection.selection ? {
                            modelOverride: {
                                provider: modelSelection.selection.provider,
                                model: modelSelection.selection.model,
                                temperature: modelSelection.selection.temperature,
                                speed: modelSelection.selection.speed,
                                ...(modelSelection.selection.reasoning !== undefined ? {
                                    thinking: {
                                        enabled: modelSelection.selection.reasoning > 0,
                                        mode: reasoningValueToMode(modelSelection.selection.reasoning),
                                    },
                                } : {}),
                            },
                        } : {}),
                    })) {
                        if (timedOut)
                            break;
                        if (!this.turnCompletionFence.isCurrent(input.sessionKey, activeTurnCompletion)) {
                            break;
                        }
                        this.agentEventTelemetryObserver.observe(event, {
                            sessionId: input.sessionKey,
                            runId,
                            channelKey: input.channelKey,
                            permissionMode: permissionMode ?? "default",
                            ownerModule: telemetryContext.ownerModule,
                            executionKind: telemetryContext.executionKind,
                            phase: telemetryContext.phase,
                        });
                        if (event.type === "mode_change_requested" && isPermissionMode(event.mode)) {
                            if (this.permissionModes.transition) {
                                this.permissionModes.transition(input.sessionKey, event.mode, basePermissionMode ?? permissionMode);
                            }
                            else {
                                this.permissionModes.set(input.sessionKey, event.mode);
                            }
                        }
                        if (event.type === "input_accepted") {
                            await this.turnReplacementCoordinator.commitAcceptedInput(input.sessionKey, runId);
                            if (this.options.snapshotRecorder && workspaceId && sessionWorkspaceDir) {
                                const result = await this.options.snapshotRecorder.capturePreUser({
                                    workspaceId,
                                    sessionId: input.sessionKey,
                                    turnId: runId,
                                    runId,
                                    workspaceDir: sessionWorkspaceDir,
                                });
                                if (result.state !== "committed") {
                                    session.abort("workspace_snapshot:pre_user_failed");
                                    throw new Error(`pre_user workspace snapshot failed: ${result.error ?? "unknown error"}`);
                                }
                                preSnapshotCommitted = true;
                            }
                            markTiming("acceptanceMs");
                            const totalMs = Math.round(performance.now() - timingStart);
                            if (totalMs >= 200)
                                console.info("[gateway:turn-timing]", JSON.stringify({
                                    sessionKey: input.sessionKey, runId, phase: "accepted", totalMs, ...timingStages,
                                }));
                        }
                        if (event.type === "turn_completed")
                            completedEventAt = performance.now();
                        if (event.type === "turn_completed") {
                            turnSucceeded = event.result.type === "success" && event.result.stopReason === "completed";
                            if (!turnSucceeded) {
                                postFailureKind ??= event.result.type === "aborted" ? "interrupted" : "agent_error";
                                postFailureReason ??= `turn_completed:${event.result.stopReason}`;
                            }
                        }
                        else if (event.type === "turn_failed") {
                            postFailureKind = "agent_error";
                            postFailureReason = `${event.error.code}: ${event.error.message}`;
                        }
                        else if (event.type === "session_aborted") {
                            postFailureKind = "interrupted";
                            postFailureReason = event.reason ?? "session_aborted";
                        }
                        if (event.type === "model_event" && event.event.type === "request_started") {
                            actualRequestModel = event.event.model;
                        }
                        if (event.type === "model_event" && event.event.type === "request_started"
                            && lastEmittedModel !== `${event.event.provider}\0${event.event.model}`) {
                            const selectionEvent = {
                                type: "model_selection_changed",
                                provider: event.event.provider,
                                model: event.event.model,
                                source: modelSelection.source,
                                runId,
                            };
                            this.turnEventCoordinator.record(input.sessionKey, selectionEvent);
                            enqueueGatewayEvent(selectionEvent);
                            lastEmittedModel = `${event.event.provider}\0${event.event.model}`;
                        }
                        for (const gatewayEvent of this.agentEventProjector.project({
                            event,
                            runId,
                            forwardSubagentText: input.sdkSessionConfig?.forwardSubagentText === true,
                        })) {
                            if (gatewayEvent.type === "assistant_text_delta" && actualRequestModel) {
                                gatewayEvent.model = actualRequestModel;
                            }
                            if (gatewayEvent.type === "input_accepted" && input.modelSelection) {
                                gatewayEvent.modelSelection = { ...input.modelSelection };
                            }
                            if (gatewayEvent.type === "context_budget") {
                                this.recordGatewayStatusMessage({
                                    sessionKey: input.sessionKey,
                                    turnId: runId,
                                    projectKey: input.projectKey,
                                    status: {
                                        event: "context_budget",
                                        kind: "status",
                                        text: "context_budget",
                                        detail: { ...gatewayEvent },
                                    },
                                }).catch((caughtError) => { logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1615", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey })); });
                            }
                            if (gatewayEvent.type === "turn_completed") {
                                deferredTerminalEvents.push(gatewayEvent);
                            }
                            else {
                                this.turnEventCoordinator.record(input.sessionKey, gatewayEvent);
                                enqueueGatewayEvent(gatewayEvent);
                            }
                        }
                        const active = failureGuard ? this.activeFailureGuards.get(input.sessionKey) : undefined;
                        if (active?.runId === runId && !active.guard.isTripped) {
                            const trip = active.guard.observe(event);
                            if (trip)
                                await active.trip(trip, parseEmittedModel(lastEmittedModel));
                        }
                    }
                }
                catch (error) {
                    confirmationFailed = true;
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1640", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                    const hostConfirmed = deferredTerminalEvents.length > 0;
                    if (!hostConfirmed)
                        turnSucceeded = false;
                    if (!timedOut) {
                        postFailureKind ??= "gateway_error";
                        postFailureReason ??= error instanceof Error ? error.message : String(error);
                    }
                    this.options.telemetry?.trackError(error, {
                        module: "session",
                        ownerModule: telemetryContext.ownerModule,
                        executionKind: telemetryContext.executionKind,
                        phase: telemetryContext.phase,
                        loopStage: "loop_end",
                        errorCategory: "loop_error",
                        sessionId: input.sessionKey,
                        metadata: {
                            runId,
                            channelKey: input.channelKey,
                        },
                    });
                    if (this.turnCompletionFence.isCurrent(input.sessionKey, activeTurnCompletion)) {
                        const message = error instanceof Error ? error.message : String(error);
                        const managedModelDenied = (error instanceof DialogGatewayError || error instanceof RouterRuntimeError)
                            && error.code === "SDK_MANAGED_MODEL_DENIED";
                        // Gateway embedding hosts may reject a model/provider before an
                        // AgentLoop or provider request exists. Keep the host policy code
                        // intact instead of flattening it into an operational failure so a
                        // remote SDK can distinguish a denied configuration from a retry.
                        const organizationPolicyDenied = (error instanceof DialogGatewayError || error instanceof RouterRuntimeError)
                            && error.code.startsWith("GATEWAY_ORGANIZATION_");
                        const code = hostConfirmed ? "gateway_delivery_failed" : isAgentLoopResultUnknownError(error) ? "result_unknown" : managedModelDenied || organizationPolicyDenied
                            ? error.code
                            : "gateway_submit_failed";
                        const userHint = hostConfirmed
                            ? "The host turn result was committed, but delivery failed. Inspect the run state before retrying."
                            : code === "result_unknown"
                                ? "The execution result is uncertain. Inspect the run state before retrying."
                                : managedModelDenied
                                    ? "Adjust the SDK session configuration or model selection, then retry."
                                    : organizationPolicyDenied
                                        ? "The Gateway host policy denied this configuration. Select an allowed model or contact the Gateway administrator."
                                        : "PilotDeck failed before the agent turn could finish. Retry this message; if it repeats, check the gateway logs.";
                        try {
                            await emitGatewayFailureStatus(createGatewayFailureStatus({
                                event: code,
                                code,
                                message,
                                userHint,
                            }));
                        }
                        catch (statusError) {
                            logCaughtError("gateway/client/InProcessGateway.failureStatus", statusError, "warn", { sessionId: input.sessionKey, runId });
                            statusPersistenceFailure = new AggregateError([error, statusError], "Gateway failed and could not persist its failure status.", { cause: error });
                        }
                        // A delivery diagnostic must not terminalize RunRegistry before the
                        // buffered, already committed host result reaches it.
                        if (!hostConfirmed) {
                            const gatewayEvent = {
                                type: "error",
                                runId,
                                code,
                                message,
                                recoverable: false,
                                userHint,
                            };
                            this.turnEventCoordinator.record(input.sessionKey, gatewayEvent);
                            enqueueGatewayEvent(gatewayEvent);
                        }
                    }
                }
                finally {
                    if (timeoutHandle) {
                        clearTimeout(timeoutHandle);
                        timeoutHandle = undefined;
                    }
                    if (uploadedAttachmentLease) {
                        try {
                            await uploadedAttachmentLease.release();
                        }
                        catch (error) {
                            confirmationFailed = true;
                            logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1711", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                        }
                    }
                    if (timedOut && timeoutSettlement)
                        await timeoutSettlement;
                    if (guardTripSettlement)
                        await guardTripSettlement.catch((caughtError) => { confirmationFailed = true; logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn.pump:1716", caughtError, "warn", () => ({ runId: runId, sessionId: input?.sessionKey })); return undefined; });
                    if (this.activeFailureGuards.get(input.sessionKey)?.runId === runId) {
                        this.activeFailureGuards.delete(input.sessionKey);
                    }
                    // Drain compatible trailing events before publishing the final durable
                    // delivery frame. Business finalization belongs to the host runner.
                    if (!timedOut && this.turnCompletionFence.isCurrent(input.sessionKey, activeTurnCompletion)) {
                        for (const event of deferredTerminalEvents) {
                            this.turnEventCoordinator.record(input.sessionKey, event);
                            enqueueGatewayEvent(event);
                        }
                    }
                    // Do not close the live queue until every durable append has either
                    // published its event or surfaced result_unknown to the observer.
                    await Promise.all(pendingRunRegistryWrites);
                    pumpFinished = true;
                    queue.close();
                }
            })();
            // A rejecting pump must still release the consumer into the existing cleanup path.
            void pump.catch(error => {
                confirmationFailed = true;
                logCaughtError("gateway.confirmation.pump", error, "warn", { sessionId: input.sessionKey, runId });
                queue.close();
            });
            try {
                for await (const event of queue) {
                    yield event;
                }
                // The queue closes after the pump has emitted all events. Await the
                // registry writes too, so callers can safely reattach immediately
                // after submitTurn returns without racing terminal persistence.
                await Promise.all(pendingRunRegistryWrites);
                if (statusPersistenceFailure)
                    throw statusPersistenceFailure;
                if (registryPersistenceFailure && !registryFailurePublished) {
                    yield {
                        type: "error",
                        runId,
                        code: "result_unknown",
                        message: "Gateway could not durably persist the run result.",
                        recoverable: false,
                    };
                }
                consumedNaturally = true;
            }
            finally {
                // Clean up the emit-sink and any orphaned elicitation / permission
                // entries before returning so a subsequent turn doesn't see stale
                // state.
                this.turnEventCoordinator.retainTerminal(input.sessionKey, runId);
                this.interactionCoordinator.rejectPendingTurn(input.sessionKey, "turn_ended");
                this.router.endTurn(input.sessionKey, runId);
                if (completedEventAt !== undefined) {
                    const releaseMs = Math.round(performance.now() - completedEventAt);
                    if (releaseMs >= 200)
                        console.info("[gateway:turn-timing]", JSON.stringify({
                            sessionKey: input.sessionKey, runId, phase: "released", releaseMs,
                        }));
                }
                if (timedOut) {
                    // The timed-out AgentSession is never safe to reuse. Do not await a
                    // misbehaving tool here: the hard timeout must release the Cron run.
                    if (this.options.snapshotRecorder && preSnapshotCommitted) {
                        workspaceStable = await settlesWithin(pump, this.abortTurnTimeoutMs);
                        if (!workspaceStable) {
                            postFailureReason = `timeout; workspace_not_quiescent_after_${this.abortTurnTimeoutMs}ms`;
                        }
                        await capturePostAgentSnapshot();
                    }
                    const closingSession = this.router.close(input.sessionKey);
                    void Promise.all([closingSession, pump]).then(() => this.turnReplacementCoordinator.completeSubmit?.(input.sessionKey, runId)).catch((error) => { logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1777", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey })); return undefined; });
                }
                else {
                    // Defensive — make sure the pump promise is settled before we resolve.
                    await pump.catch((caughtError) => { confirmationFailed = true; logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1782", caughtError, "warn", () => ({ runId: runId, sessionId: input?.sessionKey })); return undefined; });
                    await capturePostAgentSnapshot();
                    await this.turnReplacementCoordinator.completeSubmit?.(input.sessionKey, runId);
                }
                if (this.activeFailureGuards.get(input.sessionKey)?.runId === runId) {
                    this.activeFailureGuards.delete(input.sessionKey);
                }
                this.abortedTurnReasons.delete(turnKey(input.sessionKey, runId));
                // Signal any in-flight `abortTurn` awaiters after Router cleanup.
                // The fence only owns this short-lived drain promise; it does not
                // decide whether another turn may be admitted.
                this.turnCompletionFence.complete(input.sessionKey, activeTurnCompletion);
                this.turnReplacementCoordinator.releaseSubmitClaim(input.sessionKey, runId);
                releaseWorkspace();
                observation.record("lifecycle", pumpFinished ? "delivery.drained" : "delivery.detached", {
                    timedOut, registryPersistenceFailed: !!registryPersistenceFailure, entityChange: {
                        entity: { type: "gateway.delivery", id: runId, owner: "InProcessGateway", scope: "session" }, action: "drain",
                        phase: pumpFinished && !registryPersistenceFailure ? "confirmed" : "result_unknown",
                    }
                });
                observation.record("lifecycle", "gateway.run.finished", { entityChange: {
                        entity: { type: "gateway.run", id: runId, owner: "InProcessGateway", scope: "session" }, action: "execute",
                        phase: consumedNaturally && pumpFinished && !timedOut && !confirmationFailed && !registryPersistenceFailure
                            && !statusPersistenceFailure && replacementClaim === "none" ? "confirmed" : "result_unknown",
                    } });
                releaseObservation();
                if (consumedNaturally && pumpFinished && !timedOut && !confirmationFailed
                    && !registryPersistenceFailure && !statusPersistenceFailure && replacementClaim === "none") {
                    confirmation = "normal_path_completed";
                }
                try {
                    const maintenance = this.options.afterTurnCompleted?.({
                        sessionKey: input.sessionKey,
                        projectKey: input.projectKey,
                        runId,
                    });
                    void Promise.resolve(maintenance).catch((error) => {
                        logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1805", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                    });
                }
                catch (error) {
                    logCaughtError("gateway/client/InProcessGateway.InProcessGateway.submitTurn:1808", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: runId, sessionId: input?.sessionKey }));
                }
            }
        }
        finally {
            if (confirmationHandle)
                this.turnCompletionFence.settleConfirmation?.(confirmationHandle, confirmation);
        }
    }
    async steerTurn(input) {
        return this.steerTurnWithAdmission(input, () => true);
    }
    async steerTurnWithAdmission(input, isCurrent) {
        if (this.disposed || !isCurrent())
            return { accepted: false, reason: "no_active_turn" };
        const activeRunId = this.router.activeTurnRunId(input.sessionKey);
        if (!activeRunId)
            return { accepted: false, reason: "no_active_turn" };
        if (activeRunId !== input.runId)
            return { accepted: false, reason: "turn_mismatch" };
        const attachments = input.attachments ?? [];
        const { agentInput, allowedReadFiles } = await this.prepareAttachmentTurn(input.message, attachments, input.projectKey, input.sessionKey);
        const message = {
            role: "user",
            content: agentInput.type === "text"
                ? [{ type: "text", text: agentInput.text }]
                : agentInput.content,
            metadata: { purpose: "mid_turn_steer", queueItemId: input.itemId },
        };
        if (this.disposed || !isCurrent())
            return { accepted: false, reason: "no_active_turn" };
        return this.router.steer(input.sessionKey, {
            turnId: input.runId,
            itemId: input.itemId,
            message,
            allowedReadFiles,
        });
    }
    async cancelSteer(input) {
        const activeRunId = this.router.activeTurnRunId(input.sessionKey);
        if (!activeRunId)
            return { cancelled: false, reason: "no_active_turn" };
        if (activeRunId !== input.runId)
            return { cancelled: false, reason: "turn_mismatch" };
        return this.router.cancelSteer(input.sessionKey, {
            turnId: input.runId,
            itemId: input.itemId,
        });
    }
    async submitAsyncHookResult(input) {
        if (this.disposed)
            return { invocationId: input.invocationId, status: "unknown" };
        if (!input.sessionKey?.trim() || !input.invocationId?.trim()) {
            throw new DialogGatewayError("INVALID_ASYNC_HOOK_RESULT", "sessionKey and invocationId are required.");
        }
        const prior = this.asyncHookOutcomes.get(input.invocationId);
        if (prior) {
            if (prior.sessionKey !== input.sessionKey)
                return { invocationId: input.invocationId, status: "unknown" };
            return {
                invocationId: input.invocationId,
                status: prior.status === "delivered" ? "duplicate" : "expired",
            };
        }
        const pending = this.pendingAsyncHooks.get(input.invocationId);
        if (!pending || pending.sessionKey !== input.sessionKey) {
            return { invocationId: input.invocationId, status: "unknown" };
        }
        if (Date.now() >= pending.expiresAt) {
            this.expireAsyncHook(pending);
            return { invocationId: input.invocationId, status: "expired" };
        }
        if (pending.delivery) {
            const settled = await pending.delivery;
            return {
                invocationId: input.invocationId,
                status: settled.status === "delivered" ? "duplicate" : settled.status,
            };
        }
        const context = deferredHookContext(input.output, pending.hookEvent);
        const delivery = pending.delivery = Promise.resolve().then(() => this.deliverAsyncHookContext(pending, context));
        this.asyncHookDeliveries.add(delivery);
        try {
            return await delivery;
        }
        finally {
            pending.delivery = undefined;
            this.asyncHookDeliveries.delete(delivery);
        }
    }
    async deliverAsyncHookContext(pending, context) {
        const isCurrent = () => this.pendingAsyncHooks.get(pending.invocationId) === pending && Date.now() < pending.expiresAt;
        if (this.disposed || !isCurrent()) {
            this.expireAsyncHook(pending);
            return { invocationId: pending.invocationId, status: "expired" };
        }
        const result = context
            ? await this.steerTurnWithAdmission({
                sessionKey: pending.sessionKey,
                runId: pending.runId,
                itemId: `async-hook:${pending.invocationId}`,
                message: context,
            }, isCurrent)
            : { accepted: this.router.activeTurnRunId(pending.sessionKey) === pending.runId };
        if (this.disposed)
            return { invocationId: pending.invocationId, status: result.accepted ? "delivered" : "expired" };
        if (!result.accepted) {
            this.expireAsyncHook(pending);
            return { invocationId: pending.invocationId, status: "expired" };
        }
        this.settleAsyncHook(pending, "delivered");
        if (pending.includeHookEvents) {
            this.emitForSession(pending.sessionKey, {
                type: "hook_async_result",
                invocationId: pending.invocationId,
                hookName: pending.hookName,
                hookEvent: pending.hookEvent,
                status: "delivered",
            });
        }
        return { invocationId: pending.invocationId, status: "delivered" };
    }
    expireAsyncHook(pending) {
        if (this.disposed)
            return;
        if (this.pendingAsyncHooks.get(pending.invocationId) !== pending)
            return;
        this.settleAsyncHook(pending, "expired");
        if (pending.includeHookEvents) {
            this.emitForSession(pending.sessionKey, {
                type: "hook_async_result",
                invocationId: pending.invocationId,
                hookName: pending.hookName,
                hookEvent: pending.hookEvent,
                status: "expired",
            });
        }
    }
    settleAsyncHook(pending, status) {
        if (this.disposed)
            return;
        if (this.pendingAsyncHooks.get(pending.invocationId) === pending) {
            this.pendingAsyncHooks.delete(pending.invocationId);
        }
        if (pending.timeout)
            clearTimeout(pending.timeout);
        const previous = this.asyncHookOutcomes.get(pending.invocationId);
        if (previous?.timeout)
            clearTimeout(previous.timeout);
        const outcome = { sessionKey: pending.sessionKey, status };
        outcome.timeout = setTimeout(() => {
            if (this.asyncHookOutcomes.get(pending.invocationId) === outcome) {
                this.asyncHookOutcomes.delete(pending.invocationId);
            }
        }, ASYNC_HOOK_OUTCOME_RETENTION_MS);
        outcome.timeout.unref?.();
        this.asyncHookOutcomes.set(pending.invocationId, outcome);
    }
    expireAsyncHooksForTurn(sessionKey, runId) {
        for (const pending of this.pendingAsyncHooks.values()) {
            if (pending.sessionKey === sessionKey && pending.runId === runId) {
                this.expireAsyncHook(pending);
            }
        }
    }
    async abortTurnWithConfirmation(input) {
        const { sessionKey, runId } = input;
        const identity = { sessionKey, runId };
        const current = this.router.activeTurnRunId(sessionKey);
        if (!current)
            return { ...identity, request: "no_active_turn", cleanup: "unknown" };
        if (current !== runId)
            return { ...identity, request: "turn_mismatch", cleanup: "unknown" };
        const handle = this.turnCompletionFence.capture?.(sessionKey, runId);
        if (!handle?.confirmation || !this.turnCompletionFence.settleConfirmation) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Exact run cancellation confirmation is unavailable.");
        }
        const reason = input.reason ?? `aborted:${runId}`;
        this.abortedTurnReasons.set(turnKey(sessionKey, runId), reason);
        if (!this.turnCompletionFence.cancel(sessionKey, reason, runId)) {
            return { ...identity, request: "turn_mismatch", cleanup: "unknown" };
        }
        // Abort listeners can synchronously replace the run before Router.abort executes.
        if (this.router.activeTurnRunId(sessionKey) !== runId) {
            return { ...identity, request: "turn_mismatch", cleanup: "unknown" };
        }
        await this.router.abort(sessionKey, reason);
        return { ...identity, request: "requested", cleanup: await handle.confirmation };
    }
    async abortTurn(input) {
        const reason = input.reason ?? (input.runId ? `aborted:${input.runId}` : "aborted");
        const activeRunId = this.router.activeTurnRunId(input.sessionKey);
        if (activeRunId && (!input.runId || activeRunId === input.runId)) {
            this.abortedTurnReasons.set(turnKey(input.sessionKey, activeRunId), reason);
        }
        const cancelled = this.turnCompletionFence.cancel(input.sessionKey, reason, input.runId);
        if (input.runId !== undefined && !cancelled) {
            // Replacement can observe a Router-admitted turn before submitTurn has
            // installed its local completion fence. Abort that exact Router turn,
            // but never let an old replacement abort a newer run.
            if (this.router.activeTurnRunId(input.sessionKey) !== input.runId)
                return;
        }
        await this.router.abort(input.sessionKey, reason);
        // Wait for the in-flight `submitTurn` (if any) to fully unwind so
        // `inFlightTurns` has been cleared by the time the RPC response is
        // sent. Otherwise a fast "stop → re-send" from a client races the
        // gateway's own cleanup and the next submit is rejected with
        // `session_busy`.
        await this.turnCompletionFence.waitForCompletion(input.sessionKey);
    }
    async listSessions(input) {
        return this.router.list(input);
    }
    async resumeSession(input) {
        return input;
    }
    async newSession(input) {
        const suffix = this.uuid();
        const projectKey = input.projectKey ? `project=${input.projectKey}:` : "";
        return { sessionKey: `${input.channelKey}:${projectKey}s_${suffix}` };
    }
    preparingSessions = new Set();
    preparationDrains = new Map();
    assertSessionCanPrepare(sessionKey) {
        if (!sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (this.preparingSessions.has(sessionKey) || this.router.hasActiveTurn(sessionKey)
            || this.router.hasSession(sessionKey) || this.router.agents.get(sessionKey)) {
            throw new DialogGatewayError("SESSION_BUSY", "Preparation requires a new, unmaterialized session.");
        }
    }
    async prepareSession(input) {
        const permissionProjectKey = input.projectKey ? resolve(input.projectKey) : this.permissionProjectKeys.get(input.sessionKey);
        if (permissionProjectKey && this.pausedPermissionProjects.has(permissionProjectKey))
            throw new DialogGatewayError("SESSION_BUSY", "Project is closed.");
        this.assertSessionCanPrepare(input.sessionKey);
        if (!input.channelKey?.trim())
            throw new DialogGatewayError("INVALID_CHANNEL_KEY", "channelKey is required.");
        if (input.workspaceCwd !== undefined && !isAbsolute(input.workspaceCwd)) {
            throw new DialogGatewayError("INVALID_CWD", "workspaceCwd must be absolute.");
        }
        if (input.workspaceCwd !== undefined && !this.options.setSessionCwd) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Session cwd binding is unavailable.");
        }
        this.preparingSessions.add(input.sessionKey);
        let release;
        this.preparationDrains.set(input.sessionKey, new Promise(resolve => { release = resolve; }));
        try {
            if (this.options.validateSessionPreparation)
                input = await this.options.validateSessionPreparation(input);
            if (input.workspaceCwd !== undefined)
                this.options.setSessionCwd(input.sessionKey, input.workspaceCwd);
            await this.router.getOrCreate({
                sessionKey: input.sessionKey, projectKey: input.projectKey, channelKey: input.channelKey,
                allowedTools: input.allowedTools, disallowedTools: input.disallowedTools,
            });
            return { sessionKey: input.sessionKey };
        }
        catch (error) {
            logCaughtError("gateway.prepareSession", error, "warn", { sessionId: input.sessionKey });
            throw error;
        }
        finally {
            this.preparingSessions.delete(input.sessionKey);
            this.preparationDrains.delete(input.sessionKey);
            release();
        }
    }
    async closeProjectSessions(input) {
        if (!input.projectKey?.trim())
            throw new Error("projectKey is required.");
        const projectKey = resolve(input.projectKey);
        const existing = this.projectCloseDrains.get(projectKey);
        if (input.resume && existing)
            throw new DialogGatewayError("SESSION_BUSY", "Project is closing.");
        if (!input.resume && existing)
            return existing;
        if (this.disposed)
            throw new DialogGatewayError("GATEWAY_DISPOSED", "Gateway is disposed.");
        if (input.resume) {
            this.router.resumeProject(projectKey);
            this.pausedPermissionProjects.delete(projectKey);
            return { sessionKeys: [] };
        }
        this.pausedPermissionProjects.add(projectKey);
        const permissionKeys = [...this.permissionProjectKeys].filter(([, key]) => key === projectKey).map(([key]) => key);
        const closing = Promise.resolve().then(async () => {
            await Promise.allSettled(permissionKeys.flatMap(key => [this.permissionMutations.get(key), this.sessionCloseDrains.get(key)]));
            const sessionKeys = [...new Set([...await this.router.closeProject(projectKey), ...permissionKeys])];
            for (const key of sessionKeys) {
                this.interactionCoordinator.closeSession(key, "project_closed");
                this.permissionModes.clear(key);
                this.dialogProjectKeys.delete(key);
            }
            return { sessionKeys };
        }).finally(() => { this.projectCloseDrains.delete(projectKey); });
        this.projectCloseDrains.set(projectKey, closing);
        return closing;
    }
    closeSession(input) {
        const { sessionKey, reason } = input;
        const existing = this.sessionCloseDrains.get(sessionKey);
        if (existing)
            return existing;
        if (this.disposed)
            return Promise.reject(new DialogGatewayError("GATEWAY_DISPOSED", "Gateway is disposed."));
        const closing = Promise.resolve().then(async () => {
            await Promise.allSettled([this.permissionMutations.get(sessionKey)]);
            await this.preparationDrains.get(sessionKey);
            await this.router.close(sessionKey);
            this.interactionCoordinator.closeSession(sessionKey, reason ?? "session_closed");
            this.permissionModes.clear(sessionKey);
            const projectKey = this.permissionProjectKeys.get(sessionKey);
            if (!projectKey || !this.pausedPermissionProjects.has(projectKey))
                this.permissionProjectKeys.delete(sessionKey);
            this.dialogProjectKeys.delete(sessionKey);
        }).finally(() => { this.sessionCloseDrains.delete(sessionKey); });
        this.sessionCloseDrains.set(sessionKey, closing);
        return closing;
    }
    /**
     * Gateway ownership boundary. Session scopes own their individual channels;
     * Synchronously releases host interaction state and initiates advisory
     * projection cleanup. Async owners must await disposeAsync for completion.
     */
    dispose(reason = "gateway_disposed") {
        if (this.disposed)
            return;
        this.disposed = true;
        this.permissionLifecycleDrain = Promise.allSettled([...this.permissionMutations.values(), ...this.sessionCloseDrains.values(), ...this.projectCloseDrains.values()]).then(() => undefined);
        this.asyncHookDrain = Promise.allSettled([...this.asyncHookDeliveries]).then(() => undefined);
        for (const pending of this.pendingAsyncHooks.values())
            if (pending.timeout)
                clearTimeout(pending.timeout);
        for (const outcome of this.asyncHookOutcomes.values())
            if (outcome.timeout)
                clearTimeout(outcome.timeout);
        this.pendingAsyncHooks.clear();
        this.asyncHookOutcomes.clear();
        try {
            this.turnReplacementCoordinator.dispose();
            this.turnEventCoordinator.dispose();
            this.interactionCoordinator.dispose(reason);
            this.userDialogBus.dispose(reason);
            this.permissionModes.dispose();
            this.permissionProjectKeys.clear();
            this.pausedPermissionProjects.clear();
        }
        catch (error) {
            this.disposalFailed = true;
            this.disposalFailure = error;
            throw error;
        }
        finally {
            try {
                this.projectionClosePromise = this.ownsAgentEventProjector
                    ? this.agentEventProjector.close?.() : this.agentEventProjector.drain?.();
            }
            catch (error) {
                this.projectionClosePromise = Promise.reject(error);
            }
            void this.projectionClosePromise?.catch(error => {
                logCaughtError("gateway/client/InProcessGateway.dispose.projection", error, "warn", {});
            });
        }
    }
    /** Await admitted hook/permission work, session close and projection cleanup. */
    disposeAsync(reason = "gateway_disposed") {
        if (this.disposeAsyncPromise)
            return this.disposeAsyncPromise;
        this.disposeAsyncPromise = Promise.resolve().then(async () => {
            await this.asyncHookDrain;
            await this.permissionLifecycleDrain;
            try {
                await this.projectionClosePromise;
            }
            catch (error) {
                if (this.disposalFailed)
                    throw new AggregateError([this.disposalFailure, error], "Gateway disposal failed.", { cause: this.disposalFailure });
                throw error;
            }
            if (this.disposalFailed)
                throw this.disposalFailure;
        });
        try {
            this.dispose(reason);
        }
        catch { /* The original failure is retained for async owners. */ }
        return this.disposeAsyncPromise;
    }
    async recordAgentStatusMessage(input) {
        const recordLive = this.router.recordAgentStatusMessage;
        if (typeof recordLive === "function") {
            const live = await recordLive.call(this.router, input.sessionKey, input.turnId, input.status);
            if (live.owner === "live") {
                return { recorded: live.recorded };
            }
        }
        if (!this.options.recordAgentStatusMessage)
            return { recorded: false };
        return this.options.recordAgentStatusMessage(input);
    }
    async recordGatewayStatusMessage(input) {
        try {
            await this.recordAgentStatusMessage(input);
        }
        catch (error) {
            logCaughtError("gateway/client/InProcessGateway.InProcessGateway.recordGatewayStatusMessage:2038", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, turnId: input?.turnId }));
            throw error;
        }
    }
    async describeServer() {
        const capabilities = [
            ...(this.options.queryForkOperation ? ["query_fork_operation"] : []),
            ...(this.options.uploadLifecycle
                ? ["upload_create", "upload_get", "upload_part", "upload_complete", "upload_cancel"]
                : []),
            ...(this.options.runRegistry
                ? ["run_get", "run_events", "run_reattach"]
                : []),
            ...(this.options.listProjects ? ["project_files_list"] : []),
            ...(this.options.commandsList ? ["commands_list"] : []),
            ...(this.options.modelCatalogList ? ["model_catalog_list"] : []),
            ...(this.options.sessionModelGet ? ["session_model_get"] : []),
            ...(this.options.sessionModelSet ? ["session_model_set"] : []),
            ...(this.options.sessionModelClear ? ["session_model_clear"] : []),
            ...(this.options.deleteSession || this.options.deleteEphemeralSession ? ["delete_session"] : []),
            ...(this.options.exportSessionTranscript && this.options.restoreSessionTranscript
                ? ["session_transcript_archive"]
                : []),
            ...(this.options.nativeArchiveManifest && this.options.nativeArchiveEntries ? ["native_transcript_archive"] : []),
            ...(this.options.nativeArchiveArtifact ? ["native_transcript_archive_artifact"] : []),
            ...(this.options.memoryList && this.options.memoryWipe ? ["memory_list", "memory_wipe"] : []),
            ...(this.options.managerSessions ? ["manager_sessions"] : []),
            ...(this.options.managerBrowsers ? ["manager_browsers"] : []),
            ...(this.options.entitiesQuery ? ["entities_query"] : []),
            ...(this.options.entitiesQuery && this.options.entityQueryContractVersion === 2 ? ["entities_query_v2"] : []),
            ...(this.options.executionEntitiesQuery ? ["execution_entities_query"] : []),
            ...(this.options.snapshotList && this.options.snapshotGet && this.options.snapshotRestore
                ? ["snapshot_list", "snapshot_get", "snapshot_restore"]
                : []),
            ...(this.options.cron
                ? [
                    "cron_create",
                    "cron_list",
                    "cron_update",
                    "cron_delete",
                    "cron_stop",
                    "cron_run_now",
                ]
                : []),
            ...(this.options.alwaysOnControl
                ? ["always_on_apply", "always_on_abort", "always_on_rerun_plan"]
                : []),
            ...(this.options.mcpServerStatus ? ["mcp_server_status"] : []),
            ...(this.options.setMcpServers ? ["set_mcp_servers"] : []),
            ...(this.options.reconnectMcpServer ? ["mcp_server_reconnect"] : []),
            ...(this.options.toggleMcpServer ? ["mcp_server_toggle"] : []),
            ...(this.options.setMcpPermissionModeOverride ? ["set_mcp_permission_mode_override"] : []),
            ...(this.options.projectFileRead || this.options.listProjects ? ["project_file_read"] : []),
            "set_permission_mode",
            ...(this.options.applyFlagSettings ? ["apply_flag_settings"] : []),
            ...(this.options.updateSettings ? ["update_settings"] : []),
            ...(this.options.resolveSettings ? ["resolve_settings"] : []),
            ...(this.options.setSessionThinking ? ["set_session_thinking"] : []),
            ...(this.options.outputStylesList ? ["output_styles_list"] : []),
            ...(this.options.setOutputStyle ? ["set_output_style"] : []),
            ...(this.options.reloadOutputStyles ? ["reload_output_styles"] : []),
            ...(this.options.usageSnapshot ? ["usage_snapshot"] : []),
            ...(this.options.modelUsageSnapshot ? ["model_usage_snapshot"] : []),
            "async_hook_result",
            "user_dialog_list",
            "permission_list",
            "permission_decide",
            ...(this.options.rewindFiles ? ["rewind_files"] : []),
            ...(this.options.stopBackgroundTask ? ["background_task_stop"] : []),
            ...(this.options.backgroundTasks ? ["background_tasks"] : []),
            "seed_read_state",
            ...(this.options.setSdkSessionConfig ? ["sdk_session_config"] : []),
            ...(this.options.setSdkSessionConfig && this.options.sdkSessionDefaults
                ? ["sdk_session_defaults"]
                : []),
            "supported_agents",
            ...(this.options.sopExecution ? ["sop_execution"] : []),
        ];
        return {
            mode: "in_process",
            sessionCount: this.router.sessionCount(),
            ...this.options.serverInfo,
            capabilities,
        };
    }
    async projectFilesList(input) {
        if (!this.options.listProjects)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "project_files_list is unavailable.");
        const projects = await this.listProjects();
        const requested = resolve(input.projectKey);
        const registered = projects.projects.find((project) => resolve(project.projectKey) === requested);
        if (!registered) {
            throw new DialogGatewayError("PROJECT_NOT_FOUND", `Unknown projectKey: ${input.projectKey}`);
        }
        return listProjectFiles({ ...input, projectKey: registered.projectKey });
    }
    async commandsList(input) {
        if (!this.options.commandsList)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "commands_list is unavailable.");
        return this.options.commandsList(input);
    }
    async modelCatalogList(input) {
        if (!this.options.modelCatalogList)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "model_catalog_list is unavailable.");
        return this.options.modelCatalogList(input);
    }
    async sessionModelGet(input) {
        if (!this.options.sessionModelGet)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_get is unavailable.");
        return this.options.sessionModelGet(input);
    }
    async sessionModelSet(input) {
        if (!this.options.sessionModelSet)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_set is unavailable.");
        this.turnReplacementCoordinator.reserveTranscriptWrite(input.sessionKey, "change the session model");
        try {
            return await this.options.sessionModelSet(input);
        }
        finally {
            this.turnReplacementCoordinator.releaseTranscriptWrite(input.sessionKey);
        }
    }
    async sessionModelClear(input) {
        if (!this.options.sessionModelClear)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_clear is unavailable.");
        this.turnReplacementCoordinator.reserveTranscriptWrite(input.sessionKey, "clear the session model");
        try {
            await this.options.sessionModelClear(input);
        }
        finally {
            this.turnReplacementCoordinator.releaseTranscriptWrite(input.sessionKey);
        }
    }
    async renameSession(input) {
        if (!this.options.renameSession) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "rename_session is unavailable.");
        }
        this.turnReplacementCoordinator.reserveTranscriptWrite(input.sessionKey, "rename the session");
        try {
            return await this.options.renameSession(input);
        }
        finally {
            this.turnReplacementCoordinator.releaseTranscriptWrite(input.sessionKey);
        }
    }
    async tagSession(input) {
        if (!this.options.tagSession) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "tag_session is unavailable.");
        }
        this.turnReplacementCoordinator.reserveTranscriptWrite(input.sessionKey, "tag the session");
        try {
            return await this.options.tagSession(input);
        }
        finally {
            this.turnReplacementCoordinator.releaseTranscriptWrite(input.sessionKey);
        }
    }
    async deleteSession(input) {
        if (this.options.deleteEphemeralSession && await this.options.deleteEphemeralSession(input)) {
            this.dialogProjectKeys.delete(input.sessionKey);
            return;
        }
        if (!this.options.deleteSession) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "delete_session is unavailable.");
        }
        await this.options.deleteSession(input);
        this.dialogProjectKeys.delete(input.sessionKey);
    }
    async exportSessionTranscript(input) {
        if (!this.options.exportSessionTranscript) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "export_session_transcript is unavailable.");
        }
        return this.options.exportSessionTranscript(input);
    }
    async restoreSessionTranscript(input) {
        if (!this.options.restoreSessionTranscript) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "restore_session_transcript is unavailable.");
        }
        return this.options.restoreSessionTranscript(input);
    }
    async projectFileRead(input) {
        if (this.options.projectFileRead)
            return this.options.projectFileRead(input);
        if (!this.options.listProjects)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "project_file_read is unavailable.");
        const projects = await this.listProjects();
        const projectRoot = projects.projects.find((project) => resolve(project.projectKey) === resolve(input.projectKey))?.projectKey;
        if (!projectRoot)
            throw new DialogGatewayError("PROJECT_NOT_FOUND", `Unknown projectKey: ${input.projectKey}`);
        const root = await realpath(projectRoot).catch((caughtError) => { logCaughtError("gateway/client/InProcessGateway.InProcessGateway.projectFileRead.root:2232", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {}); throw new DialogGatewayError("PROJECT_NOT_FOUND", `Project does not exist: ${input.projectKey}`); });
        const absolute = resolve(root, input.path);
        if (!isPathWithinRoot(absolute, root))
            throw new DialogGatewayError("PATH_NOT_ALLOWED", "File path is outside the project workspace.");
        const canonical = await realpath(absolute).catch((caughtError) => { logCaughtError("gateway/client/InProcessGateway.InProcessGateway.projectFileRead.canonical:2235", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {}); return undefined; });
        if (!canonical || !isPathWithinRoot(canonical, root))
            throw new DialogGatewayError("PATH_NOT_ALLOWED", "File path resolves outside the project workspace.");
        const info = await stat(canonical).catch((caughtError) => { logCaughtError("gateway/client/InProcessGateway.InProcessGateway.projectFileRead.info:2237", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {}); return undefined; });
        if (!info?.isFile())
            return null;
        const maxBytes = Math.max(1, Math.min(input.maxBytes ?? 1_000_000, 10_000_000));
        const buffer = await readFile(canonical);
        return input.encoding === "base64"
            ? { path: input.path, content: buffer.subarray(0, maxBytes).toString("base64"), encoding: "base64" }
            : { path: input.path, content: buffer.subarray(0, maxBytes).toString("utf8"), encoding: "utf-8" };
    }
    async mcpServerStatus(input) {
        if (!this.options.mcpServerStatus)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "mcp_server_status is unavailable.");
        return this.options.mcpServerStatus(input);
    }
    async setMcpServers(input) {
        if (!this.options.setMcpServers)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "set_mcp_servers is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot change MCP servers while a turn is active.");
        const result = await this.options.setMcpServers(input);
        await this.router.close(input.sessionKey);
        return result;
    }
    async reconnectMcpServer(input) {
        if (!this.options.reconnectMcpServer)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "mcp_server_reconnect is unavailable.");
        if (!input.sessionKey?.trim() || !input.serverName?.trim())
            throw new DialogGatewayError("INVALID_MCP_SERVER", "sessionKey and serverName are required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot reconnect MCP while a turn is active.");
        await this.options.reconnectMcpServer(input);
        await this.router.close(input.sessionKey);
    }
    async toggleMcpServer(input) {
        if (!this.options.toggleMcpServer)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "mcp_server_toggle is unavailable.");
        if (!input.sessionKey?.trim() || !input.serverName?.trim())
            throw new DialogGatewayError("INVALID_MCP_SERVER", "sessionKey and serverName are required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot toggle MCP while a turn is active.");
        await this.options.toggleMcpServer(input);
        await this.router.close(input.sessionKey);
    }
    async setMcpPermissionModeOverride(input) {
        if (!this.options.setMcpPermissionModeOverride)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "set_mcp_permission_mode_override is unavailable.");
        if (!input.sessionKey?.trim() || !input.serverName?.trim())
            throw new DialogGatewayError("INVALID_MCP_SERVER", "sessionKey and serverName are required.");
        if (input.mode !== null && input.mode !== "default" && input.mode !== "auto") {
            throw new DialogGatewayError("INVALID_MCP_PERMISSION_MODE", `Unsupported MCP permission mode: ${input.mode}`);
        }
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot change MCP permission mode while a turn is active.");
        const result = await this.options.setMcpPermissionModeOverride(input);
        await this.router.close(input.sessionKey);
        return result;
    }
    async setPermissionMode(input) {
        if (this.disposed)
            throw new DialogGatewayError("GATEWAY_DISPOSED", "Gateway is disposed.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (input.mode !== "default" && input.mode !== "plan" && input.mode !== "bypassPermissions") {
            throw new DialogGatewayError("INVALID_PERMISSION_MODE", `Unsupported permission mode: ${input.mode}`);
        }
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot change permission mode during an active turn.");
        return this.runPermissionMutation(input, "change the permission mode", async () => {
            const result = await this.options.setPermissionMode?.(input) ?? { applied: true };
            if (result.applied && !this.disposed)
                this.permissionModes.set(input.sessionKey, input.mode);
            return result;
        });
    }
    async clearPermissionMode(input) {
        if (this.disposed)
            throw new DialogGatewayError("GATEWAY_DISPOSED", "Gateway is disposed.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot clear permission mode during an active turn.");
        await this.runPermissionMutation(input, "clear the permission mode", async () => {
            await this.options.clearPermissionMode?.(input);
            if (!this.disposed)
                this.permissionModes.clear(input.sessionKey);
        });
    }
    runPermissionMutation(input, operation, apply) {
        const { sessionKey } = input;
        if (this.sessionCloseDrains.has(sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Session is closing.");
        const projectKey = input.projectKey ? resolve(input.projectKey) : this.permissionProjectKeys.get(sessionKey);
        if (projectKey && this.pausedPermissionProjects.has(projectKey))
            throw new DialogGatewayError("SESSION_BUSY", "Project is closed.");
        this.turnReplacementCoordinator.reserveTranscriptWrite(sessionKey, operation);
        if (projectKey)
            this.permissionProjectKeys.set(sessionKey, projectKey);
        // Publish settlement before invoking the host, including reentrant close.
        const pending = Promise.resolve().then(() => {
            if (this.disposed)
                throw new DialogGatewayError("GATEWAY_DISPOSED", "Gateway is disposed.");
            return apply();
        }).finally(() => {
            this.permissionMutations.delete(sessionKey);
            this.turnReplacementCoordinator.releaseTranscriptWrite(sessionKey);
        });
        this.permissionMutations.set(sessionKey, pending);
        return pending;
    }
    async applyFlagSettings(input) {
        if (!this.options.applyFlagSettings)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "apply_flag_settings is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (!input.settings || typeof input.settings !== "object" || Array.isArray(input.settings)) {
            throw new DialogGatewayError("INVALID_FLAG_SETTINGS", "settings must be an object.");
        }
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot apply flag settings during an active turn.");
        validateSdkFlagSettings(input.settings);
        const result = await this.options.applyFlagSettings(input);
        if (result.applied.length > 0 || result.cleared.length > 0)
            await this.router.close(input.sessionKey);
        return result;
    }
    async updateSettings(input) {
        if (!this.options.updateSettings)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "update_settings is unavailable.");
        if (input.source !== "localSettings")
            throw new DialogGatewayError("INVALID_SETTINGS_SOURCE", "Only localSettings is supported.");
        if (!input.settings || typeof input.settings !== "object" || Array.isArray(input.settings)) {
            throw new DialogGatewayError("INVALID_LOCAL_SETTINGS", "settings must be an object.");
        }
        return this.options.updateSettings(input);
    }
    async resolveSettings() {
        if (!this.options.resolveSettings)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "resolve_settings is unavailable.");
        return this.options.resolveSettings();
    }
    async setSessionThinking(input) {
        if (!this.options.setSessionThinking)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "set_session_thinking is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot change thinking while a turn is active.");
        validateThinkingConfig(input.thinking);
        const result = await this.options.setSessionThinking(input);
        await this.router.close(input.sessionKey);
        return result;
    }
    async outputStylesList(input) {
        if (!this.options.outputStylesList)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "output_styles_list is unavailable.");
        return this.options.outputStylesList(input);
    }
    async setOutputStyle(input) {
        if (!this.options.setOutputStyle)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "set_output_style is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot change output style during an active turn.");
        if (input.name !== null && !input.name.trim())
            throw new DialogGatewayError("INVALID_OUTPUT_STYLE", "name must be non-empty or null.");
        return this.options.setOutputStyle(input);
    }
    async reloadOutputStyles(input = {}) {
        if (!this.options.reloadOutputStyles)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "reload_output_styles is unavailable.");
        return this.options.reloadOutputStyles(input);
    }
    async usageSnapshot(input) {
        if (!this.options.usageSnapshot)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "usage_snapshot is unavailable.");
        return this.options.usageSnapshot(input);
    }
    async modelUsageSnapshot(input) {
        if (!this.options.modelUsageSnapshot)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "model_usage_snapshot is unavailable.");
        return this.options.modelUsageSnapshot(input);
    }
    async rewindFiles(input) {
        if (!this.options.rewindFiles)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "rewind_files is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (!input.userMessageId?.trim())
            throw new DialogGatewayError("INVALID_MESSAGE_ID", "userMessageId is required.");
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot rewind files while a turn is active.");
        return this.options.rewindFiles(input);
    }
    async stopBackgroundTask(input) {
        if (!this.options.stopBackgroundTask)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "background_task_stop is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (!input.taskId?.trim())
            throw new DialogGatewayError("INVALID_TASK_ID", "taskId is required.");
        return this.options.stopBackgroundTask(input);
    }
    async backgroundTasks(input) {
        if (!this.options.backgroundTasks)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "background_tasks is unavailable.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        return this.options.backgroundTasks(input);
    }
    async seedReadState(input) {
        if (this.preparingSessions.has(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Session preparation is in progress.");
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (!input.path?.trim())
            throw new DialogGatewayError("INVALID_FILE_PATH", "path is required.");
        if (!Number.isFinite(input.mtime) || !Number.isInteger(input.mtime) || input.mtime < 0) {
            throw new DialogGatewayError("INVALID_FILE_MTIME", "mtime must be a non-negative integer in milliseconds.");
        }
        if (this.router.hasActiveTurn(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Cannot seed file read state while a turn is active.");
        this.preparingSessions.add(input.sessionKey);
        try {
            if (input.workspaceCwd && this.options.setSessionCwd)
                this.options.setSessionCwd(input.sessionKey, input.workspaceCwd);
            if (input.sdkSessionConfig) {
                if (!this.options.setSdkSessionConfig)
                    throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "sdk_session_config is unavailable.");
                validateSdkSessionConfig(input.sdkSessionConfig);
                const configUpdate = await this.options.setSdkSessionConfig(input.sessionKey, input.sdkSessionConfig, input.projectKey);
                if (configUpdate.changed)
                    await this.router.close(input.sessionKey);
            }
            return await this.router.seedReadState({
                sessionKey: input.sessionKey,
                projectKey: input.projectKey,
                channelKey: input.channelKey ?? "api_server",
            }, { path: input.path, mtime: input.mtime });
        }
        finally {
            this.preparingSessions.delete(input.sessionKey);
        }
    }
    async supportedAgents() {
        return {
            agents: Object.values(SUBAGENT_DEFINITIONS).map((agent) => ({
                name: agent.id,
                description: agent.description,
                tools: [...agent.allowedTools],
                readOnly: agent.isReadOnly,
                ...(agent.effort ? { effort: agent.effort } : {}),
            })),
        };
    }
    async resolveUploadedAttachments(input) {
        if (!input.projectKey)
            throw new DialogGatewayError("PROJECT_NOT_FOUND", "projectKey is required for uploaded attachments.");
        if (!this.options.resolveUploadedAttachments)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Uploaded attachments are unavailable.");
        return this.options.resolveUploadedAttachments({ projectKey: input.projectKey, uploads: input.uploadedAttachments ?? [],
            ...(this.options.attachmentTurnComposerForSession ? { sessionKey: input.sessionKey } : {}) });
    }
    prepareAttachmentTurn(message, attachments, projectRoot, sessionKey) {
        if (this.options.sopInputCapture && sessionKey)
            return this.options.sopInputCapture({
                message, attachments, projectRoot, sessionKey,
            });
        const composer = this.options.attachmentTurnComposerForSession && sessionKey
            ? this.options.attachmentTurnComposerForSession(sessionKey) : this.attachmentTurnComposer;
        return composer.prepare({
            message,
            attachments,
            projectRoot,
            funasrInstallCommand: this.options.funasrInstallCommand ?? getPilotDeckInstallCommand(),
        });
    }
    async getActiveTurnSnapshot(input) {
        return this.turnEventCoordinator.snapshot(input);
    }
    async uploadCreate(input) {
        const lifecycle = this.requireUploadLifecycle();
        if (!input.projectKey?.trim())
            throw new DialogGatewayError("PROJECT_NOT_FOUND", "projectKey is required for uploads.");
        if (!Array.isArray(input.files))
            throw new DialogGatewayError("UPLOAD_MANIFEST_INVALID", "files must be an array.");
        const record = await lifecycle.create(input.projectKey, input.files, input.idempotencyKey);
        return toGatewayUploadRecord(record);
    }
    async uploadGet(input) {
        return toGatewayUploadRecord(await this.requireUploadLifecycle().get(assertUploadId(input.uploadId)));
    }
    async uploadPart(input) {
        const uploadId = assertUploadId(input.uploadId);
        if (typeof input.clientFileId !== "string" || !input.clientFileId.trim()) {
            throw new DialogGatewayError("UPLOAD_MANIFEST_MISMATCH", "clientFileId is required.");
        }
        const bytes = decodeUploadPart(input.contentBase64);
        const attachment = await this.requireUploadLifecycle().writePart(uploadId, input.clientFileId, Readable.from([bytes]));
        return {
            attachmentId: attachment.attachmentId,
            name: attachment.name,
            relativePath: attachment.relativePath,
            ...(attachment.mimeType ? { mimeType: attachment.mimeType } : {}),
            bytes: attachment.bytes,
            sha256: attachment.sha256,
        };
    }
    async uploadComplete(input) {
        return toGatewayUploadRecord(await this.requireUploadLifecycle().complete(assertUploadId(input.uploadId)));
    }
    async uploadCancel(input) {
        return toGatewayUploadRecord(await this.requireUploadLifecycle().cancel(assertUploadId(input.uploadId)));
    }
    requireUploadLifecycle() {
        if (!this.options.uploadLifecycle)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway uploads are unavailable.");
        return this.options.uploadLifecycle;
    }
    async runGet(input) {
        if (!this.options.runRegistry)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Persistent run registry is unavailable.");
        const record = await this.options.runRegistry.get(input);
        return record ? toGatewayRunRecord(record) : undefined;
    }
    async runEvents(input) {
        if (!this.options.runRegistry)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Persistent run registry is unavailable.");
        if (input.afterSeq !== undefined && (!Number.isSafeInteger(input.afterSeq) || input.afterSeq < 0)) {
            throw new DialogGatewayError("INVALID_RUN_CURSOR", "afterSeq must be a non-negative safe integer.");
        }
        if (input.limit !== undefined && (!Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 500)) {
            throw new DialogGatewayError("INVALID_RUN_LIMIT", "limit must be an integer between 1 and 500.");
        }
        const record = await this.options.runRegistry.get(input);
        if (!record)
            throw new DialogGatewayError("RUN_NOT_FOUND", `Run ${input.runId} is not registered.`);
        const afterSeq = input.afterSeq ?? 0;
        if (!Number.isSafeInteger(record.lastSeq) || record.lastSeq < 0 || afterSeq > record.lastSeq) {
            return { events: [], nextSeq: record.lastSeq, gap: true };
        }
        if (afterSeq === record.lastSeq)
            return { events: [] };
        const events = await this.options.runRegistry.events({
            ...input,
            limit: Math.min(input.limit ?? 500, record.lastSeq - afterSeq),
        });
        let sequence = afterSeq;
        for (const entry of events) {
            if (!entry || !Number.isSafeInteger(entry.seq) || entry.seq !== sequence + 1 || entry.seq > record.lastSeq) {
                return { events: [], nextSeq: afterSeq, gap: true };
            }
            sequence = entry.seq;
        }
        if (events.length === 0 && afterSeq < record.lastSeq) {
            return { events: [], nextSeq: afterSeq, gap: true };
        }
        return {
            events: events,
            ...(events.length > 0 ? { nextSeq: events.at(-1).seq } : {}),
        };
    }
    async runReattach(input) {
        return this.runGet(input);
    }
    async nativeArchiveManifest(input) {
        if (!this.options.nativeArchiveManifest)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Native transcript archive is unavailable.");
        validateNativeArchiveSession(input);
        await this.authorizeNativeArchive({ operation: "manifest", ...input });
        return this.options.nativeArchiveManifest(input);
    }
    async nativeArchiveEntries(input) {
        if (!this.options.nativeArchiveEntries)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Native transcript archive is unavailable.");
        validateNativeArchiveSession(input);
        if (input.afterSequence !== undefined && (!Number.isSafeInteger(input.afterSequence) || input.afterSequence < 0)) {
            throw new DialogGatewayError("INVALID_ARCHIVE_CURSOR", "afterSequence must be a non-negative safe integer.");
        }
        if (input.limit !== undefined && (!Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 500)) {
            throw new DialogGatewayError("INVALID_ARCHIVE_LIMIT", "limit must be an integer between 1 and 500.");
        }
        await this.authorizeNativeArchive({ operation: "entries", ...input });
        return this.options.nativeArchiveEntries(input);
    }
    async nativeArchiveArtifact(input) {
        if (!this.options.nativeArchiveArtifact)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Native transcript artifacts are unavailable.");
        validateNativeArchiveSession(input);
        if (!/^[A-Za-z0-9_.-]+$/u.test(input.artifactName) || input.artifactName === "." || input.artifactName === "..") {
            throw new DialogGatewayError("INVALID_ARCHIVE_ARTIFACT", "artifactName must be a single safe artifact name.");
        }
        const maxBytes = input.maxBytes ?? 1_000_000;
        if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 10_000_000) {
            throw new DialogGatewayError("INVALID_ARCHIVE_ARTIFACT_LIMIT", "maxBytes must be an integer between 1 and 10000000.");
        }
        await this.authorizeNativeArchive({ operation: "artifact", ...input });
        return this.options.nativeArchiveArtifact(input);
    }
    async authorizeNativeArchive(input) {
        const authorizer = this.options.nativeArchiveAuthorizer;
        if (!authorizer)
            return;
        try {
            await authorizer.authorize(input);
        }
        catch (error) {
            logCaughtError("gateway/client/InProcessGateway.InProcessGateway.authorizeNativeArchive:2576", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
            if (error instanceof DialogGatewayError)
                throw error;
            throw new DialogGatewayError("ARCHIVE_UNAUTHORIZED", error instanceof Error ? error.message : "Native transcript archive access was denied.");
        }
    }
    async cronCreate(input) {
        return this.requireCron().createTask(input);
    }
    async cronList(input) {
        return this.requireCron().listTasks(input);
    }
    async cronUpdate(input) {
        return this.requireCron().updateTask(input);
    }
    async cronDelete(input) {
        return this.requireCron().deleteTask(input);
    }
    async cronStop(input) {
        return this.requireCron().stopTask(input);
    }
    async cronRunNow(input) {
        return this.requireCron().runTaskNow(input);
    }
    async respondElicitation(input) {
        const result = this.interactionCoordinator.respondElicitation(input);
        if (result.delivered) {
            this.options.dispatchHookForSession?.(input.sessionKey, "ElicitationResult", {
                requestId: input.requestId,
                delivered: true,
            });
        }
        return result;
    }
    async respondUserDialog(input) {
        if (!input.sessionKey?.trim() || !input.requestId?.trim()) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "sessionKey and requestId are required.");
        }
        if (!input.result || (input.result.behavior !== "answered" && input.result.behavior !== "cancelled")) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "result.behavior must be answered or cancelled.");
        }
        if (input.result.behavior === "answered" && input.result.value === undefined) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "answered user dialog results require a value.");
        }
        if (input.result.behavior === "cancelled" && input.result.reason !== undefined && typeof input.result.reason !== "string") {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "cancelled user dialog reason must be a string.");
        }
        if (input.leaseId !== undefined && (typeof input.leaseId !== "string" || !input.leaseId.trim())) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "leaseId must be a non-empty string when provided.");
        }
        // A configured host dialog protocol owns the cross-Gateway lease and
        // answer handoff, including when this is the Gateway that owns the local
        // AgentLoop. Do not let its in-process bus bypass a remote renderer lease.
        input = structuredClone(input);
        const prior = this.userDialogBus.priorResponse(input);
        if (prior)
            return prior;
        const hosted = await this.options.submitHostedUserDialogAnswer?.(input);
        if (hosted)
            return { delivered: true };
        const entry = this.userDialogBus.peek(input.sessionKey, input.requestId);
        if (!entry) {
            const recovered = await this.options.recoverUserDialog?.(input);
            if (recovered)
                return typeof recovered === "boolean"
                    ? { delivered: true, recovered: true, reason: "gateway_restarted" } : recovered;
            const acknowledged = await this.options.acknowledgeRecoveredUserDialog?.({
                sessionKey: input.sessionKey,
                projectKey: input.projectKey,
                requestId: input.requestId,
            });
            return acknowledged ? { delivered: false, reason: "gateway_restarted" } : { delivered: false };
        }
        if (input.result.behavior === "answered" && !entry.accepts(input.result.value)) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", `answered ${entry.dialogKind} dialog result does not match the pending dialog contract.`);
        }
        const accepted = this.userDialogBus.respond(input);
        if (!accepted)
            return { delivered: false };
        // `listUserDialogs()` may have inspected the journal while this live
        // request was pending. Drop that process-local restart projection as the
        // live response settles, otherwise a stale terminal copy can outlive the
        // journal removal performed by the channel.
        await this.options.acknowledgeRecoveredUserDialog?.({
            sessionKey: input.sessionKey,
            projectKey: input.projectKey,
            requestId: input.requestId,
        });
        return accepted;
    }
    async listUserDialogs(input) {
        if (!input.sessionKey?.trim()) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_LIST", "sessionKey is required.");
        }
        const live = this.userDialogBus.list(input.sessionKey);
        const liveRequestIds = new Set(live.map((dialog) => dialog.requestId));
        const hosted = await this.options.listHostedUserDialogs?.(input) ?? [];
        const hostedRequestIds = new Set(hosted.map((dialog) => dialog.requestId));
        const recovered = await this.options.listRecoveredUserDialogs?.(input) ?? [];
        // A journal is written before the live event is published. While this
        // process still owns that pending request, it is not restart recovery
        // state and must not be projected a second time as terminal.
        return {
            dialogs: [
                ...live.filter((dialog) => !hostedRequestIds.has(dialog.requestId)),
                ...hosted,
                ...recovered.filter((dialog) => (!liveRequestIds.has(dialog.request.requestId)
                    && !hostedRequestIds.has(dialog.request.requestId))),
            ],
        };
    }
    async claimUserDialog(input) {
        if (!input.sessionKey?.trim() || !input.requestId?.trim()) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_CLAIM", "sessionKey and requestId are required.");
        }
        if (input.leaseId !== undefined && (typeof input.leaseId !== "string" || !input.leaseId.trim())) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_CLAIM", "leaseId must be a non-empty string when provided.");
        }
        const ttlMs = input.ttlMs ?? DEFAULT_USER_DIALOG_LEASE_MS;
        if (!Number.isSafeInteger(ttlMs) || ttlMs < MIN_USER_DIALOG_LEASE_MS || ttlMs > MAX_USER_DIALOG_LEASE_MS) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_CLAIM", `ttlMs must be a safe integer between ${MIN_USER_DIALOG_LEASE_MS} and ${MAX_USER_DIALOG_LEASE_MS}.`);
        }
        const hosted = await this.options.claimHostedUserDialog?.(input);
        if (hosted && (hosted.claimed || hosted.reason !== "not_pending"))
            return hosted;
        const claim = this.userDialogBus.claim(input.sessionKey, input.requestId, ttlMs, input.leaseId?.trim());
        if (claim.claimed) {
            return { claimed: true, leaseId: claim.lease.leaseId, expiresAt: claim.lease.expiresAt };
        }
        if (claim.reason === "claimed") {
            return { claimed: false, reason: "claimed", ...(claim.expiresAt ? { expiresAt: claim.expiresAt } : {}) };
        }
        return hosted ?? { claimed: false, reason: "not_pending" };
    }
    async releaseUserDialog(input) {
        if (!input.sessionKey?.trim() || !input.requestId?.trim() || !input.leaseId?.trim()) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RELEASE", "sessionKey, requestId, and leaseId are required.");
        }
        if (this.userDialogBus.release(input.sessionKey, input.requestId, input.leaseId.trim())) {
            return { released: true };
        }
        const hosted = await this.options.releaseHostedUserDialog?.(input);
        return { released: hosted ?? false };
    }
    async permissionDecide(input) {
        return this.interactionCoordinator.decidePermission(input);
    }
    async listPermissions(input) {
        if (!input.sessionKey?.trim()) {
            throw new DialogGatewayError("INVALID_PERMISSION_LIST", "sessionKey is required.");
        }
        return {
            requests: this.interactionCoordinator.getPermissionBus().snapshot(input.sessionKey).map((request) => ({
                requestId: request.requestId,
                toolCallId: request.toolCallId ?? "",
                toolName: request.toolName ?? "",
                ...(request.payload !== undefined ? { payload: structuredClone(request.payload) } : {}),
            })),
        };
    }
    async memoryList(input) {
        requireManagementProjectKey(input.projectKey);
        requireOptionalManagementSessionKey(input.sessionKey);
        if (!this.options.memoryList)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway memory provider is unavailable.");
        return this.options.memoryList(input);
    }
    async memoryWipe(input) {
        requireManagementProjectKey(input.projectKey);
        requireOptionalManagementSessionKey(input.sessionKey);
        if (input.scope === "session" && !input.sessionKey?.trim()) {
            throw new DialogGatewayError("INVALID_MEMORY_SCOPE", "sessionKey is required for a session-scoped wipe.");
        }
        if (!this.options.memoryWipe)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway memory provider is unavailable.");
        return this.options.memoryWipe(input);
    }
    async entitiesQuery(input) {
        if (!input || typeof input.sessionId !== "string" || !input.sessionId.trim()) {
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionId is required.");
        }
        if (!this.options.entitiesQuery)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Entity query is unavailable.");
        return this.options.entitiesQuery(input);
    }
    async entitiesQueryV2(input) {
        if (this.options.entityQueryContractVersion !== 2)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Entity query v2 is unavailable.");
        return this.entitiesQuery(input);
    }
    async executionEntitiesQuery(input) {
        if (!input || typeof input.sessionKey !== "string" || !input.sessionKey.trim()) {
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        }
        if (!this.options.executionEntitiesQuery)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Execution entity tracking is unavailable.");
        return this.options.executionEntitiesQuery(input);
    }
    async snapshotList(input) {
        requireManagementProjectKey(input.projectKey);
        requireOptionalManagementSessionKey(input.sessionKey);
        if (!this.options.snapshotList)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
        return this.options.snapshotList(input);
    }
    async snapshotGet(input) {
        requireManagementProjectKey(input.projectKey);
        requireManagementIdentifier(input.snapshotId, "snapshotId");
        if (!this.options.snapshotGet)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
        return this.options.snapshotGet(input);
    }
    async snapshotRestore(input) {
        requireManagementProjectKey(input.projectKey);
        requireManagementIdentifier(input.snapshotId, "snapshotId");
        if (input.targetProjectKey !== undefined)
            requireManagementProjectKey(input.targetProjectKey);
        if (!this.options.snapshotRestore)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
        return this.options.snapshotRestore(input);
    }
    async managerSessions(input) {
        if (!this.options.managerSessions)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway manager session provider is unavailable.");
        return this.options.managerSessions(input);
    }
    async managerBrowsers(input) {
        if (!this.options.managerBrowsers)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway manager browser provider is unavailable.");
        return this.options.managerBrowsers(input);
    }
    async grantSessionPermission(input) {
        return this.interactionCoordinator.grantSessionPermission(input);
    }
    async readSessionMessages(input) {
        if (!this.options.readSessionMessages) {
            throw new Error("read_session_messages is not configured. Wire `readSessionMessages` via createLocalGateway.");
        }
        // A turn snapshot is an epoch. If it settles or is replaced while durable
        // history is being read, reread so the completed turn cannot fall between
        // the durable result and the live replay snapshot.
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const before = this.turnEventCoordinator.snapshot({
                sessionKey: input.sessionKey,
                includeEvents: false,
            });
            const history = await this.options.readSessionMessages(input);
            const stream = this.turnEventCoordinator.snapshot({ sessionKey: input.sessionKey });
            if (!sameTurnEpoch(before, stream))
                continue;
            return { ...history, stream };
        }
        throw new Error("Session changed during transcript synchronization; retry the snapshot.");
    }
    async readSubagentMessages(input) {
        if (!this.options.readSubagentMessages) {
            throw new Error("read_subagent_messages is not configured. Wire `readSubagentMessages` via createLocalGateway.");
        }
        return this.options.readSubagentMessages(input);
    }
    async forkSession(input) {
        if (!this.options.forkSession) {
            throw new Error("fork_session is not configured. Wire `forkSession` via createLocalGateway.");
        }
        this.turnReplacementCoordinator.reserveTranscriptWrite(input.sessionKey, "fork the session");
        try {
            if (this.router.hasActiveTurn(input.sessionKey)) {
                throw new DialogGatewayError("SESSION_BUSY", "Cannot fork a session while its turn is active.");
            }
            await this.router.close(input.sessionKey);
            return await this.options.forkSession(input);
        }
        finally {
            this.turnReplacementCoordinator.releaseTranscriptWrite(input.sessionKey);
        }
    }
    async queryForkOperation(input) {
        if (!this.options.queryForkOperation)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Fork operation queries are unavailable.");
        return this.options.queryForkOperation(input);
    }
    async replaceLastTurn(input) {
        return this.turnReplacementCoordinator.replaceLastTurn(input);
    }
    async finalizeLastTurnReplacement(input) {
        return this.turnReplacementCoordinator.finalizeLastTurnReplacement(input);
    }
    async listProjects() {
        if (!this.options.listProjects) {
            throw new Error("list_projects is not configured.");
        }
        return this.options.listProjects();
    }
    async describeProject(input) {
        if (!this.options.describeProject) {
            throw new Error("describe_project is not configured.");
        }
        return this.options.describeProject(input);
    }
    async reloadConfig() {
        if (!this.options.reloadConfig) {
            return { reloaded: false, reason: "unsupported" };
        }
        return this.options.reloadConfig();
    }
    async prepareWeixinLogin() {
        if (!this.options.prepareWeixinLogin) {
            return {
                requested: false,
                requestedAt: new Date().toISOString(),
                reason: "unsupported",
            };
        }
        return this.options.prepareWeixinLogin();
    }
    async reloadExtensions(input) {
        if (!this.options.reloadExtensions) {
            return { reloaded: false, reason: "unsupported" };
        }
        return this.options.reloadExtensions(input);
    }
    pluginDeletionCaller = Object.freeze({ scope: Object.freeze({}) });
    async beginPluginDeletion(input, caller = this.pluginDeletionCaller) {
        if (input?.version !== 1 || !this.options.beginPluginDeletion) {
            return { version: 1, status: "result_unknown", reason: "Deletion protocol version or owner is unsupported." };
        }
        return this.options.beginPluginDeletion(input, caller);
    }
    async finishPluginDeletion(input, caller = this.pluginDeletionCaller) {
        if (input?.version !== 1 || !this.options.finishPluginDeletion) {
            return { version: 1, status: "result_unknown", reason: "Deletion protocol version or owner is unsupported." };
        }
        return this.options.finishPluginDeletion(input, caller);
    }
    setCronController(cron) {
        this.options.cron = cron;
    }
    setAlwaysOnControl(control) {
        this.options.alwaysOnControl = control;
    }
    setPrepareWeixinLogin(handler) {
        this.options.prepareWeixinLogin = handler;
    }
    // -------------------------------------------------------------------
    // Skill management — see `SkillManager` for the actual disk ops. The
    // gateway methods just guard "skill manager configured" and translate
    // domain errors into structured failures the WS dispatcher and host
    // bridges can render. `SkillValidationError` is preserved as a special
    // case so the UI can surface the `validation` payload to the user.
    // -------------------------------------------------------------------
    async skillsList(input) {
        return this.requireSkills().list(input);
    }
    async skillRead(input) {
        return this.requireSkills().read(input);
    }
    async skillWrite(input) {
        return this.requireSkills().write(input);
    }
    async skillCreate(input) {
        return this.requireSkills().create(input);
    }
    async skillDelete(input) {
        return this.requireSkills().delete(input);
    }
    async skillImport(input) {
        return this.requireSkills().import(input);
    }
    async skillValidate(input) {
        return this.requireSkills().validate(input);
    }
    async skillScan(input) {
        return this.requireSkills().scan(input);
    }
    requireSkills() {
        if (!this.options.skillManager) {
            throw new SkillManagerError("not_configured", "Skill manager is not configured on this gateway.");
        }
        return this.options.skillManager;
    }
    async alwaysOnApply(input) {
        if (!this.options.alwaysOnControl) {
            return { sessionKey: "", error: { code: "not_configured", message: "Always-On apply is not configured on this gateway." } };
        }
        return this.options.alwaysOnControl.applyCycle(input);
    }
    async alwaysOnAbort(input) {
        if (!this.options.alwaysOnControl) {
            return {
                aborted: false,
                sessionKey: input.sessionKey,
                error: { code: "not_configured", message: "Always-On abort is not configured on this gateway." },
            };
        }
        return this.options.alwaysOnControl.abortRun(input);
    }
    async alwaysOnRerunPlan(input) {
        if (!this.options.alwaysOnControl) {
            return { runId: "", error: { code: "not_configured", message: "Always-On rerun is not configured on this gateway." } };
        }
        return this.options.alwaysOnControl.rerunPlan(input);
    }
    requireCron() {
        if (!this.options.cron) {
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Cron runtime is not configured on this gateway.");
        }
        return this.options.cron;
    }
}
function createGatewayFailureStatus(args) {
    return {
        event: args.event,
        kind: "error",
        text: args.message,
        detail: createVisibleErrorStatusDetail({
            message: args.message,
            code: args.code,
            userHint: args.userHint,
            scope: "turn",
            source: "gateway",
            detail: args.detail,
        }),
    };
}
function parseEmittedModel(key) {
    if (!key)
        return undefined;
    const separator = key.indexOf("\0");
    if (separator < 0)
        return undefined;
    const provider = key.slice(0, separator);
    const model = key.slice(separator + 1);
    return {
        ...(provider ? { provider } : {}),
        ...(model ? { model } : {}),
    };
}
export function normalizeGatewayModeForLegacyInput(value) {
    if (value === undefined || value === null || value === "") {
        return undefined;
    }
    if (isPermissionMode(value)) {
        return value;
    }
    return undefined;
}
function validateGatewayPermissionModes(input) {
    const mode = input.mode;
    if (mode !== undefined && mode !== null && mode !== "" && !isPermissionMode(mode)) {
        return `Invalid mode: ${String(mode)}.`;
    }
    const baseMode = input.basePermissionMode;
    if (baseMode !== undefined && baseMode !== null && baseMode !== ""
        && baseMode !== "default" && baseMode !== "bypassPermissions") {
        return `Invalid basePermissionMode: ${String(baseMode)}.`;
    }
    return undefined;
}
function validateRemovedBudgetOptions(input) {
    for (const field of ["maxBudgetUsd", "taskBudget", "taskBudgetUsd", "initialTaskBudgetSpentUsd"]) {
        if (field in input)
            return `${field} is no longer supported. Use a PostModelInvocation hook.`;
    }
    return undefined;
}
const GATEWAY_RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
function validateGatewayRunId(value) {
    if (value === undefined)
        return undefined;
    if (typeof value !== "string" || !GATEWAY_RUN_ID_PATTERN.test(value)) {
        return "runId must be 1-128 characters and contain only letters, numbers, '.', '_', ':', or '-'.";
    }
    return undefined;
}
function validateGatewayTrustedContext(value) {
    if (value === undefined)
        return undefined;
    if (!Array.isArray(value))
        return "trustedContext must be an array.";
    for (const [index, item] of value.entries()) {
        const context = item;
        if (!context || typeof context !== "object"
            || typeof context.text !== "string" || !context.text.trim()
            || typeof context.source !== "string" || !context.source.trim()
            || (context.purpose !== "material_context" && context.purpose !== "skill_context" && context.purpose !== "application_context")
            || context.scope !== "turn") {
            return `trustedContext[${index}] is invalid.`;
        }
    }
    return undefined;
}
/**
 * The run id is the caller's idempotency key, so every execution-affecting
 * field must participate in the conflict fingerprint. Connection metadata is
 * deliberately excluded because a reconnect may use a different binding.
 */
function serializeRunRequestMaterial(input) {
    const { runId: _runId, interactionBinding: _interactionBinding, telemetry: _telemetry, ...executionInput } = input;
    return stableSerialize(executionInput);
}
function stableSerialize(value) {
    if (value === null || typeof value !== "object")
        return JSON.stringify(value) ?? "null";
    if (Array.isArray(value))
        return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
    const record = value;
    return `{${Object.keys(record).sort().flatMap((key) => {
        const child = record[key];
        return child === undefined ? [] : [`${JSON.stringify(key)}:${stableSerialize(child)}`];
    }).join(",")}}`;
}
function validateNativeArchiveSession(input) {
    if (!input.sessionKey?.trim()) {
        throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
    }
}
function requireManagementProjectKey(value) {
    if (typeof value !== "string" || !value.trim()) {
        throw new DialogGatewayError("PROJECT_NOT_FOUND", "projectKey is required.");
    }
}
function requireOptionalManagementSessionKey(value) {
    if (value !== undefined && (typeof value !== "string" || !value.trim())) {
        throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey must be non-empty when provided.");
    }
}
function requireManagementIdentifier(value, label) {
    if (typeof value !== "string" || !value.trim()) {
        throw new DialogGatewayError("INVALID_MANAGEMENT_IDENTIFIER", `${label} is required.`);
    }
}
function validateThinkingConfig(thinking) {
    if (thinking === null)
        return;
    if (!thinking || typeof thinking !== "object" || typeof thinking.enabled !== "boolean") {
        throw new DialogGatewayError("INVALID_THINKING_CONFIG", "thinking must be null or an object with an enabled boolean.");
    }
    const modes = new Set(["default", "off", "minimal", "low", "medium", "high", "xhigh", "max"]);
    if (thinking.mode !== undefined && !modes.has(thinking.mode)) {
        throw new DialogGatewayError("INVALID_THINKING_CONFIG", `Unsupported thinking mode: ${String(thinking.mode)}.`);
    }
    if (thinking.budgetTokens !== undefined
        && (!Number.isInteger(thinking.budgetTokens) || thinking.budgetTokens < 0)) {
        throw new DialogGatewayError("INVALID_THINKING_CONFIG", "budgetTokens must be a non-negative integer.");
    }
}
function validateSdkFlagSettings(settings) {
    for (const [key, value] of Object.entries(settings)) {
        if (key === "effortLevel") {
            if (value !== null && value !== "low" && value !== "medium" && value !== "high") {
                throw new DialogGatewayError("INVALID_FLAG_SETTINGS", "effortLevel must be low, medium, high, or null.");
            }
            continue;
        }
        if (key === "permissions") {
            if (value === null)
                continue;
            if (!value || typeof value !== "object" || Array.isArray(value)) {
                throw new DialogGatewayError("INVALID_FLAG_SETTINGS", "permissions must be an object or null.");
            }
            const entries = Object.entries(value);
            for (const [permissionKey, permissionValue] of entries) {
                if (permissionKey !== "defaultMode") {
                    throw new DialogGatewayError("UNSUPPORTED_FLAG_SETTING", `permissions.${permissionKey} has no PilotDeck session equivalent.`);
                }
                if (permissionValue !== null
                    && permissionValue !== "default"
                    && permissionValue !== "plan"
                    && permissionValue !== "bypassPermissions") {
                    throw new DialogGatewayError("UNSUPPORTED_FLAG_SETTING", `permissions.defaultMode=${String(permissionValue)} is not supported.`);
                }
            }
            continue;
        }
        throw new DialogGatewayError("UNSUPPORTED_FLAG_SETTING", `${key} has no PilotDeck session equivalent.`);
    }
}
function validateSdkSessionConfig(config) {
    if (!config || typeof config !== "object") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "sdkSessionConfig must be an object.");
    }
    if (config.systemPrompt !== undefined && typeof config.systemPrompt !== "string") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "systemPrompt must be a string.");
    }
    if (config.persistSession !== undefined && config.persistSession !== false) {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "persistSession must be false when specified.");
    }
    if (config.appendSystemPrompt !== undefined && typeof config.appendSystemPrompt !== "string") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "appendSystemPrompt must be a string.");
    }
    if (config.planModeInstructions !== undefined && typeof config.planModeInstructions !== "string") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "planModeInstructions must be a string.");
    }
    if (config.outputStyle !== undefined
        && (typeof config.outputStyle !== "string" || !config.outputStyle.trim())) {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "outputStyle must be a non-empty string.");
    }
    if (config.permissionMode !== undefined
        && config.permissionMode !== "acceptEdits" && config.permissionMode !== "dontAsk") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "permissionMode must be acceptEdits or dontAsk.");
    }
    if (config.managedPermissions !== undefined) {
        const managed = config.managedPermissions;
        if (!managed || typeof managed !== "object" || Array.isArray(managed)
            || Object.keys(managed).some((key) => key !== "deny" && key !== "ask" && key !== "defaultMode" && key !== "canPrompt")
            || !Array.isArray(managed.deny)
            || !Array.isArray(managed.ask)
            || managed.deny.some((entry) => typeof entry !== "string" || !entry.trim())
            || managed.ask.some((entry) => typeof entry !== "string" || !entry.trim())
            || (managed.defaultMode !== undefined && managed.defaultMode !== "plan")
            || (managed.canPrompt !== undefined && managed.canPrompt !== false)) {
            throw new DialogGatewayError("UNSUPPORTED_SDK_MANAGED_SETTING", "managedPermissions may contain deny/ask entries, defaultMode=plan, and canPrompt=false only.");
        }
    }
    if (config.managedModels !== undefined) {
        const managed = config.managedModels;
        const validSelector = (value) => typeof value === "string"
            && (value === "*" || /^[^/*\s]+\/(?:\*|[^/*\s]+)$/.test(value));
        if (!managed || typeof managed !== "object" || Array.isArray(managed)
            || !Array.isArray(managed.allow) || !Array.isArray(managed.deny)
            || managed.allow.some((entry) => !validSelector(entry))
            || managed.deny.some((entry) => !validSelector(entry))) {
            throw new DialogGatewayError("INVALID_SDK_MANAGED_SETTINGS", "managedModels selectors must be *, provider/*, or provider/model.");
        }
    }
    if (config.includeHookEvents !== undefined && typeof config.includeHookEvents !== "boolean") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "includeHookEvents must be a boolean.");
    }
    if (config.agentProgressSummaries !== undefined && typeof config.agentProgressSummaries !== "boolean") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "agentProgressSummaries must be a boolean.");
    }
    if (config.forwardSubagentText !== undefined && typeof config.forwardSubagentText !== "boolean") {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "forwardSubagentText must be a boolean.");
    }
    if (config.sandbox !== undefined
        && (!config.sandbox || typeof config.sandbox !== "object" || Array.isArray(config.sandbox)
            || Object.keys(config.sandbox).some((key) => key !== "type" && key !== "filesystem" && key !== "network" && key !== "process")
            || (config.sandbox.type !== undefined && config.sandbox.type !== "tool_policy")
            || (config.sandbox.filesystem !== undefined
                && config.sandbox.filesystem !== "read_only"
                && config.sandbox.filesystem !== "deny")
            || (config.sandbox.network !== undefined && config.sandbox.network !== "deny")
            || (config.sandbox.process !== undefined && config.sandbox.process !== "deny")
            || (config.sandbox.filesystem === undefined
                && config.sandbox.network === undefined
                && config.sandbox.process === undefined))) {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "sandbox must contain supported tool_policy restrictions.");
    }
    if (config.userDialogKinds !== undefined
        && (!Array.isArray(config.userDialogKinds)
            || config.userDialogKinds.length === 0
            || config.userDialogKinds.some((kind) => kind !== "input" && kind !== "select" && kind !== "confirm" && kind !== "form")
            || new Set(config.userDialogKinds).size !== config.userDialogKinds.length)) {
        throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "userDialogKinds must be a non-empty unique array containing only input, select, confirm, or form.");
    }
    const removedBudget = validateRemovedBudgetOptions(config);
    if (removedBudget)
        throw new DialogGatewayError("UNSUPPORTED_BUDGET_OPTION", removedBudget);
    if (config.settings !== undefined) {
        if (!config.settings || typeof config.settings !== "object" || Array.isArray(config.settings)) {
            throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings must be an object.");
        }
        if (Object.keys(config.settings).some((key) => key !== "agent")) {
            throw new DialogGatewayError("UNSUPPORTED_SDK_SETTING", "Only settings.agent is supported by the SDK session overlay.");
        }
        const agent = config.settings.agent;
        if (agent !== undefined) {
            if (!agent || typeof agent !== "object" || Array.isArray(agent)
                || Object.keys(agent).some((key) => key !== "model" && key !== "fallbackModel" && key !== "maxContextTokens" && key !== "maxOutputTokens" && key !== "thinking" && key !== "subagents")) {
                throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings.agent contains unsupported fields.");
            }
            if (agent.model !== undefined && agent.model !== null
                && (typeof agent.model !== "string" || !agent.model.trim())) {
                throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings.agent.model must be a non-empty model id or null.");
            }
            if (agent.fallbackModel !== undefined && agent.fallbackModel !== null
                && (typeof agent.fallbackModel !== "string" || !agent.fallbackModel.trim())) {
                throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings.agent.fallbackModel must be a non-empty model id or null.");
            }
            for (const key of ["maxContextTokens", "maxOutputTokens"]) {
                const value = agent[key];
                if (value !== undefined && (!Number.isInteger(value) || value <= 0)) {
                    throw new DialogGatewayError("INVALID_SDK_SETTINGS", `settings.agent.${key} must be a positive integer.`);
                }
            }
            if (agent.thinking !== undefined) {
                if (!agent.thinking || typeof agent.thinking !== "object" || Array.isArray(agent.thinking)
                    || typeof agent.thinking.enabled !== "boolean"
                    || Object.keys(agent.thinking).some((key) => key !== "enabled" && key !== "budgetTokens")
                    || (agent.thinking.budgetTokens !== undefined
                        && (!Number.isInteger(agent.thinking.budgetTokens) || agent.thinking.budgetTokens < 0))) {
                    throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings.agent.thinking must contain enabled and an optional non-negative integer budgetTokens.");
                }
            }
            if (agent.subagents !== undefined && (!agent.subagents || typeof agent.subagents !== "object" || Array.isArray(agent.subagents)
                || Object.keys(agent.subagents).some((key) => key !== "default" && key !== "timeoutMs" && key !== "maxDepth")
                || (agent.subagents.default !== undefined && agent.subagents.default !== null
                    && (typeof agent.subagents.default !== "string" || !agent.subagents.default.trim()))
                || (agent.subagents.timeoutMs !== undefined
                    && (!Number.isInteger(agent.subagents.timeoutMs) || agent.subagents.timeoutMs <= 0))
                || (agent.subagents.maxDepth !== undefined
                    && (!Number.isSafeInteger(agent.subagents.maxDepth) || agent.subagents.maxDepth < 0)))) {
                throw new DialogGatewayError("INVALID_SDK_SETTINGS", "settings.agent.subagents supports a non-empty default model id, positive integer timeoutMs, and non-negative safe integer maxDepth.");
            }
        }
    }
    if (config.settingSources !== undefined
        && (!Array.isArray(config.settingSources)
            || config.settingSources.length === 0
            || config.settingSources.some((source) => source !== "managed" && source !== "user" && source !== "project" && source !== "local")
            || new Set(config.settingSources).size !== config.settingSources.length)) {
        throw new DialogGatewayError("INVALID_SDK_SETTING_SOURCES", "settingSources must be a non-empty unique array containing only managed, user, project, or local.");
    }
    if (config.additionalWorkingDirectories !== undefined) {
        if (!Array.isArray(config.additionalWorkingDirectories)
            || config.additionalWorkingDirectories.some((path) => typeof path !== "string" || !isAbsolute(path))) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "additionalWorkingDirectories must contain absolute paths.");
        }
    }
    if (config.toolAliases !== undefined) {
        if (typeof config.toolAliases !== "object" || Array.isArray(config.toolAliases)
            || Object.entries(config.toolAliases).some(([from, to]) => !from.trim() || typeof to !== "string" || !to.trim())) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "toolAliases must be a non-empty string-to-string map.");
        }
    }
    if (config.outputFormat !== undefined) {
        if (config.outputFormat.type !== "json_schema" || !isSdkJsonSchema(config.outputFormat.schema)) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "outputFormat must be a json_schema object using PilotDeck's JSON-schema subset.");
        }
    }
    if (config.agents !== undefined) {
        if (!config.agents || typeof config.agents !== "object" || Array.isArray(config.agents)) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "agents must be an object.");
        }
        for (const [name, agent] of Object.entries(config.agents)) {
            if (!name.trim() || !agent || typeof agent !== "object" || Array.isArray(agent)
                || !agent.description?.trim() || !agent.prompt?.trim()
                || (agent.model !== undefined && (typeof agent.model !== "string" || !agent.model.trim()))
                || (agent.tools !== undefined && (!Array.isArray(agent.tools) || agent.tools.some((tool) => !tool.trim())))
                || (agent.disallowedTools !== undefined && (!Array.isArray(agent.disallowedTools) || agent.disallowedTools.some((tool) => !tool.trim())))
                || (agent.maxTurns !== undefined && (!Number.isInteger(agent.maxTurns) || agent.maxTurns <= 0))
                || (agent.background !== undefined && typeof agent.background !== "boolean")
                || (agent.observer !== undefined && (typeof agent.observer !== "string" || !agent.observer.trim()))
                || (agent.observerMessage !== undefined && typeof agent.observerMessage !== "string")
                || (agent.observerMessage?.trim() && !agent.observer)
                || (agent.effort !== undefined && !["low", "medium", "high"].includes(agent.effort))
                || (agent.permissionMode !== undefined && !["default", "plan", "bypassPermissions"].includes(agent.permissionMode))) {
                throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", `Agent ${name || "<unnamed>"} is invalid.`);
            }
            const execution = agent;
            for (const field of ["provider", "workflow"]) {
                if (execution[field] !== undefined) {
                    throw new DialogGatewayError("UNSUPPORTED_SDK_AGENT_CAPABILITY", `Agent ${name} ${field} execution is not supported by the Gateway agent tool.`);
                }
            }
        }
        for (const [name, agent] of Object.entries(config.agents)) {
            if (!agent.observer)
                continue;
            if (agent.observer === name || !config.agents[agent.observer]) {
                throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", `Agent ${name} observer must reference a distinct configured AgentDefinition.`);
            }
        }
    }
    if (config.skills !== undefined && config.skills !== "all") {
        if (!Array.isArray(config.skills)
            || config.skills.some((skill) => typeof skill !== "string" || !skill.trim())
            || new Set(config.skills).size !== config.skills.length) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "skills must be all or an array of unique skill names.");
        }
    }
    if (config.plugins !== undefined) {
        if (!Array.isArray(config.plugins)
            || config.plugins.length === 0
            || config.plugins.some((plugin) => !plugin || plugin.type !== "local"
                || typeof plugin.path !== "string" || !plugin.path.trim() || !isAbsolute(plugin.path))
            || new Set(config.plugins.map((plugin) => plugin.path)).size !== config.plugins.length) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "plugins must be a non-empty array of distinct absolute Gateway-local plugin paths.");
        }
    }
    if (config.hooks !== undefined) {
        if (!config.hooks || typeof config.hooks !== "object" || Array.isArray(config.hooks)) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "hooks must be an object.");
        }
        let url;
        try {
            url = new URL(config.hooks.url);
        }
        catch (caughtError) {
            logCaughtError("gateway/client/InProcessGateway.validateSdkSessionConfig:3456", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "hooks.url must be an absolute HTTP(S) URL.");
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "hooks.url must use http: or https:.");
        }
        if (config.hooks.headers !== undefined
            && (typeof config.hooks.headers !== "object" || Array.isArray(config.hooks.headers)
                || Object.entries(config.hooks.headers).some(([name, value]) => !name.trim() || typeof value !== "string"))) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "hooks.headers must be a string-to-string map.");
        }
        if (!config.hooks.events || typeof config.hooks.events !== "object" || Array.isArray(config.hooks.events)
            || Object.entries(config.hooks.events).some(([event, matchers]) => !isPilotDeckHookEvent(event)
                || !Array.isArray(matchers)
                || matchers.some((matcher) => !matcher || typeof matcher !== "object" || Array.isArray(matcher)
                    || (matcher.matcher !== undefined && typeof matcher.matcher !== "string")
                    || (matcher.timeout !== undefined && (!Number.isFinite(matcher.timeout) || matcher.timeout <= 0))))) {
            throw new DialogGatewayError("INVALID_SDK_SESSION_CONFIG", "hooks.events must map event names to matcher objects with optional string matcher and positive timeout.");
        }
    }
}
function isSdkJsonSchema(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return false;
    const schema = value;
    if (schema.type !== undefined
        && typeof schema.type !== "string"
        && (!Array.isArray(schema.type) || schema.type.some((item) => typeof item !== "string")))
        return false;
    if (schema.required !== undefined
        && (!Array.isArray(schema.required) || schema.required.some((item) => typeof item !== "string")))
        return false;
    if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== "boolean")
        return false;
    if (schema.enum !== undefined && !Array.isArray(schema.enum))
        return false;
    if (schema.properties !== undefined) {
        if (!schema.properties || typeof schema.properties !== "object" || Array.isArray(schema.properties))
            return false;
        if (!Object.values(schema.properties).every(isSdkJsonSchema))
            return false;
    }
    if (schema.items !== undefined && !isSdkJsonSchema(schema.items))
        return false;
    return true;
}
function deferredHookContext(output, expectedEvent) {
    if (!output || typeof output !== "object" || Array.isArray(output)) {
        throw new DialogGatewayError("INVALID_ASYNC_HOOK_RESULT", "Deferred hook output must be an object.");
    }
    const record = output;
    if (Object.keys(record).some((key) => key !== "hookSpecificOutput")) {
        throw new DialogGatewayError("UNSUPPORTED_ASYNC_HOOK_EFFECT", "Deferred hook results may only supply hookSpecificOutput.additionalContext.");
    }
    if (record.hookSpecificOutput === undefined)
        return "";
    if (!record.hookSpecificOutput || typeof record.hookSpecificOutput !== "object" || Array.isArray(record.hookSpecificOutput)) {
        throw new DialogGatewayError("INVALID_ASYNC_HOOK_RESULT", "hookSpecificOutput must be an object.");
    }
    const specific = record.hookSpecificOutput;
    if (Object.keys(specific).some((key) => key !== "hookEventName" && key !== "additionalContext")) {
        throw new DialogGatewayError("UNSUPPORTED_ASYNC_HOOK_EFFECT", "Deferred hook results may only supply hookEventName and additionalContext.");
    }
    if (specific.hookEventName !== expectedEvent) {
        throw new DialogGatewayError("INVALID_ASYNC_HOOK_RESULT", `Deferred hook result belongs to ${String(specific.hookEventName)}, expected ${expectedEvent}.`);
    }
    if (specific.additionalContext === undefined)
        return "";
    if (typeof specific.additionalContext !== "string") {
        throw new DialogGatewayError("INVALID_ASYNC_HOOK_RESULT", "Deferred hook additionalContext must be a string.");
    }
    return `<async_hook_context event="${expectedEvent}">\n${specific.additionalContext}\n</async_hook_context>`;
}
function reasoningValueToMode(value) {
    const modes = new Map([
        [0, "off"], [0.2, "minimal"], [0.4, "low"], [0.6, "medium"], [0.8, "high"], [0.9, "xhigh"], [1, "max"],
    ]);
    const mode = modes.get(value);
    if (!mode)
        throw new DialogGatewayError("UNSUPPORTED_MODEL_PARAMETER", `Unsupported reasoning value: ${value}`);
    return mode;
}
export function normalizeGatewayRunMode(value) {
    if (value === undefined || value === null || value === "") {
        return undefined;
    }
    return parseAgentRunMode(value) ?? "agent";
}
function normalizePlanCommandInput(input) {
    const parsed = parsePlanCommand(input.message);
    if (!parsed.isPlanCommand) {
        return input;
    }
    if (!parsed.message) {
        return undefined;
    }
    return {
        ...input,
        message: parsed.message,
        runMode: "plan",
        mode: "plan",
        basePermissionMode: input.basePermissionMode ?? input.mode ?? "default",
        allowPlanModeTools: true,
    };
}
function parsePlanCommand(message) {
    const trimmed = message.trim();
    const match = trimmed.match(/^\/plan(?:\s+([\s\S]*))?$/u);
    if (!match) {
        return { isPlanCommand: false, message };
    }
    return {
        isPlanCommand: true,
        message: (match[1] ?? "").trim(),
    };
}
function parseCompactCommand(message) {
    const trimmed = message.trim();
    if (!/^\/compact(?:\s|$)/u.test(trimmed))
        return { isCompactCommand: false, valid: false };
    return { isCompactCommand: true, valid: /^\/compact$/u.test(trimmed) };
}
function assertUploadId(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9._-]{1,128}$/.test(value) || value.includes("..")) {
        throw new DialogGatewayError("UPLOAD_NOT_FOUND", "Invalid uploadId.");
    }
    return value;
}
function decodeUploadPart(value) {
    if (typeof value !== "string" || value.length === 0 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
        throw new DialogGatewayError("UPLOAD_PART_INVALID", "contentBase64 must be a valid base64 string.");
    }
    const bytes = Buffer.from(value, "base64");
    if (bytes.length > MAX_REMOTE_UPLOAD_PART_BYTES) {
        throw new DialogGatewayError("UPLOAD_PART_TOO_LARGE", `Remote upload parts are limited to ${MAX_REMOTE_UPLOAD_PART_BYTES} bytes.`);
    }
    return bytes;
}
function toGatewayUploadRecord(record) {
    return {
        uploadId: record.uploadId,
        projectKey: record.projectKey,
        status: record.status,
        manifest: record.manifest,
        totalBytes: record.totalBytes,
        uploadedBytes: record.uploadedBytes,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        expiresAt: record.expiresAt,
        ...(record.idempotencyKeyHash ? { idempotencyKeyHash: record.idempotencyKeyHash } : {}),
        ...(record.attachments ? {
            attachments: record.attachments.map((attachment) => ({
                attachmentId: attachment.attachmentId,
                name: attachment.name,
                relativePath: attachment.relativePath,
                ...(attachment.mimeType ? { mimeType: attachment.mimeType } : {}),
                bytes: attachment.bytes,
                sha256: attachment.sha256,
            })),
        } : {}),
        ...(record.receivedClientFileIds ? { receivedClientFileIds: record.receivedClientFileIds } : {}),
        ...(record.errorCode ? { errorCode: record.errorCode } : {}),
        ...(record.errorMessage ? { errorMessage: record.errorMessage } : {}),
    };
}
function operationDeadlineForTimeout(timeoutMs, now) {
    if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs <= 0)
        return undefined;
    const startedAt = now().getTime();
    if (!Number.isFinite(startedAt))
        return undefined;
    return new Date(startedAt + timeoutMs).toISOString();
}
function sameTurnEpoch(left, right) {
    return left.active === right.active
        && left.runId === right.runId
        && left.terminal === right.terminal;
}
