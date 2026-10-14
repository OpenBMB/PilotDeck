import type { CanonicalMessage, CanonicalModelRequest, CanonicalToolCall } from "../../../model/index.js";
import type { TurnStopOutcome } from "../TurnStopOutcome.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import type { ModelResponseOutcome } from "../model/streamModelResponse.js";

/** 单次响应的输入快照；不包含用量累计或提交生命周期状态。 */
export type RecoveryFrame = {
  input: AgentLoopInput;
  messages: CanonicalMessage[];
  finalMessage?: CanonicalMessage;
  assembled: ModelResponseOutcome["assembled"];
  assistantMessage: CanonicalMessage;
  toolCalls: CanonicalToolCall[];
  request: CanonicalModelRequest;
  decision: { provider: string; model: string };
  routedMaxOutputTokens?: number;
};

export type RecoveryOutcome = TurnStopOutcome | { type: "proceed"; messages: CanonicalMessage[]; finalMessage?: CanonicalMessage } | { type: "retry"; messages: CanonicalMessage[]; finalMessage?: CanonicalMessage };
