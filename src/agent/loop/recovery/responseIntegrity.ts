import type { PolicyEffect } from "../plugins/protocol.js";
import {
  createModelRequestFailedStatus
} from "../../status/agentLoopStatus.js";

import {
  buildStreamInterruptionRecoveryPrompt,
  buildUnknownFinishRecoveryPrompt,
  safeFinalTextMessage,
  textFromMessage,
  withoutThinkingBlocks
} from "./modelRecoveryMessages.js";

import { agentError } from "../../protocol/errors.js";
import type { AgentEvent } from "../../protocol/events.js";

import type { ModelRecoveryContext } from "./ModelRecoveryContext.js";
import type { RecoveryFrame, RecoveryOutcome } from "./types.js";

/** 按原阶段顺序处理恢复；仅返回继续或终止说明。 */
export async function* responseIntegrity(
  env: ModelRecoveryContext, frame: RecoveryFrame,
): AsyncGenerator<PolicyEffect, RecoveryOutcome, unknown> {
  let { messages, finalMessage } = frame;
  const { input, assembled, assistantMessage, toolCalls } = frame;
  const recovery = env.state;
  const emitStatus = env.emitStatus;
  const pushTransientSyntheticPrompt = (prompt: string, purpose: string) => { messages = env.appendPrompt(messages, prompt, purpose); };
  // 阶段 6：优先恢复不完整响应。文本片段可保留，未完成的结构化工具调用不能执行。
  const streamInterruption = assembled.error?.streamInterruption;
  if (streamInterruption) {
    if (recovery.count("stream") < recovery.limit("stream")) {
      recovery.increment("stream");
      const hasStructuredToolCall = toolCalls.length > 0 || streamInterruption.phase === "tool_call";
      if (hasStructuredToolCall) {
        // Never persist unexecuted structured calls when recovery is cancelled.
        finalMessage = undefined;
      }
      if (streamInterruption.phase === "text" && !hasStructuredToolCall) {
        const partialTextMessage = withoutThinkingBlocks(assistantMessage);
        if (textFromMessage(partialTextMessage).trim().length > 0) {
          finalMessage = partialTextMessage;
          messages.push(partialTextMessage);
          yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: partialTextMessage };
          yield { type: "loop_persist", message: partialTextMessage };
        }
      }
      pushTransientSyntheticPrompt(
        buildStreamInterruptionRecoveryPrompt(
          hasStructuredToolCall ? { ...streamInterruption, phase: "tool_call" } : streamInterruption,
        ),
        "stream_interruption_recovery",
      );
      yield {
        type: "turn_continued",
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        reason: "model_error",
      };
      return { type: "retry", messages, finalMessage };
    }

    const error = agentError(
      "agent_model_error",
      `Stream interruption recovery exhausted after ${recovery.limit("stream")} attempts (${streamInterruption.phase}).`,
      assembled.error,
      "The model stream repeatedly disconnected. Retry the turn or switch providers.",
    );
    const exhaustedMessage = safeFinalTextMessage(assistantMessage, toolCalls);
    finalMessage = exhaustedMessage;
    if (exhaustedMessage) {
      messages.push(exhaustedMessage);
      yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: exhaustedMessage };
      yield { type: "loop_persist", message: exhaustedMessage };
    }
    await env.lifecycle.dispatchLifecycle(input, "StopFailure", { error: error.message });
    yield { type: "stop_failure", sessionId: input.turn.sessionId, turnId: input.turn.turnId, error: error.message };
    const result = env.termination({
      type: "error",
      stopReason: "model_error",
      finalMessage,
      includeStructuredOutput: true,
      errors: [error],
    });
    yield await emitStatus(createModelRequestFailedStatus({ error, modelError: assembled.error }));
    return { type: "stop", messages, finalMessage, termination: result, captureErrored: true, failure: error };
  }
  recovery.resetCount("stream");

  // 有结束事件但原因未知，也不能直接视为完成；给模型有限次数的续接机会。
  if (!assembled.error && assembled.hasMessageEnd && assembled.finishReason === "unknown") {
    if (recovery.count("unknownFinish") < recovery.limit("unknownFinish")) {
      recovery.increment("unknownFinish");
      const partialTextMessage = withoutThinkingBlocks(assistantMessage);
      if (toolCalls.length === 0 && textFromMessage(partialTextMessage).trim().length > 0) {
        finalMessage = partialTextMessage;
        messages.push(partialTextMessage);
        yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: partialTextMessage };
        yield { type: "loop_persist", message: partialTextMessage };
      }
      pushTransientSyntheticPrompt(
        buildUnknownFinishRecoveryPrompt(toolCalls),
        "unknown_finish_recovery",
      );
      yield {
        type: "turn_continued",
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        reason: "model_error",
      };
      return { type: "retry", messages, finalMessage };
    }

    const error = agentError(
      "agent_model_error",
      `Unknown finish reason recovery exhausted after ${recovery.limit("unknownFinish")} attempts.`,
      undefined,
      "The provider repeatedly ended the stream without a recognized finish reason. Retry the turn or switch providers.",
    );
    const exhaustedMessage = safeFinalTextMessage(assistantMessage, toolCalls);
    finalMessage = exhaustedMessage;
    if (exhaustedMessage) {
      messages.push(exhaustedMessage);
      yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: exhaustedMessage };
      yield { type: "loop_persist", message: exhaustedMessage };
    }
    await env.lifecycle.dispatchLifecycle(input, "StopFailure", { error: error.message });
    yield { type: "stop_failure", sessionId: input.turn.sessionId, turnId: input.turn.turnId, error: error.message };
    const result = env.termination({
      type: "error",
      stopReason: "model_error",
      finalMessage,
      includeStructuredOutput: true,
      errors: [error],
    });
    yield await emitStatus(createModelRequestFailedStatus({ error }));
    return { type: "stop", messages, finalMessage, termination: result, captureErrored: true, failure: error };
  }
  recovery.resetCount("unknownFinish");

  return { type: "proceed", messages, finalMessage };
}
