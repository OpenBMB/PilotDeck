import { logCaughtError } from "../../../composition/catchLogging.js";
import { MODULE_PROTOCOL_VERSION, validateModuleMessage, } from "../protocol.js";
/** Host-owned operation state and stream de-duplication for direct adapters. */
export class ModuleOperationHost {
    now;
    operations = new Map();
    constructor(now = () => new Date()) {
        this.now = now;
    }
    accept(request) {
        const existing = this.operations.get(request.operationId);
        if (existing) {
            if (!("snapshot" in existing))
                throw new Error("OPERATION_EXPIRED");
            if (existing.snapshot.runId !== request.runId)
                throw new Error("OPERATION_RUN_MISMATCH");
            if (!existing.snapshot.requestIds.includes(request.requestId))
                existing.snapshot.requestIds.push(request.requestId);
            existing.snapshot.state = existing.snapshot.state === "pending" ? "running" : existing.snapshot.state;
            existing.snapshot.updatedAt = this.now().toISOString();
            return cloneSnapshot(existing.snapshot);
        }
        const snapshot = {
            runId: request.runId,
            operationId: request.operationId,
            state: "running",
            requestIds: [request.requestId],
            cancelRequested: false,
            updatedAt: this.now().toISOString(),
        };
        this.operations.set(request.operationId, { snapshot, finalRequestIds: new Set(), streamSequences: new Map() });
        return cloneSnapshot(snapshot);
    }
    recordFinal(operationId, requestId, outcome) {
        const record = this.require(operationId);
        if (record.finalRequestIds.has(requestId))
            return cloneSnapshot(record.snapshot);
        if (record.snapshot.outcome)
            return cloneSnapshot(record.snapshot);
        record.finalRequestIds.add(requestId);
        record.snapshot.outcome = outcome;
        record.snapshot.state = outcome === "completed" ? "completed" : outcome === "cancelled" ? "cancelled" : outcome === "result_unknown" ? "resolving" : "failed";
        record.snapshot.updatedAt = this.now().toISOString();
        return cloneSnapshot(record.snapshot);
    }
    expire(operationId, requestId) {
        return this.recordFinal(operationId, requestId, "failed");
    }
    markResolving(operationId) {
        const record = this.require(operationId);
        if (!record.snapshot.outcome) {
            record.snapshot.state = "resolving";
            record.snapshot.updatedAt = this.now().toISOString();
        }
        return cloneSnapshot(record.snapshot);
    }
    resolve(operationId, outcome) {
        const record = this.require(operationId);
        if (["completed", "failed", "cancelled"].includes(record.snapshot.state)) {
            return cloneSnapshot(record.snapshot);
        }
        if (record.snapshot.state !== "resolving" || record.snapshot.outcome !== "result_unknown") {
            throw new Error(`OPERATION_NOT_RESOLVING:${operationId}`);
        }
        record.snapshot.outcome = outcome;
        record.snapshot.state = outcome;
        record.snapshot.updatedAt = this.now().toISOString();
        return cloneSnapshot(record.snapshot);
    }
    requestCancel(operationId) {
        const record = this.require(operationId);
        if (!record.snapshot.outcome) {
            record.snapshot.cancelRequested = true;
            record.snapshot.state = "cancel_requested";
            record.snapshot.updatedAt = this.now().toISOString();
        }
        return cloneSnapshot(record.snapshot);
    }
    acceptSequence(operationId, streamId, sequence) {
        const record = this.require(operationId);
        const previous = record.streamSequences.get(streamId);
        if (previous !== undefined && sequence <= previous)
            return { accepted: false, gap: false };
        const gap = previous !== undefined && sequence > previous + 1;
        if (!gap)
            record.streamSequences.set(streamId, sequence);
        return { accepted: !gap, gap };
    }
    status(operationId) {
        const record = this.operations.get(operationId);
        return record && "snapshot" in record ? cloneSnapshot(record.snapshot) : undefined;
    }
    get size() { return this.operations.size; }
    retiredIdentity(operationId) {
        const record = this.operations.get(operationId);
        return record && !("snapshot" in record) ? { ...record, requestIds: [...record.requestIds] } : undefined;
    }
    hasRetiredRequest(requestId) {
        for (const record of this.operations.values()) {
            if (!("snapshot" in record) && record.requestIds.includes(requestId))
                return true;
        }
        return false;
    }
    retire(operationId) {
        const record = this.require(operationId);
        if (!record.snapshot.outcome)
            throw new Error(`OPERATION_NOT_TERMINAL:${operationId}`);
        const { runId, requestIds } = record.snapshot;
        this.operations.set(operationId, { operationId, runId, requestIds: [...requestIds] });
    }
    clear() {
        this.operations.clear();
    }
    require(operationId) {
        const record = this.operations.get(operationId);
        if (!record || !("snapshot" in record))
            throw new Error(`UNKNOWN_OPERATION:${operationId}`);
        return record;
    }
}
/** Direct, transport-free v2 adapter used by AgentLoop and contract tests. */
export class InProcessModuleAdapter {
    handler;
    moduleId;
    moduleInstanceId;
    connectionGeneration;
    host;
    streams = new Map();
    requestOperations = new Map();
    uuid;
    now;
    constructor(handler, options) {
        this.handler = handler;
        this.moduleId = options.moduleId;
        this.moduleInstanceId = options.moduleInstanceId ?? options.uuid?.() ?? `${options.moduleId}-instance`;
        this.connectionGeneration = options.uuid?.() ?? `${this.moduleInstanceId}-connection`;
        this.host = new ModuleOperationHost(options.now);
        this.uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
        this.now = options.now ?? (() => new Date());
    }
    hello(request) {
        return {
            kind: "response",
            messageId: this.nextId("hello"),
            inReplyTo: request.messageId,
            ok: true,
            protocolVersion: MODULE_PROTOCOL_VERSION,
            moduleId: this.moduleId,
            moduleInstanceId: this.moduleInstanceId,
            connectionGeneration: this.connectionGeneration,
            capabilitiesVersion: this.handler.capabilities.capabilitiesVersion,
            payload: {},
        };
    }
    capabilities(request) {
        return {
            kind: "response",
            messageId: this.nextId("capabilities"),
            inReplyTo: request.messageId,
            ok: true,
            protocolVersion: MODULE_PROTOCOL_VERSION,
            moduleId: this.moduleId,
            moduleInstanceId: this.moduleInstanceId,
            connectionGeneration: this.connectionGeneration,
            capabilitiesVersion: this.handler.capabilities.capabilitiesVersion,
            payload: this.handler.capabilities,
        };
    }
    async *execute(request) {
        const validation = validateModuleMessage(request);
        if (!validation.ok) {
            yield { kind: "error", messageId: this.nextId("error"), code: validation.code, message: validation.message, retryability: "unsafe" };
            return;
        }
        const executeMethod = this.handler.capabilities.methods.find((method) => method.name === "execute" && method.enabled !== false);
        if (!executeMethod) {
            yield { kind: "response", messageId: this.nextId("unavailable"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: false, code: "CAPABILITY_UNAVAILABLE" };
            return;
        }
        const existing = this.host.status(request.operationId);
        const previousOperation = this.requestOperations.get(request.requestId);
        if (existing || (previousOperation && previousOperation !== request.operationId)) {
            yield {
                kind: "response", messageId: this.nextId("execute-rejected"), inReplyTo: request.messageId,
                requestId: request.requestId, ok: false,
                code: (previousOperation && previousOperation !== request.operationId) || (existing && existing.runId !== request.runId)
                    ? "OPERATION_IDENTITY_MISMATCH" : "OPERATION_ALREADY_EXISTS",
                ...(existing ? { payload: existing } : {}),
            };
            return;
        }
        this.host.accept(request);
        this.requestOperations.set(request.requestId, request.operationId);
        const deadline = request.attemptDeadline ?? request.operationDeadline;
        if (deadline && Date.parse(deadline) <= this.now().getTime()) {
            this.host.expire(request.operationId, request.requestId);
            yield {
                kind: "response",
                messageId: this.nextId("deadline"),
                inReplyTo: request.messageId,
                requestId: request.requestId,
                ok: false,
                final: true,
                outcome: "failed",
                code: "DEADLINE_EXCEEDED",
            };
            return;
        }
        const streaming = executeMethod?.profiles?.includes("streaming") === true;
        if (!streaming) {
            let payload = {};
            let outcome = "completed";
            try {
                for await (const item of this.handler.execute(request)) {
                    assertHandlerMessage({ kind: "response", messageId: "handler-result", inReplyTo: request.messageId,
                        ok: true, ...(item.outcome !== undefined ? { outcome: item.outcome } : {}) });
                    payload = item.payload;
                    if (item.outcome !== undefined)
                        outcome = item.outcome;
                }
                this.host.recordFinal(request.operationId, request.requestId, outcome);
                yield {
                    kind: "response",
                    messageId: this.nextId("completed"),
                    inReplyTo: request.messageId,
                    requestId: request.requestId,
                    ok: outcome === "completed",
                    final: true,
                    outcome,
                    payload,
                };
            }
            catch (error) {
                logCaughtError("agent/modules/transport/moduleRuntime.InProcessModuleAdapter.execute:264", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: request?.sessionId, turnId: request?.turnId, runId: request?.runId, operationId: request?.operationId, requestId: request?.requestId, messageId: request?.messageId }));
                const invalidResult = error instanceof InvalidModuleHandlerResult;
                this.host.recordFinal(request.operationId, request.requestId, invalidResult ? "result_unknown" : "failed");
                yield {
                    kind: "response",
                    messageId: this.nextId("failed"),
                    inReplyTo: request.messageId,
                    requestId: request.requestId,
                    ok: false,
                    final: true,
                    outcome: invalidResult ? "result_unknown" : "failed",
                    code: invalidResult ? "MODULE_RESULT_INVALID" : "MODULE_EXECUTION_FAILED",
                    error: { message: error instanceof Error ? error.message : String(error) },
                };
            }
            return;
        }
        const streamId = this.nextId("stream");
        const accepted = {
            kind: "response",
            messageId: this.nextId("accepted"),
            inReplyTo: request.messageId,
            requestId: request.requestId,
            ok: true,
            streamId,
            cursor: 0,
        };
        yield accepted;
        const history = [];
        this.streams.set(streamId, history);
        let sequence = 0;
        let finalSeen = false;
        try {
            for await (const item of this.handler.execute(request)) {
                if (finalSeen)
                    continue;
                const event = {
                    kind: "event",
                    eventType: item.eventType,
                    streamId,
                    sequence,
                    runId: request.runId,
                    operationId: request.operationId,
                    requestId: request.requestId,
                    ...(item.toolCallId ? { toolCallId: item.toolCallId } : {}),
                    final: item.final === true,
                    ...(item.outcome !== undefined ? { outcome: item.outcome } : item.final === true ? { outcome: "completed" } : {}),
                    payload: item.payload,
                };
                assertHandlerMessage(event);
                sequence++;
                const acceptedSequence = this.host.acceptSequence(request.operationId, streamId, event.sequence);
                if (!acceptedSequence.accepted) {
                    if (acceptedSequence.gap)
                        throw new Error("SEQUENCE_GAP");
                    continue;
                }
                history.push(event);
                if (event.final) {
                    finalSeen = true;
                    this.host.recordFinal(request.operationId, request.requestId, event.outcome ?? "completed");
                }
                yield event;
            }
            if (!finalSeen) {
                const event = {
                    kind: "event",
                    eventType: "execute.completed",
                    streamId,
                    sequence: sequence++,
                    runId: request.runId,
                    operationId: request.operationId,
                    requestId: request.requestId,
                    final: true,
                    outcome: "completed",
                    payload: {},
                };
                history.push(event);
                this.host.recordFinal(request.operationId, request.requestId, "completed");
                yield event;
            }
        }
        catch (error) {
            logCaughtError("agent/modules/transport/moduleRuntime.InProcessModuleAdapter.execute:340", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: request?.sessionId, turnId: request?.turnId, runId: request?.runId, operationId: request?.operationId, requestId: request?.requestId, messageId: request?.messageId }));
            if (error instanceof InvalidModuleHandlerResult) {
                // Dispatch may already have produced effects; retain the original operation for reconciliation.
                this.host.recordFinal(request.operationId, request.requestId, "result_unknown");
                const event = { kind: "event", eventType: "execute.result_unknown", streamId, sequence,
                    runId: request.runId, operationId: request.operationId, requestId: request.requestId,
                    final: true, outcome: "result_unknown", payload: { code: "MODULE_RESULT_INVALID" } };
                this.host.acceptSequence(request.operationId, streamId, sequence);
                history.push(event);
                yield event;
                return;
            }
            this.host.recordFinal(request.operationId, request.requestId, "failed");
            yield {
                kind: "error",
                messageId: this.nextId("error"),
                code: "MODULE_EXECUTION_FAILED",
                message: error instanceof Error ? error.message : String(error),
                retryability: "retry_after_status",
            };
        }
    }
    cancel(request) {
        let snapshot;
        try {
            snapshot = this.host.requestCancel(request.operationId);
        }
        catch (caughtError) {
            logCaughtError("agent/modules/transport/moduleRuntime.InProcessModuleAdapter.cancel:356", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ runId: request?.runId, operationId: request?.operationId, requestId: request?.requestId, messageId: request?.messageId }));
            return {
                kind: "response",
                messageId: this.nextId("cancel"),
                inReplyTo: request.messageId,
                ok: false,
                code: "UNKNOWN_OPERATION",
            };
        }
        void this.handler.cancel?.(request);
        return {
            kind: "response",
            messageId: this.nextId("cancel"),
            inReplyTo: request.messageId,
            ok: true,
            requestId: request.requestId,
            payload: snapshot,
        };
    }
    status(request) {
        const operationId = this.requestOperations.get(request.requestId);
        const snapshot = operationId ? this.host.status(operationId) : undefined;
        return {
            kind: "response",
            messageId: this.nextId("status"),
            inReplyTo: request.messageId,
            requestId: request.requestId,
            ok: snapshot !== undefined,
            ...(snapshot ? { payload: snapshot } : { code: "UNKNOWN_REQUEST" }),
        };
    }
    resume(request) {
        if (request.previousBinding.moduleInstanceId !== this.moduleInstanceId
            || request.previousBinding.connectionGeneration !== this.connectionGeneration) {
            return {
                kind: "response",
                messageId: this.nextId("resume"),
                inReplyTo: request.messageId,
                ok: false,
                code: "BINDING_MISMATCH",
            };
        }
        const history = this.streams.get(request.streamId);
        if (!history) {
            return {
                kind: "response",
                messageId: this.nextId("resume"),
                inReplyTo: request.messageId,
                ok: false,
                code: "CURSOR_EXPIRED",
            };
        }
        const replay = history.filter((event) => event.sequence > request.lastAppliedSequence);
        return replay;
    }
    ack(request) {
        return {
            kind: "response",
            messageId: this.nextId("ack"),
            inReplyTo: request.messageId,
            ok: this.streams.has(request.streamId),
            ...(this.streams.has(request.streamId) ? {} : { code: "CURSOR_EXPIRED" }),
        };
    }
    nextId(prefix) {
        return `${prefix}-${this.uuid()}`;
    }
}
class InvalidModuleHandlerResult extends Error {
}
function assertHandlerMessage(message) {
    const validation = validateModuleMessage(message);
    if (!validation.ok)
        throw new InvalidModuleHandlerResult(`${validation.code}: ${validation.message}`);
}
function cloneSnapshot(snapshot) {
    return { ...snapshot, requestIds: [...snapshot.requestIds] };
}
