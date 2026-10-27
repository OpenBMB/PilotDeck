import { agentError } from "../../protocol/errors.js";
import { createModelRequestFailedStatus } from "../../status/agentLoopStatus.js";
export async function* stopAfterCompactionOverflow(input, compact, messages, finalMessage, dependencies) {
    const error = agentError("agent_context_recovery_failed", compact.error ?? "context_overflow_after_emergency_compaction", { code: compact.error, snapshot: compact.snapshot, diagnostics: compact.result?.diagnostics }, "The context is still too large after emergency compaction. Start a new session or reduce the request and retry.");
    await dependencies.lifecycle.dispatchLifecycle(input, "StopFailure", { error: error.message });
    // 在失败事件和状态回调之前记录完成时间，保持原有终止时点。
    const termination = {
        type: "error", stopReason: "prompt_too_long", finalMessage,
        includeStructuredOutput: true, errors: [error], completedAt: dependencies.now().toISOString(),
    };
    yield { type: "stop_failure", sessionId: input.turn.sessionId, turnId: input.turn.turnId, error: error.message };
    yield await dependencies.emitStatus(createModelRequestFailedStatus({ error }));
    return { type: "stop", messages, finalMessage, termination, captureErrored: true, failure: error };
}
