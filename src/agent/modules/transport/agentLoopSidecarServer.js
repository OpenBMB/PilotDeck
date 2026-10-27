import { logCaughtError } from "../../../composition/catchLogging.js";
import { readPreparedUsageModes } from "./sidecarDefaultModuleDispatcher.js";
import { createInterface } from "node:readline";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";
import { ObservationBuffer } from "../../runtime/observation/ObservationBuffer.js";
import { ModuleOperationHost } from "./moduleRuntime.js";
import { SidecarStreamReplayStore } from "./streamReplayStore.js";
import { isAgentLoopResultUnknownError } from "./operationLedger.js";
import { MODULE_PROTOCOL_VERSION, validateModuleMessage, } from "../protocol.js";
/**
 * JSON-lines server for a host-owned AgentLoop.
 *
 * The server intentionally has no process, HTTP, or provider knowledge. A host
 * supplies an execution factory and handles model/capability calls on the same
 * bidirectional stream.
 */
export class AgentLoopSidecarServer {
    factory;
    options;
    moduleId;
    moduleInstanceId;
    connectionGeneration;
    uuid;
    pendingCalls = new Map();
    completedToolCalls = new Map();
    moduleFailures = new Map();
    abortControllers = new Map();
    operations = new ModuleOperationHost();
    requestOperations = new Map();
    activeExecutions = new Set();
    replayStore;
    streamConnections = new Map();
    streamDeliveryChains = new Map();
    observationReplays = new Map();
    disconnectedStreams = new Map();
    terminalTimers = new Map();
    connections = new Set();
    closing;
    constructor(factory, options = {}) {
        this.factory = factory;
        this.options = options;
        if (options.disconnectGraceMs !== undefined
            && (!Number.isSafeInteger(options.disconnectGraceMs) || options.disconnectGraceMs <= 0)) {
            throw new Error("disconnectGraceMs must be a positive safe integer.");
        }
        for (const [name, value] of [["terminalRetentionMs", options.terminalRetentionMs], ["maxOperations", options.maxOperations]]) {
            if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0 || value > 2_147_483_647)) {
                throw new Error(`${name} must be a positive integer at most 2147483647.`);
            }
        }
        this.uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
        this.moduleId = options.moduleId ?? "pilotdeck-agent-loop";
        // A stream can resume only inside the same sidecar process. The default
        // identity must therefore change for every server instance, while an
        // explicit deployment identity remains available for controlled hosts.
        this.moduleInstanceId = options.moduleInstanceId ?? `${this.moduleId}-instance-${this.uuid()}`;
        this.connectionGeneration = `${this.moduleInstanceId}-${this.uuid()}`;
        this.replayStore = options.replayStore ?? new SidecarStreamReplayStore();
    }
    async serve(input = process.stdin, output = process.stdout) {
        if (this.closing)
            throw new Error("AgentLoop sidecar server is closed.");
        const connection = this.openConnection(output);
        const lines = createInterface({ input, crlfDelay: Infinity });
        const closeConnection = () => {
            connection.closed = true;
            this.detachConnection(connection);
            lines.close();
        };
        this.connections.add(closeConnection);
        try {
            for await (const line of lines) {
                if (!line.trim())
                    continue;
                let value;
                try {
                    value = JSON.parse(line);
                }
                catch (caughtError) {
                    logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.serve:143", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                    await this.send(connection, {
                        kind: "error",
                        messageId: this.nextId("parse"),
                        code: "INVALID_JSON",
                        message: "Module message is not valid JSON.",
                        retryability: "unsafe",
                    });
                    continue;
                }
                const validation = validateModuleMessage(value);
                if (!validation.ok) {
                    await this.send(connection, {
                        kind: "error",
                        messageId: this.nextId("validation"),
                        code: validation.code,
                        message: validation.message,
                        retryability: "unsafe",
                    });
                    continue;
                }
                const message = value;
                if (message.kind === "response") {
                    const pending = this.pendingCalls.get(message.inReplyTo);
                    if (pending && this.streamConnections.get(pending.streamId) === connection) {
                        this.pendingCalls.delete(message.inReplyTo);
                        pending.resolve(message);
                    }
                    continue;
                }
                if (message.kind !== "request")
                    continue;
                if (message.method === "hello") {
                    connection.handshakePhase = "hello";
                    const hostModes = readPreparedUsageModes(message.payload.preparedUsageModes);
                    connection.preparedUsageModes = readPreparedUsageModes(this.capabilities().preparedUsageModes).filter(mode => hostModes.includes(mode));
                    connection.observation = message.payload.runtimeObservation === 1 && this.capabilities().runtimeObservation === 1;
                    await this.send(connection, this.handshake(connection, message.messageId, "hello"));
                }
                else if (message.method === "capabilities") {
                    if (connection.handshakePhase === "initial") {
                        await this.send(connection, controlFailure(message.messageId, "HANDSHAKE_REQUIRED", this.nextId("handshake")));
                        continue;
                    }
                    await this.send(connection, {
                        ...this.handshake(connection, message.messageId, "capabilities"),
                        payload: this.capabilities(),
                    });
                    connection.handshakePhase = "ready";
                }
                else if (message.method === "execute") {
                    if (connection.handshakePhase !== "ready") {
                        await this.send(connection, { ...controlFailure(message.messageId, "HANDSHAKE_REQUIRED", this.nextId("handshake")), requestId: message.requestId });
                        continue;
                    }
                    const execution = this.handleExecute(message, connection);
                    this.activeExecutions.add(execution);
                    void execution.then(() => this.activeExecutions.delete(execution), (caughtError) => { logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.serve:187", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return this.activeExecutions.delete(execution); });
                }
                else if (message.method === "module_call") {
                    // module_call is sidecar-originated; receiving one is a protocol error.
                    await this.send(connection, {
                        kind: "response",
                        messageId: this.nextId("module-call"),
                        inReplyTo: message.messageId,
                        requestId: message.requestId,
                        ok: false,
                        final: true,
                        outcome: "failed",
                        code: "UNEXPECTED_MODULE_CALL",
                    });
                }
                else if (message.method === "cancel") {
                    const active = this.abortControllers.get(message.operationId);
                    const identityMatches = Boolean(active
                        && active.runId === message.runId
                        && (message.requestId === undefined || active.requestId === message.requestId));
                    if (identityMatches) {
                        this.operations.requestCancel(message.operationId);
                        if (message.reason === `timeout:${message.runId}`) {
                            active.deadlineExceeded = true;
                        }
                        active.controller.abort(message.reason);
                    }
                    await this.send(connection, {
                        kind: "response",
                        messageId: this.nextId("cancel"),
                        inReplyTo: message.messageId,
                        requestId: message.requestId,
                        ok: identityMatches,
                        ...(identityMatches
                            ? { payload: { operationId: message.operationId, cancelled: true } }
                            : { code: active ? "OPERATION_IDENTITY_MISMATCH" : "UNKNOWN_OPERATION" }),
                    });
                }
                else if (message.method === "status") {
                    await this.send(connection, this.status(message));
                }
                else if (message.method === "resume") {
                    await this.resume(connection, message);
                }
                else if (message.method === "ack") {
                    await this.acknowledge(connection, message);
                }
            }
        }
        finally {
            closeConnection();
            this.connections.delete(closeConnection);
        }
        await Promise.all([...this.activeExecutions]);
    }
    close() {
        if (this.closing)
            return this.closing;
        this.closing = Promise.resolve().then(async () => {
            for (const closeConnection of this.connections)
                closeConnection();
            for (const timer of this.disconnectedStreams.values())
                clearTimeout(timer);
            this.disconnectedStreams.clear();
            for (const streamId of new Set([...this.pendingCalls.values()].map(pending => pending.streamId)))
                this.rejectUnconfirmedCalls(streamId);
            for (const active of this.abortControllers.values())
                active.controller.abort("sidecar_server_closed");
            await Promise.allSettled([...this.activeExecutions]).then((results) => { for (const result of results)
                if (result.status === "rejected")
                    logCaughtError("agent/modules/transport/agentLoopSidecarServer.ts.settle:247", result.reason); return results; });
            for (const timer of this.terminalTimers.values())
                clearTimeout(timer);
            this.terminalTimers.clear();
            this.operations.clear();
            this.requestOperations.clear();
            this.streamConnections.clear();
            this.streamDeliveryChains.clear();
            this.observationReplays.clear();
            this.replayStore.clear();
        });
        return this.closing;
    }
    async handleExecute(request, connection) {
        if (this.closing)
            throw new Error("AgentLoop sidecar server is closed.");
        const hostModel = request.payload.hostModules?.model;
        const modes = readPreparedUsageModes(hostModel?.preparedUsageModes);
        if (modes.some(mode => !connection.preparedUsageModes?.includes(mode))
            || (hostModel?.usageMode !== undefined && !readPreparedUsageModes(this.capabilities().preparedUsageModes).includes(hostModel.usageMode))) {
            await this.send(connection, { kind: "response", messageId: this.nextId("usage-rejected"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: false, code: "UNNEGOTIATED_MODEL_USAGE_MODE" });
            return;
        }
        const retired = this.operations.retiredIdentity(request.operationId);
        const requestOperation = this.requestOperations.get(request.requestId);
        if (retired || this.operations.hasRetiredRequest(request.requestId)
            || (requestOperation && requestOperation !== request.operationId)
            || (!this.operations.status(request.operationId) && this.operations.size >= (this.options.maxOperations ?? 4_096))) {
            await this.send(connection, {
                kind: "response", messageId: this.nextId("execute-rejected"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: false,
                code: retired ? (retired.runId === request.runId ? "OPERATION_EXPIRED" : "OPERATION_IDENTITY_MISMATCH")
                    : this.operations.hasRetiredRequest(request.requestId) ? "REQUEST_EXPIRED"
                        : requestOperation ? "OPERATION_IDENTITY_MISMATCH" : "OPERATION_CAPACITY_EXCEEDED",
            });
            return;
        }
        const existing = this.operations.status(request.operationId);
        if (existing) {
            await this.send(connection, {
                kind: "response", messageId: this.nextId("execute-rejected"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: false,
                code: existing.runId !== request.runId ? "OPERATION_IDENTITY_MISMATCH"
                    : this.abortControllers.has(request.operationId) ? "OPERATION_ALREADY_ACTIVE" : "OPERATION_ALREADY_EXISTS",
                payload: existing,
            });
            return;
        }
        this.operations.accept(request);
        this.requestOperations.set(request.requestId, request.operationId);
        const deadlineAt = earliestDeadline(request.operationDeadline, request.attemptDeadline);
        if (deadlineAt !== undefined && deadlineAt <= Date.now()) {
            this.operations.expire(request.operationId, request.requestId);
            this.retainTerminal(request.operationId);
            await this.send(connection, {
                kind: "response",
                messageId: this.nextId("deadline"),
                inReplyTo: request.messageId,
                requestId: request.requestId,
                ok: false,
                final: true,
                outcome: "failed",
                code: "DEADLINE_EXCEEDED",
            });
            return;
        }
        const controller = new AbortController();
        const activeExecution = {
            runId: request.runId,
            requestId: request.requestId,
            controller,
            deadlineExceeded: false,
        };
        this.abortControllers.set(request.operationId, activeExecution);
        let deadlineTimer;
        if (deadlineAt !== undefined) {
            const abortForDeadline = () => {
                activeExecution.deadlineExceeded = true;
                controller.abort({ code: "DEADLINE_EXCEEDED", message: "Module execution deadline exceeded." });
            };
            if (deadlineAt <= Date.now())
                abortForDeadline();
            else
                deadlineTimer = setTimeout(abortForDeadline, Math.min(2_147_483_647, deadlineAt - Date.now()));
        }
        const streamId = this.nextId("stream");
        activeExecution.streamId = streamId;
        let sequence = 0;
        let finalSent = false;
        const buffer = connection.observation ? new ObservationBuffer() : undefined;
        if (buffer) {
            if (this.observationReplays.size >= 64) {
                const oldest = [...this.observationReplays].find(([, value]) => value.ended)?.[0]
                    ?? this.observationReplays.keys().next().value;
                if (oldest)
                    this.observationReplays.delete(oldest);
            }
            this.observationReplays.set(streamId, { request, buffer, ended: false });
        }
        let scheduled;
        let sentSequence = 0;
        let observationEnded = false;
        const observation = buffer ? new RuntimeObservation({ ...request.runtimeCorrelation,
            sessionId: request.sessionId, turnId: request.turnId, runId: request.runId, operationId: request.operationId,
        }, { emit: record => {
                buffer.emit(record);
                if (!scheduled)
                    scheduled = setImmediate(() => { scheduled = undefined; publishObservations(); });
            } }).child({ requestId: request.requestId, requestDomain: "module" }) : undefined;
        const publishObservations = (ended = false) => {
            if (!buffer)
                return;
            if (ended && !observationEnded) {
                observationEnded = true;
                observation?.record("lifecycle", "producer.ended", { droppedRecords: observation.droppedRecords });
            }
            const retained = this.observationReplays.get(streamId);
            if (retained)
                retained.ended = observationEnded;
            const target = this.streamConnections.get(streamId);
            if (!target?.observation || target.output.destroyed || target.output.writableNeedDrain || target.output.writableLength > 0)
                return;
            const snapshot = buffer.snapshot();
            const records = snapshot.records.filter(record => record.producerSequence > sentSequence);
            if (!records.length && !ended)
                return;
            // Optional records never join the business write chain. Congestion leaves them in bounded replay.
            try {
                target.output.write(`${JSON.stringify({ kind: "observation", schemaVersion: 1, runId: request.runId,
                    operationId: request.operationId, ...snapshot, records, ended: observationEnded })}\n`, () => { });
                sentSequence = records.at(-1)?.producerSequence ?? sentSequence;
            }
            catch (caughtError) {
                logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.handleExecute.publishObservations:359", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: request?.sessionId, turnId: request?.turnId, runId: request?.runId, operationId: request?.operationId, requestId: request?.requestId, messageId: request?.messageId })); /* The collector detects missing producer ranges and end markers. */
            }
        };
        observation?.record("lifecycle", "producer.started");
        try {
            this.replayStore.start(streamId, connection.binding);
            this.streamConnections.set(streamId, connection);
            await this.send(connection, {
                kind: "response", messageId: this.nextId("accepted"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: true, streamId, cursor: 0,
            });
            const execution = await this.factory({
                request,
                abortSignal: controller.signal,
                abortExecution: (reason) => controller.abort(reason),
                callModule: (call) => this.callModule(streamId, call, controller.signal),
            });
            if (observation)
                execution.input = { ...execution.input, host: { ...execution.input.host, observation } };
            const iterator = execution.loop.run(execution.input);
            let next = await iterator.next();
            while (!next.done) {
                const event = next.value;
                await this.publishStreamEvent(streamId, {
                    kind: "event",
                    messageId: this.nextId("event"),
                    eventType: `agent.${event.type}`,
                    streamId,
                    sequence: sequence++,
                    runId: request.runId,
                    operationId: request.operationId,
                    requestId: request.requestId,
                    final: false,
                    payload: event,
                });
                next = await iterator.next();
            }
            const result = next.value;
            await execution.flush?.();
            publishObservations(true);
            if (activeExecution.deadlineExceeded) {
                await this.sendDeadlineUnknown(request, streamId, sequence++);
                finalSent = true;
                return;
            }
            const outcome = moduleOutcomeFromAgentResult(result.result);
            const moduleFailure = this.moduleFailures.get(request.operationId);
            // Preserve a host module's structured failure as diagnostic terminal
            // payload. The AgentLoop result remains the terminal classification;
            // host-owned adapters may use this source detail for their own mapping.
            const terminalModuleFailure = result.result.type === "error" ? moduleFailure : undefined;
            const terminalError = activeExecution.deadlineExceeded
                ? { code: "DEADLINE_EXCEEDED", message: "Module execution deadline exceeded." }
                : result.result.type === "max_turns"
                    ? result.result.errors?.[0] ?? {
                        code: "agent_max_turns_reached",
                        message: "AgentLoop maximum turn limit reached.",
                    }
                    : result.result.type === "error"
                        ? result.result.errors?.[0] ?? moduleFailure
                        : undefined;
            this.operations.recordFinal(request.operationId, request.requestId, outcome);
            await this.publishStreamEvent(streamId, {
                kind: "event",
                messageId: this.nextId("final"),
                eventType: `agent.execute.${outcome}`,
                streamId,
                sequence: sequence++,
                runId: request.runId,
                operationId: request.operationId,
                requestId: request.requestId,
                final: true,
                outcome,
                ...(terminalError
                    ? {
                        ...(typeof terminalError.code === "string" ? { code: terminalError.code } : {}),
                        error: terminalError,
                    }
                    : {}),
                payload: {
                    result: result.result,
                    messages: result.messages,
                    ...(result.result.type === "success" && result.pluginStateCandidate !== undefined
                        ? { pluginStateCandidate: structuredClone(result.pluginStateCandidate) } : {}),
                    ...(terminalModuleFailure ? { moduleFailure: terminalModuleFailure } : {}),
                    // Test/integration runners may implement only the public run surface.
                    // Seed state is an optional checkpoint projection, never a reason to
                    // rewrite an otherwise valid execution terminal as failed.
                    ...snapshotVolatileState(execution.loop),
                },
            });
            finalSent = true;
        }
        catch (error) {
            logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.handleExecute:447", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: request?.sessionId, turnId: request?.turnId, runId: request?.runId, operationId: request?.operationId, requestId: request?.requestId, messageId: request?.messageId }));
            publishObservations(true);
            if (activeExecution.deadlineExceeded) {
                await this.sendDeadlineUnknown(request, streamId, sequence++);
                finalSent = true;
                return;
            }
            if (isResultUnknownExecutionError(error)) {
                await this.sendResultUnknown(request, streamId, sequence++, serializeExecutionError(error));
                finalSent = true;
                return;
            }
            const outcome = controller.signal.aborted ? "cancelled" : "failed";
            const serialized = serializeExecutionError(error);
            this.operations.recordFinal(request.operationId, request.requestId, outcome);
            await this.publishStreamEvent(streamId, {
                kind: "event",
                messageId: this.nextId("failed"),
                eventType: `agent.execute.${outcome}`,
                streamId,
                sequence: sequence++,
                runId: request.runId,
                operationId: request.operationId,
                requestId: request.requestId,
                final: true,
                outcome,
                ...(typeof serialized.code === "string" ? { code: serialized.code } : {}),
                error: serialized,
                payload: { error: serialized },
            });
            finalSent = true;
        }
        finally {
            for (const [messageId, pending] of this.pendingCalls) {
                if (pending.streamId === streamId) {
                    this.pendingCalls.delete(messageId);
                    pending.reject(new SidecarAbortError());
                }
            }
            this.completedToolCalls.delete(streamId);
            if (scheduled)
                clearImmediate(scheduled);
            if (deadlineTimer !== undefined)
                clearTimeout(deadlineTimer);
            try {
                if (!finalSent) {
                    this.operations.recordFinal(request.operationId, request.requestId, "result_unknown");
                    await this.publishStreamEvent(streamId, {
                        kind: "event",
                        messageId: this.nextId("unknown"),
                        eventType: "agent.execute.unknown",
                        streamId,
                        sequence: sequence++,
                        runId: request.runId,
                        operationId: request.operationId,
                        requestId: request.requestId,
                        final: true,
                        outcome: "result_unknown",
                        payload: {},
                    });
                }
            }
            finally {
                if (this.abortControllers.get(request.operationId)?.controller === controller) {
                    this.abortControllers.delete(request.operationId);
                    this.moduleFailures.delete(request.operationId);
                }
                const disconnectedTimer = this.disconnectedStreams.get(streamId);
                if (disconnectedTimer)
                    clearTimeout(disconnectedTimer);
                this.disconnectedStreams.delete(streamId);
                this.retainTerminal(request.operationId, streamId);
                if (this.observationReplays.size > 64) {
                    const oldest = [...this.observationReplays].find(([, value]) => value.ended);
                    if (oldest)
                        this.observationReplays.delete(oldest[0]);
                }
            }
        }
    }
    retainTerminal(operationId, streamId) {
        const expire = () => {
            this.terminalTimers.delete(operationId);
            for (const [requestId, current] of this.requestOperations) {
                if (current === operationId)
                    this.requestOperations.delete(requestId);
            }
            if (streamId) {
                this.streamConnections.delete(streamId);
                this.streamDeliveryChains.delete(streamId);
                this.observationReplays.delete(streamId);
                this.replayStore.remove(streamId);
            }
            this.operations.retire(operationId);
        };
        const timer = setTimeout(expire, this.options.terminalRetentionMs ?? 30_000);
        timer.unref();
        this.terminalTimers.set(operationId, timer);
    }
    sendDeadlineUnknown(request, streamId, sequence) {
        return this.sendResultUnknown(request, streamId, sequence, {
            code: "DEADLINE_EXCEEDED",
            message: "Module execution deadline exceeded.",
        });
    }
    sendResultUnknown(request, streamId, sequence, error) {
        this.operations.recordFinal(request.operationId, request.requestId, "result_unknown");
        return this.publishStreamEvent(streamId, {
            kind: "event",
            messageId: this.nextId("result-unknown"),
            eventType: "agent.execute.result_unknown",
            streamId,
            sequence,
            runId: request.runId,
            operationId: request.operationId,
            requestId: request.requestId,
            final: true,
            outcome: "result_unknown",
            ...(typeof error.code === "string" ? { code: error.code } : {}),
            error,
            payload: {},
        });
    }
    async callModule(streamId, call, abortSignal) {
        const operation = call.payload.operation;
        const toolExecution = call.module === "capability" && (operation === "execute_batch" || operation === "execute" || operation === undefined);
        const resultPersistence = this.isCompletedToolPersistence(streamId, call);
        if (!resultPersistence)
            abortSignal?.throwIfAborted();
        const drainOnCancel = toolExecution || resultPersistence;
        const messageId = this.nextId("module-call");
        const { recordFailure = true, abortSignal: _abortSignal, ...wireCall } = call;
        const request = {
            kind: "request",
            messageId,
            method: "module_call",
            ...wireCall,
        };
        let removeAbortListener = () => { };
        const response = new Promise((resolve, reject) => {
            const finish = (settle) => {
                removeAbortListener();
                settle();
            };
            const entry = { streamId, request, drainOnCancel,
                resolve: (value) => finish(() => resolve(value)),
                reject: (error) => finish(() => reject(error)),
            };
            this.pendingCalls.set(messageId, entry);
            const onAbort = () => {
                if (!drainOnCancel && this.pendingCalls.delete(messageId))
                    entry.reject(new SidecarAbortError());
            };
            removeAbortListener = () => abortSignal?.removeEventListener("abort", onAbort);
            abortSignal?.addEventListener("abort", onAbort, { once: true });
        });
        // Observe a rejected reply even while a transport write is pending.
        void response.catch((caughtError) => { logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.callModule:603", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ messageId: messageId, runId: call?.runId, operationId: call?.operationId, requestId: call?.requestId })); });
        try {
            await this.sendForStream(streamId, request);
        }
        catch (caughtError) {
            logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.callModule:606", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ messageId: messageId, runId: call?.runId, operationId: call?.operationId, requestId: call?.requestId }));
            // Keep the request pending. A reconnectable transport can rebind the
            // stream and receive this exact request again; failing the loop here
            // would turn an otherwise recoverable host reply into a second terminal.
            if (drainOnCancel && (!this.supportsStreamResume() || this.closing))
                this.rejectUnconfirmedCalls(streamId);
        }
        const result = await response;
        if (toolExecution && result.ok) {
            const results = operation === "execute_batch" ? result.payload?.results : [result.payload];
            if (Array.isArray(results)) {
                const completed = this.completedToolCalls.get(streamId) ?? new Set();
                for (const value of results) {
                    if (value && typeof value === "object" && typeof value.toolCallId === "string")
                        completed.add(value.toolCallId);
                }
                this.completedToolCalls.set(streamId, completed);
            }
        }
        if (isExplicitResultUnknownResponse(result)) {
            throw resultUnknownModuleCallError(result);
        }
        if (resultPersistence && !result.ok)
            throw resultUnknownModuleCallError(result);
        if (call.module === "capability" && isExplicitTerminalFailureResponse(result)) {
            throw terminalModuleCallError(result);
        }
        if (recordFailure && call.operationId) {
            if (!result.ok) {
                this.moduleFailures.set(call.operationId, {
                    ...(result.code ? { code: result.code } : {}),
                    message: String(result.error?.message ?? result.code ?? "Module call failed."),
                });
            }
            else {
                // A later successful attempt recovers a previous provider failure in
                // the same operation. Do not leak the stale failure into the final
                // AgentLoop outcome after a prepared-request retry succeeds.
                this.moduleFailures.delete(call.operationId);
            }
        }
        return result;
    }
    isCompletedToolPersistence(streamId, call) {
        if (call.module !== "turn" || call.payload.operation !== "persist_message")
            return false;
        const completed = this.completedToolCalls.get(streamId);
        const message = call.payload.message;
        if (!completed?.size || message?.role !== "user" || !Array.isArray(message.content) || !message.content.length)
            return false;
        // Only the original returned tool facts and their supplemental projection
        // may cross cancellation. This does not admit new user/model/tool work.
        return message.content.every(block => block?.type === "tool_result" && completed.has(block.toolCallId))
            || (message.metadata?.purpose === "tool_result_supplemental" && typeof message.metadata.toolCallId === "string"
                && completed.has(message.metadata.toolCallId));
    }
    handshake(connection, inReplyTo, method) {
        return {
            kind: "response",
            messageId: this.nextId(method),
            inReplyTo,
            ok: true,
            protocolVersion: MODULE_PROTOCOL_VERSION,
            moduleId: this.moduleId,
            moduleInstanceId: this.moduleInstanceId,
            connectionGeneration: connection.binding.connectionGeneration,
            capabilitiesVersion: this.capabilities().capabilitiesVersion,
            payload: {},
        };
    }
    status(request) {
        const operationId = this.requestOperations.get(request.requestId);
        const snapshot = operationId ? this.operations.status(operationId) : undefined;
        return {
            kind: "response",
            messageId: this.nextId("status"),
            inReplyTo: request.messageId,
            requestId: request.requestId,
            ok: snapshot !== undefined,
            ...(snapshot
                ? { payload: snapshot }
                : { code: this.operations.hasRetiredRequest(request.requestId) ? "REQUEST_EXPIRED" : "UNKNOWN_REQUEST" }),
        };
    }
    async resume(connection, request) {
        if (!this.supportsStreamResume()) {
            await this.send(connection, controlFailure(request.messageId, "RESUME_UNSUPPORTED", this.nextId("resume")));
            return;
        }
        const replay = this.replayStore.resume(request);
        if (!replay.ok) {
            await this.send(connection, controlFailure(request.messageId, replay.code, this.nextId("resume")));
            return;
        }
        this.replayStore.rebind(request.streamId, connection.binding);
        const disconnectedTimer = this.disconnectedStreams.get(request.streamId);
        if (disconnectedTimer)
            clearTimeout(disconnectedTimer);
        this.disconnectedStreams.delete(request.streamId);
        this.streamConnections.set(request.streamId, connection);
        const pendingRequests = [...this.pendingCalls.values()]
            .filter((pending) => pending.streamId === request.streamId)
            .map((pending) => pending.request);
        await this.enqueueStreamDelivery(request.streamId, connection, [
            {
                kind: "response",
                messageId: this.nextId("resume"),
                inReplyTo: request.messageId,
                ok: true,
                streamId: request.streamId,
                replayedThroughSequence: replay.replayedThroughSequence,
            },
            ...(connection.observation && this.observationReplays.has(request.streamId) ? [this.observationReplay(request.streamId)] : []),
            ...replay.events,
            ...pendingRequests,
        ]);
    }
    observationReplay(streamId) {
        const replay = this.observationReplays.get(streamId);
        return { kind: "observation", schemaVersion: 1, runId: replay.request.runId, operationId: replay.request.operationId,
            ...replay.buffer.snapshot(), ended: replay.ended };
    }
    async acknowledge(connection, request) {
        if (!this.supportsStreamResume()) {
            await this.send(connection, controlFailure(request.messageId, "ACK_UNSUPPORTED", this.nextId("ack")));
            return;
        }
        const acknowledged = this.replayStore.acknowledge(request);
        await this.send(connection, acknowledged.ok
            ? {
                kind: "response",
                messageId: this.nextId("ack"),
                inReplyTo: request.messageId,
                ok: true,
            }
            : controlFailure(request.messageId, acknowledged.code, this.nextId("ack")));
    }
    async publishStreamEvent(streamId, event) {
        this.replayStore.append(event);
        const connection = this.streamConnections.get(streamId);
        if (!connection || connection.closed)
            return;
        try {
            await this.sendForStream(streamId, event);
        }
        catch (caughtError) {
            logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.publishStreamEvent:735", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: event?.runId, operationId: event?.operationId, requestId: event?.requestId, messageId: event?.messageId }));
            // The event remains in the live replay store. A reconnectable transport
            // may bind a new connection; no durable state is inferred here.
            if (this.streamConnections.get(streamId) === connection)
                this.detachConnection(connection);
        }
    }
    async sendForStream(streamId, message) {
        const connection = this.streamConnections.get(streamId);
        if (!connection || connection.closed)
            throw new Error("Sidecar stream has no active transport connection.");
        await this.enqueueStreamDelivery(streamId, connection, [message]);
    }
    async enqueueStreamDelivery(streamId, connection, messages) {
        const previous = this.streamDeliveryChains.get(streamId) ?? Promise.resolve();
        const next = previous.catch((caughtError) => { logCaughtError("agent/modules/transport/agentLoopSidecarServer.AgentLoopSidecarServer.enqueueStreamDelivery.next:754", caughtError, "debug", {}); return undefined; }).then(async () => {
            for (const message of messages)
                await this.send(connection, message);
        });
        this.streamDeliveryChains.set(streamId, next);
        try {
            await next;
        }
        finally {
            if (this.streamDeliveryChains.get(streamId) === next) {
                this.streamDeliveryChains.delete(streamId);
            }
        }
    }
    detachConnection(connection) {
        for (const [streamId, current] of this.streamConnections) {
            if (current !== connection)
                continue;
            this.streamConnections.delete(streamId);
            if (!this.supportsStreamResume() || this.closing)
                this.rejectUnconfirmedCalls(streamId);
            const active = [...this.abortControllers.values()].find((execution) => execution.streamId === streamId);
            if (!active)
                continue;
            if (!this.supportsStreamResume() || this.closing)
                active.controller.abort("sidecar_transport_closed");
            else if (this.options.disconnectGraceMs !== undefined && !this.disconnectedStreams.has(streamId)) {
                const timer = setTimeout(() => {
                    this.disconnectedStreams.delete(streamId);
                    this.rejectUnconfirmedCalls(streamId);
                    active.controller.abort("sidecar_resume_expired");
                }, Math.min(2_147_483_647, this.options.disconnectGraceMs));
                timer.unref();
                this.disconnectedStreams.set(streamId, timer);
            }
        }
    }
    rejectUnconfirmedCalls(streamId) {
        for (const [messageId, pending] of this.pendingCalls) {
            if (pending.streamId !== streamId || !pending.drainOnCancel)
                continue;
            this.pendingCalls.delete(messageId);
            pending.reject(Object.assign(new Error("Transport disconnected before the admitted host call was confirmed."), { code: "RESULT_UNKNOWN" }));
        }
    }
    openConnection(output) {
        return {
            handshakePhase: "initial",
            binding: {
                moduleInstanceId: this.moduleInstanceId,
                connectionGeneration: `${this.connectionGeneration}-${this.uuid()}`,
            },
            output,
            writeChain: Promise.resolve(),
            closed: false,
        };
    }
    capabilities() {
        return this.options.capabilities ?? defaultCapabilities();
    }
    supportsStreamResume() {
        const capabilities = this.capabilities();
        const execute = capabilities.methods.find((method) => method.name === "execute");
        return execute?.resumeSupport === "streaming"
            && capabilities.methods.some((method) => method.name === "resume" && method.enabled !== false)
            && capabilities.methods.some((method) => method.name === "ack" && method.enabled !== false);
    }
    async send(connection, message) {
        const line = `${JSON.stringify(message)}\n`;
        connection.writeChain = connection.writeChain.then(() => writeSidecarLine(connection.output, line));
        return connection.writeChain;
    }
    nextId(prefix) {
        return `${prefix}-${this.uuid()}`;
    }
}
/**
 * A TCP peer can disappear after accepting a write into its local buffer but
 * before Node invokes the write callback. Treat `error` and `close` as the
 * same failed delivery so a live stream can be rebound and replayed instead
 * of leaving its execution suspended on the retired connection.
 */
function writeSidecarLine(output, line) {
    if (output.destroyed || output.writableEnded) {
        return Promise.reject(new Error("Sidecar transport output is already closed."));
    }
    return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (error) => {
            if (settled)
                return;
            settled = true;
            output.removeListener("error", onError);
            output.removeListener("close", onClose);
            if (error)
                reject(error);
            else
                resolve();
        };
        const onError = (error) => finish(error);
        const onClose = () => finish(new Error("Sidecar transport output closed while writing."));
        output.once("error", onError);
        output.once("close", onClose);
        try {
            output.write(line, (error) => finish(error));
        }
        catch (error) {
            logCaughtError("agent/modules/transport/agentLoopSidecarServer.writeSidecarLine:846", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            finish(error instanceof Error ? error : new Error(String(error)));
        }
    });
}
function snapshotVolatileState(loop) {
    return typeof loop.snapshotPluginState === "function" ? { pluginState: loop.snapshotPluginState() } : {};
}
function earliestDeadline(...values) {
    const deadlines = values
        .map((value) => value ? Date.parse(value) : Number.NaN)
        .filter((value) => Number.isFinite(value));
    return deadlines.length > 0 ? Math.min(...deadlines) : undefined;
}
function serializeExecutionError(error) {
    if (error && typeof error === "object") {
        const record = error;
        return {
            ...(typeof record.code === "string" ? { code: record.code } : {}),
            message: typeof record.message === "string" ? record.message : String(error),
            ...(Array.isArray(record.errors) ? { errors: record.errors } : {}),
        };
    }
    return { message: error instanceof Error ? error.message : String(error) };
}
function isResultUnknownExecutionError(error) {
    return isAgentLoopResultUnknownError(error)
        || Boolean(error && typeof error === "object" && error.code === "RESULT_UNKNOWN");
}
function resultUnknownModuleCallError(response) {
    return Object.assign(new Error(String(response.error?.message ?? "Host capability execution outcome is unknown.")), { code: "RESULT_UNKNOWN" });
}
function terminalModuleCallError(response) {
    return Object.assign(new Error(String(response.error?.message ?? "Host module execution failed.")), {
        ...(typeof response.code === "string" ? { code: response.code } : {}),
        terminal: true,
    });
}
function isExplicitResultUnknownResponse(response) {
    return response.ok === false
        && response.outcome === "result_unknown"
        && response.code === "RESULT_UNKNOWN";
}
function isExplicitTerminalFailureResponse(response) {
    return response.ok === false && response.final === true && response.outcome === "failed";
}
function controlFailure(inReplyTo, code, messageId) {
    return {
        kind: "response",
        messageId,
        inReplyTo,
        ok: false,
        code,
    };
}
class SidecarAbortError extends Error {
    constructor() {
        super("Sidecar module call aborted.");
        this.name = "SidecarAbortError";
    }
}
function defaultCapabilities() {
    return {
        capabilitiesVersion: "1",
        preparedUsageModes: ["snapshot", "delta"],
        runtimeObservation: 1,
        runtimeCommitReceipts: 1,
        agentLoopPlugins: 2,
        methods: [
            { name: "execute", enabled: true, profiles: ["streaming"], cancel: true, resumeSupport: "none", retry: "retry_after_status" },
            { name: "cancel", enabled: true },
            { name: "status", enabled: true },
            { name: "resume", enabled: false },
            { name: "ack", enabled: false },
        ],
    };
}
export function moduleOutcomeFromAgentResult(result) {
    return result.type === "aborted" ? "cancelled" : result.type === "success" ? "completed" : "failed";
}
