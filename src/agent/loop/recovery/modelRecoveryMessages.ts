/** 模型恢复消息转换及单次 run 的临时提示；不调用宿主持久化。 */
import { truncateHeadPreservingCheckpoint } from "../../../context/compaction/CompactionEngine.js";
import {
  messageContent,
  type CanonicalMessage,
  type CanonicalModelError,
  type CanonicalToolCall,
} from "../../../model/index.js";

export function textFromMessage(message: CanonicalMessage): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

export function withoutThinkingBlocks(message: CanonicalMessage): CanonicalMessage {
  return {
    ...message,
    content: messageContent(message).filter((block) => block.type !== "thinking"),
  };
}

/** 中止或恢复耗尽时，只保留无工具调用的可见文本，避免留下未执行的结构化调用。 */
export function safeFinalTextMessage(
  message: CanonicalMessage,
  toolCalls: CanonicalToolCall[],
): CanonicalMessage | undefined {
  if (toolCalls.length > 0) {
    return undefined;
  }
  const textMessage = withoutThinkingBlocks(message);
  return textFromMessage(textMessage).trim().length > 0 ? textMessage : undefined;
}

export function buildStreamInterruptionRecoveryPrompt(
  interruption: NonNullable<CanonicalModelError["streamInterruption"]>,
): string {
  if (interruption.phase === "tool_call") {
    const tools = interruption.activeToolCalls?.map((call) => call.name || "unknown").filter(Boolean) ?? [];
    const toolLabel = tools.length > 0 ? ` (${tools.slice(0, 3).join(", ")})` : "";
    return [
      `The previous model stream disconnected while generating a tool call${toolLabel}. No incomplete tool call was executed.`,
      "Continue the original task from the current workspace state. Inspect relevant files before writing.",
      "Do not retry the same large atomic write. Create or extend the artifact through small focused write_file or edit_file calls, keeping each tool call well under 8K output tokens.",
    ].join("\n");
  }
  if (interruption.phase === "reasoning") {
    return "The previous model stream disconnected during reasoning. Continue the original task directly from the current workspace state; do not repeat analysis or recap.";
  }
  if (interruption.phase === "text") {
    return "The previous model stream disconnected mid-response. Continue exactly where the visible response ended; do not repeat prior text or recap.";
  }
  return "The previous model stream disconnected before producing a response. Continue the original task directly from the current workspace state.";
}

export function buildUnknownFinishRecoveryPrompt(toolCalls: CanonicalToolCall[]): string {
  if (toolCalls.length > 0) {
    return [
      "The previous response ended without a recognized finish reason after generating tool calls. No tool call was executed.",
      "Continue the original task from the current workspace state. Inspect relevant files before acting.",
      "Do not repeat the same large atomic write. Use small focused write_file or edit_file calls.",
    ].join("\n");
  }
  return "The previous response ended without a recognized finish reason. Continue exactly where the visible response ended; do not repeat prior text or recap.";
}

export function isMissingReasoningContentError(error: CanonicalModelError): boolean {
  return /\breasoning_content\b/i.test(error.message) &&
    /thinking\s+mode/i.test(error.message) &&
    /pass(?:ed)?\s+back/i.test(error.message);
}

/** 兼容要求回传 reasoning_content 的提供方：缺少可重放思考内容时补空标记。 */
export function addEmptyReasoningContentMarkers(messages: CanonicalMessage[]): CanonicalMessage[] {
  return messages.map((message, index) => {
    if (index === messages.length - 1 && message.role === "assistant" && messageContent(message).length === 0) {
      return message;
    }
    if (message.role !== "assistant" || hasReplayableReasoningContent(message)) {
      return message;
    }
    return {
      ...message,
      content: [
        { type: "thinking", text: "", reasoningContent: "" },
        ...messageContent(message),
      ],
    };
  });
}

function hasReplayableReasoningContent(message: CanonicalMessage): boolean {
  return messageContent(message).some((block) =>
    block.type === "thinking" &&
    ((block.reasoningContent ?? block.text).length > 0 || block.reasoningContent === "")
  );
}

/** Keep a bounded tail without dropping the user request that initiated it. */
export function truncateHeadKeepRatio(messages: CanonicalMessage[], keepRatio: number): CanonicalMessage[] {
  return truncateHeadPreservingCheckpoint(messages, keepRatio);
}

