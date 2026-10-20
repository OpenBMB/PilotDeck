/** 将已执行工具结果写回工作上下文；负责体积处理、远程消息身份和持久化顺序。 */
import type { CanonicalMessage } from "../../../model/index.js";
import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import { bindSupplementalMessagesToToolCalls, projectToolResults } from "./projectToolResults.js";
import { appendLoopContext, persistProjectedLoopMessage, readLoopContext, persistLoopMessage } from "../../runtime/context/loopContext.js";
import { isDeepStrictEqual } from "node:util";
import { isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { logLoopCatch } from "../catchLogging.js";

export async function* applyToolResultMessages(
  input: AgentLoopInput,
  messages: CanonicalMessage[],
  pairedResults: PilotDeckToolResult[],
  context: AgentTurnCapabilities["contextToolResults"],
): AsyncGenerator<AgentEvent, CanonicalMessage[], unknown> {
  let projectionChanged = false;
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
      const appended = applied.appendedMessages ?? projected;
      const boundary = applied.messages.length - appended.length;
      if (boundary < 0 || !isDeepStrictEqual(applied.messages.slice(boundary), appended)) {
        throw new Error("Tool projection must identify its complete appended suffix");
      }
      appendedMessages = appended;
      messages = applied.messages.slice(0, boundary);
      projectionChanged = true;
    } catch (error) {
      logLoopCatch("agent-loop:tool-result-apply", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
      if (isAgentLoopResultUnknownError(error)) throw error;
      // 结果体积处理失败时仍保留调用与结果配对；工具已执行，不能因此丢弃其结果。
    }
  }
  for (const appended of appendedMessages) {
    if (projectionChanged && !isDeepStrictEqual(messages, readLoopContext(input)?.messages() ?? messages)) {
      messages = await persistProjectedLoopMessage(input, messages, appended, "M16.tool-projection");
    } else {
      await persistLoopMessage(input, appended);
      messages = appendLoopContext(input, messages, [appended], "M16.tool-result");
    }
    projectionChanged = false;
    yield { type: "tool_results_projected", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: messages[messages.length - 1] };
  }
  return messages;
}
