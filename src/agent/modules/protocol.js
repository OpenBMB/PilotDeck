import { isRuntimeRecord } from "../runtime/observation/RuntimeObservation.js";
export const MODULE_PROTOCOL_VERSION = "2.0";
/** Host-advertised context operations supported by Module Protocol v2. */
export const HOST_CONTEXT_MODULE_METHODS = [
    "prepare_for_model",
    "apply_tool_results",
    "recover_from_model_error",
    "capture_turn",
    "try_auto_compact",
];
/** Host-advertised model operations supported by Module Protocol v2. */
export const HOST_MODEL_MODULE_METHODS = [
    "prepare",
    "materialize_prepared_request",
    "stream",
    "stream_next",
    "close_stream",
    "settle_invocation",
    "query_invocation_accounting",
    "get_metadata",
];
/** Host-advertised model-budget operations supported by Module Protocol v2. */
export const HOST_BUDGET_MODULE_METHODS = [
    "estimate_request_input",
    "evaluate_request_budget",
    "estimate_usage_cost",
];
/** Host-advertised active-turn operations supported by Module Protocol v2. */
export const HOST_TURN_MODULE_METHODS = [
    "persist_message",
    "commit_compaction",
    "drain_steer",
    "drain_or_close_steer",
    "persist_steer",
    "persist_compaction",
];
/** Host-advertised capability operations supported by Module Protocol v2. */
export const HOST_CAPABILITY_MODULE_METHODS = ["execute", "execute_batch", "list_tools", "plan_todo"];
/** Host-advertised permission operations supported by Module Protocol v2. */
export const HOST_PERMISSION_MODULE_METHODS = ["decide"];
/** Host-advertised lifecycle operations supported by Module Protocol v2. */
export const HOST_LIFECYCLE_MODULE_METHODS = ["dispatch"];
/** Host-advertised volatile agent-event operations supported by Module Protocol v2. */
export const HOST_EVENT_MODULE_METHODS = ["emit"];
export function readHostModelModuleMethods(value) {
    return readHostModuleMethods(value, HOST_MODEL_MODULE_METHODS);
}
export function readHostModelUsageMode(value) {
    return value === "snapshot" || value === "delta" ? value : undefined;
}
export function readHostBudgetModuleMethods(value) {
    return readHostModuleMethods(value, HOST_BUDGET_MODULE_METHODS);
}
export function readHostTurnModuleMethods(value) {
    return readHostModuleMethods(value, HOST_TURN_MODULE_METHODS);
}
export function readHostContextModuleMethods(value) {
    return readHostModuleMethods(value, HOST_CONTEXT_MODULE_METHODS);
}
export function readHostCapabilityModuleMethods(value) {
    return readHostModuleMethods(value, HOST_CAPABILITY_MODULE_METHODS);
}
export function readHostPermissionModuleMethods(value) {
    return readHostModuleMethods(value, HOST_PERMISSION_MODULE_METHODS);
}
export function readHostLifecycleModuleMethods(value) {
    return readHostModuleMethods(value, HOST_LIFECYCLE_MODULE_METHODS);
}
export function readHostEventModuleMethods(value) {
    return readHostModuleMethods(value, HOST_EVENT_MODULE_METHODS);
}
export function validateModuleMessage(value) {
    if (!isRecord(value))
        return invalid("INVALID_MESSAGE", "Module message must be an object.");
    const message = value;
    if (message.kind === "observation") {
        if (message.schemaVersion !== 1 || !isId(message.runId) || !isId(message.operationId)
            || !Array.isArray(message.records) || message.records.length > 512 || !Array.isArray(message.gaps)
            || message.gaps.length > 512 || (message.ended !== undefined && typeof message.ended !== "boolean")
            || (message.historyLost !== undefined && typeof message.historyLost !== "boolean")) {
            return invalid("INVALID_OBSERVATION", "Invalid observation batch.");
        }
        for (const record of message.records) {
            if (!isRuntimeRecord(record)) {
                return invalid("INVALID_OBSERVATION", "Invalid observation record.");
            }
        }
        for (const gap of message.gaps) {
            if (!isRecord(gap) || !isId(gap.producerId) || !Number.isSafeInteger(gap.from) || Number(gap.from) < 1
                || !Number.isSafeInteger(gap.through) || Number(gap.through) < Number(gap.from)
                || !["overflow", "transport"].includes(String(gap.reason)))
                return invalid("INVALID_OBSERVATION", "Invalid observation gap.");
        }
        return { ok: true };
    }
    if (message.runtimeCorrelation !== undefined && (!isRecord(message.runtimeCorrelation)
        || !isId(message.runtimeCorrelation.traceId) || !isId(message.runtimeCorrelation.spanId))) {
        return invalid("INVALID_CORRELATION", "Runtime correlation requires traceId and spanId.");
    }
    if (message.kind !== "request" && message.kind !== "response" && message.kind !== "event" && message.kind !== "error") {
        return invalid("INVALID_KIND", "Module message kind is invalid.");
    }
    if (message.kind !== "event" && !isId(message.messageId)) {
        return invalid("MISSING_MESSAGE_ID", "Message messageId is required.");
    }
    if (message.kind === "event" && message.messageId !== undefined && !isId(message.messageId)) {
        return invalid("INVALID_EVENT_FIELD", "Event messageId is invalid.");
    }
    if (message.kind === "request") {
        if (message.method === "execute") {
            for (const field of ["runId", "operationId", "requestId"]) {
                if (!isId(message[field]))
                    return invalid("MISSING_EXECUTE_FIELD", `Execute request field ${field} is required.`);
            }
            if (!isRecord(message.payload))
                return invalid("MISSING_EXECUTE_FIELD", "Execute request field payload is required.");
            if (message.idempotencyKey !== undefined && !isId(message.idempotencyKey))
                return invalid("INVALID_EXECUTE_FIELD", "Execute request idempotencyKey is invalid.");
            if (message.operationDeadline !== undefined && typeof message.operationDeadline !== "string")
                return invalid("INVALID_EXECUTE_FIELD", "Execute request operationDeadline is invalid.");
            if (message.attemptDeadline !== undefined && typeof message.attemptDeadline !== "string")
                return invalid("INVALID_EXECUTE_FIELD", "Execute request attemptDeadline is invalid.");
            if ("attemptId" in message || "stepId" in message)
                return invalid("UNSUPPORTED_FIELD", "attemptId and stepId are not public fields.");
            return { ok: true };
        }
        if (message.method === "module_call") {
            for (const field of ["runId", "operationId", "requestId"]) {
                if (!isId(message[field]))
                    return invalid("MISSING_MODULE_CALL_FIELD", `Module call field ${field} is required.`);
            }
            if (!isRecord(message.payload))
                return invalid("MISSING_MODULE_CALL_FIELD", "Module call field payload is required.");
            if (message.idempotencyKey !== undefined && !isId(message.idempotencyKey))
                return invalid("INVALID_MODULE_CALL_FIELD", "Module call idempotencyKey is invalid.");
            if (!MODULE_CALL_TARGETS.includes(message.module)) {
                return invalid("INVALID_MODULE", "Module call target is invalid.");
            }
            return { ok: true };
        }
        if (message.method === "cancel") {
            if (!isId(message.runId) || !isId(message.operationId) || typeof message.reason !== "string" || message.reason.length === 0) {
                return invalid("INVALID_CANCEL_REQUEST", "Cancel requires runId, operationId, and reason.");
            }
            if (message.requestId !== undefined && !isId(message.requestId))
                return invalid("INVALID_CANCEL_REQUEST", "Cancel requestId is invalid.");
            return { ok: true };
        }
        if (message.method === "status") {
            return isId(message.requestId)
                ? { ok: true }
                : invalid("INVALID_STATUS_REQUEST", "Status requires requestId.");
        }
        if (message.method === "resume") {
            if (!isId(message.streamId) || !isBinding(message.previousBinding) || !isResumeSequence(message.lastAppliedSequence)) {
                return invalid("INVALID_RESUME_REQUEST", "Resume requires streamId, previousBinding, and lastAppliedSequence.");
            }
            return { ok: true };
        }
        if (message.method === "ack") {
            if (!isId(message.streamId) || !isSequence(message.lastAppliedSequence)) {
                return invalid("INVALID_ACK_REQUEST", "Ack requires streamId and lastAppliedSequence.");
            }
            return { ok: true };
        }
        if (message.method === "hello" || message.method === "capabilities") {
            return isRecord(message.payload)
                ? { ok: true }
                : invalid("INVALID_HANDSHAKE_REQUEST", "Handshake requires payload.");
        }
        return invalid("INVALID_METHOD", "Module request method is invalid.");
    }
    if (message.kind === "event") {
        for (const field of ["eventType", "streamId", "runId", "operationId", "requestId"]) {
            if (!isId(message[field]))
                return invalid("MISSING_EVENT_FIELD", `Event field ${field} is required.`);
        }
        if (!isSequence(message.sequence) || typeof message.final !== "boolean" || !isRecord(message.payload)) {
            return invalid("MISSING_EVENT_FIELD", "Event sequence, final, and payload are required.");
        }
        if (message.final === true && !isOutcome(message.outcome))
            return invalid("MISSING_OUTCOME", "Final event requires outcome.");
        if (message.outcome !== undefined && !isOutcome(message.outcome))
            return invalid("INVALID_OUTCOME", "Event outcome is invalid.");
        if (message.code !== undefined && !isId(message.code))
            return invalid("INVALID_EVENT_FIELD", "Event code is invalid.");
        if ("moduleInstanceId" in message || "connectionGeneration" in message)
            return invalid("UNSUPPORTED_FIELD", "Connection binding belongs to transport context.");
        return { ok: true };
    }
    if (message.kind === "response") {
        if (!isId(message.inReplyTo) || typeof message.ok !== "boolean") {
            return invalid("INVALID_RESPONSE", "Response requires inReplyTo and ok.");
        }
        if (message.final !== undefined && typeof message.final !== "boolean") {
            return invalid("INVALID_RESPONSE", "Response final must be a boolean.");
        }
        if (message.payload !== undefined && !isRecord(message.payload)) {
            return invalid("INVALID_RESPONSE", "Response payload must be an object.");
        }
        if (message.final === true && !isOutcome(message.outcome))
            return invalid("MISSING_OUTCOME", "Final response requires outcome.");
        if (message.outcome !== undefined && !isOutcome(message.outcome))
            return invalid("INVALID_OUTCOME", "Response outcome is invalid.");
        return { ok: true };
    }
    if (!isId(message.code) || typeof message.message !== "string" || message.message.length === 0) {
        return invalid("INVALID_ERROR", "Error requires code and message.");
    }
    if (message.retryability !== "safe" && message.retryability !== "unsafe" && message.retryability !== "retry_after_status") {
        return invalid("INVALID_ERROR", "Error retryability is invalid.");
    }
    return { ok: true };
}
const MODULE_CALL_TARGETS = [
    "model",
    "budget",
    "turn",
    "capability",
    "permission",
    "checkpoint",
    "context",
    "skills",
    "knowledge",
    "lifecycle",
    "event",
];
function readHostModuleMethods(value, supported) {
    return Array.isArray(value)
        ? value.filter((method) => typeof method === "string" && supported.includes(method))
        : [];
}
function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function isId(value) {
    return typeof value === "string" && value.length > 0;
}
function isSequence(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
function isResumeSequence(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= -1;
}
function isOutcome(value) {
    return value === "completed" || value === "failed" || value === "cancelled" || value === "result_unknown";
}
function isBinding(value) {
    return isRecord(value) && isId(value.moduleInstanceId) && isId(value.connectionGeneration);
}
function invalid(code, message) {
    return { ok: false, code, message };
}
