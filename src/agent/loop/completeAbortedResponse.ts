/** 执行控制层的取消收尾：提交安全部分响应，再完成 aborted 终态。 */
import type { AgentEvent } from "../protocol/events.js";
import type { AgentLoopInput, AgentStatusMessage } from "./AgentLoopInput.js";
import type { RunContext } from "./RunContext.js";
import type { TurnCompletion } from "./TurnFinalizer.js";
import { completeAborted } from "./RunFinalization.js";
import { mergeUsage } from "./model/mergeUsage.js";
import { safeFinalTextMessage } from "./recovery/modelRecoveryMessages.js";
import type { ModelResponseOutcome } from "./model/streamModelResponse.js";

type AbortedResponseContext = {
  state: Pick<RunContext["state"], "messages" | "finalMessage" | "usage" | "permissionDenials" | "turnCount">;
  startedAt: string;
  plugins: Pick<RunContext["plugins"], "consumePrompts">;
  finalizer: Pick<RunContext["finalizer"], "createResult" | "status" | "complete">;
};

export async function* completeAbortedResponse(
  input: AgentLoopInput,
  assembled: ModelResponseOutcome["assembled"],
  run: AbortedResponseContext,
  readAbortStatus?: () => AgentStatusMessage | undefined,
): AsyncGenerator<AgentEvent, TurnCompletion, unknown> {
  // 携带工具调用的半成品不能保存为可执行消息；仅安全文本提交时累计本次 usage。
  const safeMessage = safeFinalTextMessage(assembled.message, assembled.toolCalls);
  if (safeMessage) {
    await input.host?.persistence?.onDurableMessage?.(safeMessage);
    run.state.finalMessage = safeMessage;
    run.state.messages.push(safeMessage);
    run.state.messages = run.plugins.consumePrompts(run.state.messages);
    run.state.usage = mergeUsage(run.state.usage, assembled.usage);
    yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: safeMessage };
  }
  // 部分响应提交后再收尾；是否发送状态仍由调用方提供回调决定。
  return yield* completeAborted(run, readAbortStatus);
}
