export function copyHookExecutionIdentity(execution, scope) {
    if (execution === undefined)
        return undefined;
    if (!execution || typeof execution !== "object" || Array.isArray(execution)) {
        throw new TypeError("Hook execution identity must be an object.");
    }
    const copy = {};
    for (const field of ["sessionId", "runId", "operationId", "turnId", "requestId", "messageId", "idempotencyKey"]) {
        const value = execution[field];
        if (value === undefined && field !== "sessionId" && field !== "runId" && field !== "operationId")
            continue;
        if (typeof value !== "string" || !value.trim())
            throw new TypeError(`Hook execution identity requires a non-empty ${field}.`);
        copy[field] = value;
    }
    if (copy.sessionId !== scope.sessionId)
        throw new TypeError("Hook execution session does not match its host scope.");
    if (copy.turnId !== undefined && scope.turnId !== undefined && copy.turnId !== scope.turnId) {
        throw new TypeError("Hook execution turn does not match its host scope.");
    }
    return Object.freeze(copy);
}
export function createHookInput(event, base, payload = {}) {
    return {
        ...base,
        ...payload,
        hookEventName: event,
    };
}
export function toLegacyHookInput(input) {
    const { hookEventName, sessionId, transcriptPath, permissionMode, agentId, agentType, ...rest } = input;
    const legacy = {
        ...camelRecordToSnake(rest),
        hook_event_name: hookEventName,
        session_id: sessionId,
        transcript_path: transcriptPath,
        cwd: input.cwd,
    };
    if (permissionMode !== undefined)
        legacy.permission_mode = permissionMode;
    if (agentId !== undefined)
        legacy.agent_id = agentId;
    if (agentType !== undefined)
        legacy.agent_type = agentType;
    return legacy;
}
function camelRecordToSnake(record) {
    const output = {};
    for (const [key, value] of Object.entries(record)) {
        output[camelToSnake(key)] = value;
    }
    return output;
}
function camelToSnake(value) {
    return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
