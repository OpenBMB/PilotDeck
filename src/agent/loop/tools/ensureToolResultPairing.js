import { buildToolErrorRecovery } from "../../../tool/execution/errorRecovery.js";
export function ensureToolResultPairing(calls, results, now = () => new Date(), message = "Tool execution did not produce a result.", recoveryContext) {
    const callIds = new Set();
    for (const call of calls) {
        if (callIds.has(call.id))
            throw new Error(`Duplicate tool call identity: ${call.id}`);
        callIds.add(call.id);
    }
    const resultsByCallId = new Map();
    for (const result of results) {
        if (!callIds.has(result.toolCallId))
            throw new Error(`Orphan tool result: ${result.toolCallId}`);
        if (resultsByCallId.has(result.toolCallId))
            throw new Error(`Duplicate tool result: ${result.toolCallId}`);
        resultsByCallId.set(result.toolCallId, result);
    }
    const paired = [];
    for (const call of calls) {
        paired.push(resultsByCallId.get(call.id)
            ?? createMissingToolResult(call, now, message, recoveryContext));
    }
    return paired;
}
export function createMissingToolResult(call, now = () => new Date(), message = "Tool execution did not produce a result.", recoveryContext) {
    const timestamp = now().toISOString();
    const recovery = buildToolErrorRecovery({
        code: "tool_execution_failed",
        toolName: call.name,
        message,
        cwd: recoveryContext?.cwd ?? ".",
        permissionMode: recoveryContext?.permissionMode ?? "default",
    });
    return {
        type: "error",
        toolCallId: call.id,
        toolName: call.name,
        error: {
            code: "tool_execution_failed",
            message,
        },
        content: [{ type: "text", text: recovery.message }],
        metadata: {
            recovery: recovery.advice,
        },
        startedAt: timestamp,
        completedAt: timestamp,
    };
}
