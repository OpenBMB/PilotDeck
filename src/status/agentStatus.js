export function createAgentStatusDetail(input) {
    return pruneUndefined({
        message: input.message,
        messageI18n: input.messageI18n,
        code: input.code,
        severity: input.severity,
        visible: input.visible ?? true,
        userHint: input.userHint,
        userHintI18n: input.userHintI18n,
        scope: input.scope,
        source: input.source,
        ...(input.detail ?? {}),
    });
}
export function createVisibleErrorStatusDetail(input) {
    return createAgentStatusDetail({
        ...input,
        severity: input.severity ?? "error",
        visible: true,
    });
}
export function createAgentStatusHttpErrorBody(input) {
    const code = input.code ?? input.event;
    const userHint = input.userHint ?? defaultUserHintForHttpStatus(input.status);
    const detail = createVisibleErrorStatusDetail({
        message: input.message,
        code,
        userHint,
        scope: input.scope,
        source: input.source,
        detail: {
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.detail ?? {}),
        },
    });
    return {
        error: pruneUndefined({
            message: input.message,
            type: input.type ?? defaultHttpErrorType(input.status),
            code,
            userHint,
            status: input.status,
            scope: input.scope,
            source: input.source,
            event: input.event,
        }),
        agent_status: {
            type: "agent_status",
            event: input.event,
            detail,
        },
    };
}
export function isVisibleFailureStatusDetail(detail) {
    if (!isRecord(detail))
        return false;
    return detail.visible !== false && detail.severity === "error";
}
export function visibleStatusMessage(detail, fallback) {
    if (isRecord(detail) && typeof detail.message === "string" && detail.message.trim()) {
        return detail.message;
    }
    return fallback;
}
function defaultUserHintForHttpStatus(status) {
    if (status === 401 || status === 403) {
        return "Check authentication and permissions, then retry.";
    }
    if (status === 429) {
        return "Wait for the rate limit to reset, then retry.";
    }
    if (status === 413) {
        return "Reduce the request size and retry.";
    }
    if (status !== undefined && status >= 500) {
        return "The server is unavailable or returned an internal error. Retry later or check server logs.";
    }
    return "Fix the request and retry.";
}
function defaultHttpErrorType(status) {
    if (status === 429)
        return "rate_limit_error";
    if (status !== undefined && status >= 500)
        return "server_error";
    return "invalid_request_error";
}
function isRecord(value) {
    return typeof value === "object" && value !== null;
}
function pruneUndefined(value) {
    for (const key of Object.keys(value)) {
        if (value[key] === undefined) {
            delete value[key];
        }
    }
    return value;
}
