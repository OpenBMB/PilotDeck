import { collectToolCalls } from "./tools/collectToolCalls.js";
import { commitInterruptedToolResults } from "./tools/toolBatchStages.js";
import { readLoopContext } from "../runtime/context/loopContext.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { logLoopCatch } from "./catchLogging.js";
export class TurnFinalizer {
    input;
    capture;
    now;
    constructor(input, capture, now) {
        this.input = input;
        this.capture = capture;
        this.now = now;
    }
    /** 独立于完成流程调用，保留各分支原有的结果构造时点。 */
    createResult(options, completedAt = this.now().toISOString()) {
        return {
            ...options,
            sessionId: this.input.turn.sessionId,
            turnId: this.input.turn.turnId,
            completedAt,
        };
    }
    /** 将停止说明与当前统计合并；不接管运行状态或改变停止时点。 */
    createStopResult(termination, snapshot) {
        const { includeStructuredOutput, completedAt, ...options } = termination;
        const { structuredOutput, ...statistics } = snapshot;
        return this.createResult({
            ...options,
            ...statistics,
            ...(includeStructuredOutput ? { structuredOutput } : {}),
        }, completedAt);
    }
    completeStop(outcome, snapshot) {
        const result = this.createStopResult(outcome.termination, snapshot);
        return this.complete(result, outcome.messages, outcome.captureErrored, outcome.failure);
    }
    async status(status) {
        await this.input.host?.status?.onAgentStatusMessage?.(status);
        return {
            type: "agent_status", sessionId: this.input.turn.sessionId,
            turnId: this.input.turn.turnId, event: status.event,
            ...(status.kind ? { kind: status.kind } : {}),
            ...(status.text ? { text: status.text } : {}),
            detail: status.detail
        };
    }
    /** capture 标记显式传入：空回复耗尽等兼容路径不能从 result.type 推导。 */
    async *complete(result, messages, captureErrored, failure) {
        const { sessionId, turnId } = this.input.turn;
        const pending = new Map();
        for (const message of messages) {
            for (const call of collectToolCalls(message))
                pending.set(call.id, call);
            for (const block of message.content) {
                if (block.type === "tool_result" || block.type === "tool_result_reference")
                    pending.delete(block.toolCallId);
            }
        }
        if (pending.size) {
            yield* commitInterruptedToolResults(this.input, messages, [...pending.values()], this.now, { cwd: "", permissionMode: "default" });
            messages = readLoopContext(this.input)?.messages() ?? messages;
        }
        if (failure)
            yield { type: "turn_failed", sessionId, turnId, error: failure };
        try {
            await this.capture?.captureTurn({ sessionId, turnId, messages, errored: captureErrored });
        }
        catch (error) {
            logLoopCatch("agent-loop:turn-capture", error, "warn", { sessionId, turnId });
            // 附加捕获失败不改变已确定结果；持久化与其他必需回调不在此处吞错。
        }
        RuntimeObservation.current()?.record("lifecycle", "loop.finished", { resultType: result.type });
        yield { type: "turn_completed", sessionId, turnId, result };
        return { result, messages };
    }
}
