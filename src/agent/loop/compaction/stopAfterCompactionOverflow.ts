import type { PolicyEffect } from "../plugins/protocol.js";
/** 将压缩后仍超限的结果转换为停止决定；不执行压缩，也不持有恢复状态。 */
import type { CanonicalMessage } from "../../../model/index.js";
import { agentError } from "../../protocol/errors.js";
import type { AgentEvent } from "../../protocol/events.js";
import { createModelRequestFailedStatus } from "../../status/agentLoopStatus.js";
import type { AgentLoopInput, AgentStatusMessage } from "../AgentLoopInput.js";
import type { AgentTurnContextPort } from "../AgentTurnCapabilities.js";
import type { LifecycleDispatcher } from "../lifecycleDispatch.js";
import type { TurnStopOutcome, TurnTermination } from "../TurnStopOutcome.js";

type CompactionStopDependencies = {
  lifecycle: Pick<LifecycleDispatcher, "dispatchLifecycle">;
  emitStatus: (status: AgentStatusMessage) => Promise<PolicyEffect>;
  now: () => Date;
};

export async function* stopAfterCompactionOverflow(
  input: AgentLoopInput,
  compact: Extract<Awaited<ReturnType<NonNullable<AgentTurnContextPort["tryAutoCompact"]>>>, { type: "compacted" }>,
  messages: CanonicalMessage[],
  finalMessage: CanonicalMessage | undefined,
  dependencies: CompactionStopDependencies,
): AsyncGenerator<PolicyEffect, TurnStopOutcome, unknown> {
  const error = agentError("agent_context_recovery_failed",
    compact.error ?? "context_overflow_after_emergency_compaction",
    { code: compact.error, snapshot: compact.snapshot, diagnostics: compact.result?.diagnostics },
    "The context is still too large after emergency compaction. Start a new session or reduce the request and retry.");
  await dependencies.lifecycle.dispatchLifecycle(input, "StopFailure", { error: error.message });
  // 在失败事件和状态回调之前记录完成时间，保持原有终止时点。
  const termination: TurnTermination = {
    type: "error", stopReason: "prompt_too_long", finalMessage,
    includeStructuredOutput: true, errors: [error], completedAt: dependencies.now().toISOString(),
  };
  yield { type: "stop_failure", sessionId: input.turn.sessionId, turnId: input.turn.turnId, error: error.message };
  yield await dependencies.emitStatus(createModelRequestFailedStatus({ error }));
  return { type: "stop", messages, finalMessage, termination, captureErrored: true, failure: error };
}
