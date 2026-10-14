/** 将已执行工具结果写回工作上下文；负责体积处理、远程消息身份和持久化顺序。 */
import type { CanonicalMessage } from "../../../model/index.js";
import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import { bindSupplementalMessagesToToolCalls, projectToolResults } from "./projectToolResults.js";

export async function* applyToolResultMessages(
  input: AgentLoopInput,
  messages: CanonicalMessage[],
  pairedResults: PilotDeckToolResult[],
  context: AgentTurnCapabilities["contextToolResults"],
): AsyncGenerator<AgentEvent, CanonicalMessage[], unknown> {
  const authoritative = messages;
  // 先投影成模型消息，再由上下文层控制大结果体积，最后持久化实际追加内容。
  const projected = projectToolResults(pairedResults);
  // 上下文能力可通过 ToolResultBudget 将大结果落盘；未提供该能力时直接追加原始投影。
  const [toolResultMsg, ...supplementalMsgs] = projected;
  const supplementalInputs = bindSupplementalMessagesToToolCalls(pairedResults, supplementalMsgs);
  let appendedMessages: CanonicalMessage[] = projected;
  const ctxApply = context?.applyToolResults;
  if (ctxApply) {
    try {
      const applied = await ctxApply({
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        toolResultMessage: toolResultMsg,
        supplementalMessages: supplementalInputs,
        messages: structuredClone(messages),
      });
      appendedMessages = applied.appendedMessages ?? projected;
      // 远程能力返回的数组经过序列化，尾部消息不再共享对象身份。
      // 重新挂接追加消息实例，使事件上的时间线标注也进入下一次模型请求。
      messages = applied.messages.filter(m => !m.content.some(b => b.type === "tool_result" && pairedResults.some(r => r.toolCallId === b.toolCallId)));
    } catch {
      // 结果体积处理失败时仍保留调用与结果配对；工具已执行，不能因此丢弃其结果。
    }
  }
  for (const appended of appendedMessages) {
    await input.host?.persistence?.onDurableMessage?.(appended);
    if (messages !== authoritative) {
      authoritative.splice(0, authoritative.length, ...messages);
      messages = authoritative;
    }
    authoritative.push(appended);
    yield { type: "tool_results_projected", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: appended };
  }
  return messages;
}
