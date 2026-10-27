/** Project a session-owned background task completion into an active Gateway turn. */
export function createGatewayBackgroundTaskCompletionProjection(options) {
    return (event) => {
        if (event.sessionId !== options.sessionKey)
            return;
        options.emit(toGatewayBackgroundTaskCompletionStatus(event));
    };
}
export function toGatewayBackgroundTaskCompletionStatus(event) {
    const outputPreview = event.outputPreview.trimEnd();
    return {
        type: "agent_status",
        event: "background_task_completed",
        detail: {
            taskId: event.taskId,
            status: event.status,
            exitCode: event.exitCode ?? null,
            totalBytes: event.totalBytes,
            startedAt: event.startedAt,
            endedAt: event.endedAt,
            ...(outputPreview ? { outputPreview } : {}),
        },
    };
}
