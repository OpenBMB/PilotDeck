import { randomUUID } from "node:crypto";
import { DEFAULT_SUBAGENT_TIMEOUT_MS } from "../../tool/protocol/subagentTimeout.js";
import { buildTurnEnvironment } from "../turn/TurnEnvironment.js";
import { SUBAGENT_DEFINITIONS } from "./builtinSubagentTypes.js";
import { SubAgentSession } from "./SubAgentSession.js";
import { loadA2AObservationFacts, readA2ATaskContent, consumeA2ATerminal } from "../../session/events/A2AObservation.js";
import { logLoopCatch } from "../loop/catchLogging.js";
import { assertSubagentDeadline, earliestSubagentDeadline, subagentDeadlineAbort, subagentTimeoutDeadline } from "./SubagentDeadline.js";
const OBSERVER_MAX_ACTIVITY_EVENTS = 64;
const OBSERVER_MAX_TEXT_CHARS = 12_000;
/**
 * Host-owned one-shot subagent consumer.
 *
 * It supplies the `agent` tool's fork contract without making a sidecar own
 * child session state. Named provider selection, child composition, sidechain
 * persistence and run disposal remain inside the host subagent composition.
 */
export function createOneShotSubagentPort(options) {
    return {
        createForkApi: (input) => createSubagentForkApi({ ...options, ...input }),
        consumeA2AObservation,
    };
}
/** Host-only finite consumption; remote observations never enter the report lifecycle. */
async function consumeA2AObservation(input) {
    let base = {
        remote: Object.freeze({ kind: "unavailable" }),
        contentView: Object.freeze({ kind: "unavailable", reason: "invalid_source" }),
        localRelease: Object.freeze({ ...input.localRelease }),
        observationPersistence: Object.freeze({ kind: "unknown", reason: "append_unconfirmed" }),
        usage: Object.freeze({ kind: "unavailable" }),
    };
    let captured;
    let logFields = {};
    const writer = input.writer;
    try {
        captured = structuredClone({ binding: input.binding, consumer: input.consumer,
            observationPersistence: input.observationPersistence });
        const consumer = captured.consumer;
        const consumerFields = ["kind", "sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"];
        if (Object.keys(consumer).length !== consumerFields.length || Object.keys(consumer).some(key => !consumerFields.includes(key))
            || consumer.kind !== "one-shot-subagent" || ![consumer.sessionId, consumer.turnId, consumer.subagentId,
            consumer.subagentSessionId, consumer.definitionId].every(value => typeof value === "string" && value.trim())
            || consumer.sessionId !== captured.binding.sessionId)
            throw new Error("Invalid A2A consumer identity");
        logFields = { sessionId: consumer.sessionId, turnId: consumer.turnId };
        base = { ...base, observationPersistence: captured.observationPersistence };
        if (captured.observationPersistence.kind === "unknown") {
            return Object.freeze({ ...base, contentView: Object.freeze({ kind: "unavailable", reason: "observation_unconfirmed" }),
                kind: "unknown", reason: "observation_unconfirmed" });
        }
        if (captured.observationPersistence.kind !== "confirmed")
            throw new Error("Invalid observation persistence");
        const facts = await loadA2AObservationFacts(writer, { binding: captured.binding, source: captured.observationPersistence.source });
        base = { ...base, remote: Object.freeze({ kind: "validated", facts }),
            contentView: readA2ATaskContent(facts, captured.observationPersistence.source) };
    }
    catch (cause) {
        logLoopCatch("one-shot-subagent:a2a-source", cause, "warn", logFields);
        return Object.freeze({ ...base, kind: "unknown", reason: "invalid_source" });
    }
    if (base.localRelease.kind !== "released") {
        return Object.freeze({ ...base, kind: "unknown", reason: "local_release_unknown" });
    }
    const remote = base.remote;
    if (remote.kind !== "validated")
        return Object.freeze({ ...base, kind: "unknown", reason: "invalid_source" });
    const current = remote.facts.facts.observation.current;
    if (current.kind === "unknown")
        return Object.freeze({ ...base, kind: "unknown", reason: "remote_unknown" });
    if (current.kind === "message")
        return Object.freeze({ ...base, kind: "message" });
    const state = current.state;
    switch (state) {
        case "TASK_STATE_SUBMITTED":
        case "TASK_STATE_WORKING":
        case "TASK_STATE_INPUT_REQUIRED":
        case "TASK_STATE_AUTH_REQUIRED":
            return Object.freeze({ ...base, kind: "waiting", state });
    }
    try {
        // Re-read the authoritative source inside the terminal owner before committing consumption.
        const consumption = await consumeA2ATerminal(writer, { binding: captured.binding, consumer: captured.consumer,
            source: captured.observationPersistence.source });
        return consumption.kind === "unknown"
            ? Object.freeze({ ...base, kind: "unknown", reason: consumption.reason })
            : Object.freeze({ ...base, kind: "terminal", state, consumption });
    }
    catch (cause) {
        logLoopCatch("one-shot-subagent:a2a-consume", cause, "warn", logFields);
        return Object.freeze({ ...base, kind: "unknown", reason: "append_unconfirmed" });
    }
}
function createSubagentForkApi(options) {
    const depth = options.config.subagentDepth ?? 0;
    const maxSubagentDepth = options.config.maxSubagentDepth ?? 1;
    const definitions = options.config.subagentDefinitions ?? SUBAGENT_DEFINITIONS;
    const api = {
        depth,
        maxSubagentDepth,
        listDefinitions: () => Object.values(definitions).map((definition) => ({
            id: definition.id,
            description: definition.description,
        })),
        isAllowedDefinition: (id) => definitions[id] !== undefined,
        isBackgroundDefinition: (id) => definitions[id]?.background === true,
        launchBackground: options.dependencies.backgroundSubagents
            ? async ({ definitionId, directive, subagentId, toolCallId, timeoutMs, operationDeadline }) => {
                const definition = definitions[definitionId];
                if (!definition?.background) {
                    throw new Error(`Subagent type ${definitionId} is not configured for background execution.`);
                }
                const deadline = earliestSubagentDeadline(options.operationDeadline, operationDeadline, subagentTimeoutDeadline(timeoutMs ?? DEFAULT_SUBAGENT_TIMEOUT_MS), subagentTimeoutDeadline(options.config.subagentTimeoutMs));
                assertSubagentDeadline(deadline);
                return options.dependencies.backgroundSubagents.launch({
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                    subagentType: definition.id,
                    run: async (abortSignal) => {
                        await api.fork({ definitionId, directive, subagentId, toolCallId, timeoutMs, abortSignal, operationDeadline: deadline });
                    },
                });
            }
            : undefined,
        fork: async (forkInput) => {
            const { definitionId, directive, subagentId, toolCallId, abortSignal, timeoutMs } = forkInput;
            const internalInput = forkInput;
            const definition = internalInput.definitionOverride ?? definitions[definitionId];
            if (!definition)
                throw new Error(`Unknown subagent type: ${definitionId}`);
            const observerDefinition = !internalInput.suppressAutoObserver && definition.observer
                ? definitions[definition.observer]
                : undefined;
            if (definition.observer && !internalInput.suppressAutoObserver && !observerDefinition) {
                throw new Error(`Observer definition ${definition.observer} for ${definition.id} is not configured.`);
            }
            if (observerDefinition && !options.dependencies.observerSubagents) {
                throw new Error(`Observer definition ${observerDefinition.id} requires a host observer-subagent launcher.`);
            }
            const observerActivity = [];
            const effectiveTimeoutMs = timeoutMs ?? DEFAULT_SUBAGENT_TIMEOUT_MS;
            const operationDeadline = earliestSubagentDeadline(options.operationDeadline, forkInput.operationDeadline, subagentTimeoutDeadline(effectiveTimeoutMs), subagentTimeoutDeadline(options.config.subagentTimeoutMs));
            assertSubagentDeadline(operationDeadline);
            const abort = subagentDeadlineAbort(abortSignal, operationDeadline);
            const subagentSessionId = `${options.config.cwd}::sub::${subagentId}`;
            const transcript = options.dependencies.subagentTranscript;
            let sidechain;
            let sidechainDisposed = false;
            let startedRecorded = false;
            let completionAttempted = false;
            let lifecycleStarted = false;
            let lifecycleStopped = false;
            let startedEventEmitted = false;
            let completedEventEmitted = false;
            const disposeSidechain = async () => {
                if (sidechainDisposed)
                    return;
                sidechainDisposed = true;
                await sidechain?.dispose?.();
            };
            try {
                sidechain = transcript?.subagentTranscriptResolver?.(subagentId, subagentSessionId);
                await transcript?.recordSubagentStarted?.({
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                    subagentType: definition.id,
                    toolCallId,
                    prompt: directive,
                    transcriptRelativePath: sidechain?.transcriptRelativePath ?? "",
                    subagentSessionId,
                });
                startedRecorded = true;
                await dispatchSubagentLifecycle(options, abortSignal, "SubagentStart", {
                    subagentId,
                    subagentType: definition.id,
                });
                lifecycleStarted = true;
                options.dependencies.eventEmitter?.({
                    type: "subagent_started",
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                    subagentType: definition.id,
                    toolCallId,
                });
                startedEventEmitted = true;
                assertSubagentDeadline(operationDeadline);
                if (abort.signal.aborted)
                    throw abort.signal.reason ?? new Error("Subagent aborted before execution.");
                const session = new SubAgentSession({
                    definition,
                    directive,
                    parentConfig: {
                        ...options.config,
                        subagentDepth: depth + 1,
                        isSubagent: true,
                    },
                    parentDependencies: options.dependencies,
                    parentFileState: options.parentFileState,
                    parentReadFileState: options.parentReadFileState,
                    parentWriteSnapshots: options.parentWriteSnapshots,
                    parentSessionId: options.sessionId,
                    parentTurnId: options.turnId,
                    workspaceId: options.workspaceId,
                    storageConfigVersion: options.storageConfigVersion,
                    invocationLogSink: options.invocationLogSink,
                    parentToolCallId: toolCallId,
                    subagentSessionId,
                    subagentId,
                    maxTurns: definition.maxTurns,
                    operationDeadline,
                    abortSignal: abort.signal,
                    ...(observerDefinition
                        ? {
                            onActivity: (event) => {
                                if (observerActivity.length < OBSERVER_MAX_ACTIVITY_EVENTS)
                                    observerActivity.push(event);
                            },
                        }
                        : {}),
                    sidechainTranscript: sidechain,
                });
                const report = await session.run();
                if (abort.timedOut()) {
                    throw new Error(`Subagent timed out after ${effectiveTimeoutMs}ms.`);
                }
                if (abortSignal?.aborted) {
                    throw new Error("Subagent aborted before completion.");
                }
                // A parent completion must never advertise a child whose selected
                // persistence backend has not finished its durable teardown.
                await disposeSidechain();
                completionAttempted = true;
                await transcript?.recordSubagentCompleted?.({
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                    subagentType: definition.id,
                    summary: report.markdown,
                    usage: report.usage,
                    turns: report.turns,
                    durationMs: report.durationMs,
                    errored: false,
                });
                await dispatchSubagentLifecycle(options, abortSignal, "SubagentStop", {
                    subagentId,
                    subagentType: definition.id,
                    success: true,
                });
                lifecycleStopped = true;
                options.dependencies.eventEmitter?.({
                    type: "subagent_completed",
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                    subagentType: definition.id,
                    success: true,
                    durationMs: report.durationMs,
                });
                completedEventEmitted = true;
                if (observerDefinition) {
                    await launchObserverSubagent({
                        options,
                        api,
                        definitions,
                        observedDefinition: definition,
                        observerDefinition,
                        observedSubagentId: subagentId,
                        activity: observerActivity,
                        directive,
                        observerMessage: definition.observerMessage,
                        timeoutMs,
                        operationDeadline,
                        outcome: { success: true, markdown: report.markdown },
                    });
                }
                return {
                    markdown: report.markdown,
                    usage: report.usage,
                    turns: report.turns,
                    durationMs: report.durationMs,
                    parsed: report.parsed,
                    subagentSessionId,
                    ...(sidechain?.transcriptRelativePath
                        ? { transcriptRelativePath: sidechain.transcriptRelativePath }
                        : {}),
                };
            }
            catch (error) {
                logLoopCatch("one-shot-subagent:run", error, "error", {
                    sessionId: options.sessionId,
                    turnId: options.turnId,
                    subagentId,
                });
                const timedOut = abort.timedOut();
                const aborted = Boolean(abortSignal?.aborted && !timedOut);
                let failure = timedOut
                    ? new Error(`Subagent timed out after ${effectiveTimeoutMs}ms.`)
                    : error;
                try {
                    await disposeSidechain();
                }
                catch (disposeError) {
                    logLoopCatch("one-shot-subagent:sidechain-dispose", disposeError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId });
                    failure = new AggregateError([failure, disposeError], "Subagent failed and its sidechain storage could not be disposed.");
                }
                // Storage or parent-start failures have no durable started fact, so
                // they must not leave behind an unmatched terminal record.
                if (startedRecorded && !completionAttempted) {
                    completionAttempted = true;
                    try {
                        await transcript?.recordSubagentCompleted?.({
                            sessionId: options.sessionId,
                            turnId: options.turnId,
                            subagentId,
                            subagentType: definition.id,
                            summary: failure instanceof Error ? failure.message : String(failure),
                            turns: 0,
                            durationMs: 0,
                            errored: true,
                        });
                    }
                    catch (completionError) {
                        logLoopCatch("one-shot-subagent:completion-record", completionError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId });
                        failure = new AggregateError([failure, completionError], "Subagent failed and its parent completion could not be recorded.");
                    }
                }
                if (lifecycleStarted && !lifecycleStopped) {
                    try {
                        await dispatchSubagentLifecycle(options, abortSignal, "SubagentStop", {
                            subagentId,
                            subagentType: definition.id,
                            success: false,
                        });
                        lifecycleStopped = true;
                    }
                    catch (lifecycleError) {
                        logLoopCatch("one-shot-subagent:stop-lifecycle", lifecycleError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId });
                        failure = new AggregateError([failure, lifecycleError], "Subagent failed and its stop lifecycle hook could not be dispatched.");
                    }
                }
                if (startedEventEmitted && !completedEventEmitted) {
                    try {
                        options.dependencies.eventEmitter?.({
                            type: "subagent_completed",
                            sessionId: options.sessionId,
                            turnId: options.turnId,
                            subagentId,
                            subagentType: definition.id,
                            success: false,
                            aborted,
                            durationMs: 0,
                        });
                        completedEventEmitted = true;
                    }
                    catch (eventError) {
                        logLoopCatch("one-shot-subagent:completion-event", eventError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId });
                        failure = new AggregateError([failure, eventError], "Subagent failed and its completion event could not be emitted.");
                    }
                }
                if (observerDefinition) {
                    try {
                        await launchObserverSubagent({
                            options,
                            api,
                            definitions,
                            observedDefinition: definition,
                            observerDefinition,
                            observedSubagentId: subagentId,
                            activity: observerActivity,
                            directive,
                            observerMessage: definition.observerMessage,
                            timeoutMs,
                            operationDeadline,
                            outcome: {
                                success: false,
                                error: failure instanceof Error ? failure.message : String(failure),
                            },
                        });
                    }
                    catch (observerError) {
                        logLoopCatch("one-shot-subagent:observer", observerError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId });
                        failure = new AggregateError([failure, observerError], "Subagent failed and its observer could not be launched.");
                    }
                }
                throw failure;
            }
            finally {
                abort.dispose();
            }
        },
    };
    return api;
}
async function launchObserverSubagent(input) {
    const launcher = input.options.dependencies.observerSubagents;
    if (!launcher) {
        throw new Error(`Observer definition ${input.observerDefinition.id} requires a host observer-subagent launcher.`);
    }
    const observerSubagentId = input.options.dependencies.uuid?.() ?? randomUUID();
    const observerDefinition = {
        ...input.observerDefinition,
        allowedTools: [],
        disallowedTools: [],
        isReadOnly: true,
        permissionMode: "plan",
        mcpServers: undefined,
        skills: undefined,
        memory: "disabled",
        initialPrompt: undefined,
        background: undefined,
        observer: undefined,
        observerMessage: undefined,
    };
    const digest = buildObserverActivityDigest({
        observedDefinition: input.observedDefinition,
        directive: input.directive,
        activity: input.activity,
        observerMessage: input.observerMessage,
        outcome: input.outcome,
    });
    await launcher.launch({
        sessionId: input.options.sessionId,
        turnId: input.options.turnId,
        observedSubagentId: input.observedSubagentId,
        observerSubagentId,
        observerSubagentType: observerDefinition.id,
        run: async (abortSignal) => {
            const startedAt = (input.options.dependencies.now?.() ?? new Date()).getTime();
            try {
                const report = await input.api.fork({
                    definitionId: observerDefinition.id,
                    directive: digest,
                    subagentId: observerSubagentId,
                    abortSignal,
                    timeoutMs: input.timeoutMs,
                    operationDeadline: input.operationDeadline,
                    suppressAutoObserver: true,
                    definitionOverride: observerDefinition,
                });
                input.options.dependencies.eventEmitter?.({
                    type: "observer_report",
                    sessionId: input.options.sessionId,
                    turnId: input.options.turnId,
                    observedSubagentId: input.observedSubagentId,
                    observedSubagentType: input.observedDefinition.id,
                    observerSubagentId,
                    observerSubagentType: observerDefinition.id,
                    success: true,
                    report: report.markdown,
                    durationMs: (input.options.dependencies.now?.() ?? new Date()).getTime() - startedAt,
                });
            }
            catch (error) {
                logLoopCatch("one-shot-subagent:observer-run", error, "warn", {
                    sessionId: input.options.sessionId,
                    turnId: input.options.turnId,
                    subagentId: observerSubagentId,
                });
                input.options.dependencies.eventEmitter?.({
                    type: "observer_report",
                    sessionId: input.options.sessionId,
                    turnId: input.options.turnId,
                    observedSubagentId: input.observedSubagentId,
                    observedSubagentType: input.observedDefinition.id,
                    observerSubagentId,
                    observerSubagentType: observerDefinition.id,
                    success: false,
                    error: error instanceof Error ? error.message : String(error),
                    durationMs: (input.options.dependencies.now?.() ?? new Date()).getTime() - startedAt,
                });
                throw error;
            }
        },
    });
}
function buildObserverActivityDigest(input) {
    const activity = input.activity
        .map(observerActivityLine)
        .filter((line) => line !== undefined);
    return truncateObserverText([
        "You are an observer. Do not execute the observed task or attempt to change its outcome.",
        "Review this read-only activity digest and produce a concise report of risks, failures, or notable findings.",
        "",
        `Observed agent: ${input.observedDefinition.id}`,
        `Observed directive: ${truncateObserverText(input.directive, 2_000)}`,
        "",
        "Activity:",
        ...(activity.length > 0 ? activity.map((line) => `- ${line}`) : ["- No observable model or tool activity was recorded."]),
        "",
        `Outcome: ${input.outcome.success ? "completed" : "failed"}`,
        ...(input.outcome.markdown ? ["Observed final report:", truncateObserverText(input.outcome.markdown, 4_000)] : []),
        ...(input.outcome.error ? [`Observed error: ${truncateObserverText(input.outcome.error, 1_000)}`] : []),
        ...(input.observerMessage?.trim() ? ["", input.observerMessage.trim()] : []),
    ].join("\n"), OBSERVER_MAX_TEXT_CHARS);
}
function observerActivityLine(event) {
    switch (event.type) {
        case "model_request_started":
            return `model request: ${event.provider}/${event.model}`;
        case "tool_calls_detected":
            return `tool calls: ${event.calls.map((call) => call.name).join(", ") || "none"}`;
        case "tool_result":
            return `tool result: ${event.result.toolName} (${event.result.type === "success" ? "success" : "error"})`;
        case "assistant_message":
            return "assistant response emitted";
        case "warning":
            return `warning: ${truncateObserverText(event.code, 120)}`;
        case "agent_status":
            return `agent status: ${truncateObserverText(event.event, 120)}`;
        default:
            return undefined;
    }
}
function truncateObserverText(value, maxChars) {
    const normalized = value.trim();
    if (normalized.length <= maxChars)
        return normalized;
    return `${normalized.slice(0, Math.max(0, maxChars - 72))}\n\n[observer digest truncated]`;
}
async function dispatchSubagentLifecycle(options, abortSignal, event, payload) {
    await options.dependencies.lifecycle?.dispatch({
        event,
        baseInput: {
            sessionId: options.sessionId,
            transcriptPath: "",
            cwd: options.config.cwd,
            permissionMode: options.config.permissionMode,
        },
        payload,
        matchQuery: event,
        signal: abortSignal,
        env: buildTurnEnvironment(options.config.env, options.config.cwd, options.sessionId, options.turnId),
    });
}
