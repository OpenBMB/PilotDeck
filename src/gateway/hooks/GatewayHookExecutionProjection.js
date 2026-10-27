/**
 * Project one session's volatile hook lifecycle into its active Gateway turn.
 *
 * Hook stdout and stderr deliberately remain in HookRuntime's execution
 * result. They are neither Gateway-visible nor durable session state.
 */
export function createGatewayHookExecutionProjection(options) {
    return (event) => {
        if (event.sessionId !== options.sessionKey)
            return;
        options.emit(toGatewayHookExecutionStatus(event));
    };
}
export function toGatewayHookExecutionStatus(event) {
    if (event.type === "started") {
        return {
            type: "agent_status",
            event: "hook_execution_started",
            detail: {
                hookName: event.hookName,
                hookEvent: event.hookEvent,
            },
        };
    }
    return {
        type: "agent_status",
        event: "hook_execution_completed",
        detail: {
            hookName: event.hookName,
            hookEvent: event.hookEvent,
            outcome: event.outcome,
            ...(event.exitCode !== undefined ? { exitCode: event.exitCode } : {}),
        },
    };
}
/** SDK-only projection preserving the public hook event vocabulary and payload. */
export function createGatewaySdkHookExecutionProjection(options) {
    return (event) => {
        if (event.sessionId !== options.sessionKey)
            return;
        options.emit(event.type === "started"
            ? {
                type: "hook_started",
                hookName: event.hookName,
                hookEvent: event.hookEvent,
            }
            : {
                type: "hook_response",
                hookName: event.hookName,
                hookEvent: event.hookEvent,
                stdout: event.stdout,
                stderr: event.stderr,
                ...(event.exitCode !== undefined ? { exitCode: event.exitCode } : {}),
                outcome: event.outcome,
                ...(event.asyncInvocationId ? { asyncInvocationId: event.asyncInvocationId } : {}),
                ...(event.asyncTimeoutMs !== undefined ? { asyncTimeoutMs: event.asyncTimeoutMs } : {}),
            });
    };
}