/**
 * Drop the trailing `[assistant_message_with_partial_tool_call,
 * synthetic_tool_result]` pair the loop just appended on a model error so a
 * retry doesn't replay an unfinished tool call. Safe no-op if the trailing
 * shape doesn't match.
 */
export function stripTrailingErrorPair(messages: CanonicalMessage[]): CanonicalMessage[] {
  const out = [...messages];
  const last = out[out.length - 1];
  if (
    last &&
    last.role === "user" &&
    last.content.every((block) => block.type === "tool_result")
  ) {
    out.pop();
  }
  const newLast = out[out.length - 1];
  if (newLast && newLast.role === "assistant") {
    out.pop();
  }
  return out;
}

/**
 * Strip all image blocks from messages, replacing them with a text placeholder.
 * Used as a recovery strategy when a multimodal processor fails on corrupted images.
 */
export function stripImagesFromMessages(messages: CanonicalMessage[]): CanonicalMessage[] {
  return messages.map((msg) => {
    const newContent = msg.content.map((block) => {
      if (block.type === "image") {
        return { type: "text" as const, text: "[Image removed: multimodal processor error recovery]" };
      }
      if (block.type === "tool_result" && block.content.some((c) => c.type === "image")) {
        return {
          ...block,
          content: block.content.map((c) =>
            c.type === "image"
              ? { type: "text" as const, text: "[Image removed: multimodal processor error recovery]" }
              : c,
          ),
        };
      }
      return block;
    });
    return { ...msg, content: newContent };
  });
}

/** 仅删除当前 run 记录的临时用户提示，保留真实用户消息和其他来源的合成消息。 */
function removeTransientPromptsById(
  messages: CanonicalMessage[],
  transientIds: Set<string>,
): CanonicalMessage[] {
  return messages.filter((message) => {
    const transientId = message.metadata?.transientId;
    return !(
      message.role === "user" &&
      message.metadata?.transient === true &&
      typeof transientId === "string" &&
      transientIds.has(transientId)
    );
  });
}

/** 优先定位错误标注的实际模型，缺失时使用调用方路由，保证限额调整归到正确模型。 */
export function modelErrorTarget(error: CanonicalModelError, fallbackProvider: string, fallbackModel: string): {
  provider: string;
  model: string;
} {
  return {
    provider: error.provider || fallbackProvider,
    model: error.model || fallbackModel,
  };
}

export class TransientRecoveryPrompts {
  private counter = 0;
  private readonly ids = new Set<string>();
  constructor(private readonly uuid?: () => string | undefined) { }
  create(prompt: string, purpose: string): CanonicalMessage {
    const transientId = this.uuid?.() ?? `transient-${++this.counter}`;
    this.ids.add(transientId);
    return {
      role: "user", content: [{ type: "text", text: prompt }],
      metadata: { synthetic: true, transient: true, transientId, purpose }
    };
  }
  consume(messages: CanonicalMessage[]): CanonicalMessage[] {
    if (this.ids.size === 0) return messages;
    const remaining = removeTransientPromptsById(messages, this.ids);
    this.ids.clear();
    return remaining;
  }
}

/** 恢复提示保持逐字兼容，按输出形态选择，不进入宿主持久化。 */
export const OUTPUT_TOOL_CONTINUATION_PROMPT = "Output token limit hit. Resume directly - no apology, no recap of what you were doing. "
  + "Pick up mid-thought if that is where the cut happened. Break remaining work into smaller pieces.";
export const OUTPUT_TEXT_CONTINUATION_PROMPT = "Output token limit hit. Resume directly - no apology, no recap of what you were doing. "
  + "Pick up mid-sentence if that is where the cut happened.";
export const EMPTY_RESPONSE_RETRY_PROMPT = "Your previous response was empty (thinking only, no visible text). "
  + "Please provide your answer as visible text output.";
export const JSON_SELF_CORRECT_PROMPT = "Your previous tool call contained invalid JSON in the arguments and could not be parsed. "
  + "Please retry with valid JSON. Common issues: missing quotes around keys/values, "
  + "trailing commas, unescaped special characters in strings.";
