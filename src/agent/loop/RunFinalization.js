/** 从当前运行状态投影终态；不持有状态，也不决定各阶段的停止条件。 */
import { agentError } from "../protocol/errors.js";
import { createLifecycleBlockedStatus } from "../status/agentLoopStatus.js";
function resultSnapshot(run) {
    return {
        usage: run.state.usage,
        permissionDenials: run.state.permissionDenials,
        turns: run.state.turnCount,
        startedAt: run.startedAt,
        structuredOutput: run.state.structuredOutput,
    };
}
/** 每次调用读取最新状态；结构化输出的属性存在性和轮次覆盖由调用方明确指定。 */
export function createRunResult(run, options) {
    const { includeStructuredOutput, turns, ...termination } = options;
    const { structuredOutput, ...statistics } = resultSnapshot(run);
    return run.finalizer.createResult({
        ...statistics,
        ...termination,
        turns: turns ?? statistics.turns,
        finalMessage: run.state.finalMessage,
        ...(includeStructuredOutput ? { structuredOutput } : {}),
    });
}
export function completeRunStop(run, outcome) {
    return run.finalizer.completeStop(outcome, resultSnapshot(run));
}
export async function* completeAborted(run, readAbortStatus) {
    const result = createRunResult(run, {
        type: "aborted", stopReason: "aborted_streaming", includeStructuredOutput: false,
    });
    // 状态读取与回调必须在结果构造之后，保留原完成时间和预算快照时点。
    const status = readAbortStatus?.();
    if (status)
        yield await run.finalizer.status(status);
    return yield* run.finalizer.complete(result, run.state.messages, false);
}
export async function* completeLifecycleBlocked(run, reason, stage) {
    const error = agentError("agent_unsupported_feature", reason);
    const result = createRunResult(run, {
        type: "error", stopReason: "tool_error", errors: [error], includeStructuredOutput: true,
    });
    yield await run.finalizer.status(createLifecycleBlockedStatus({ error, stage }));
    return yield* run.finalizer.complete(result, run.state.messages, true, error);
}
