import type {
  CanonicalContentBlock,
  CanonicalFinishReason,
  CanonicalMessage,
  CanonicalModelEvent,
  CanonicalTextBlock,
  CanonicalThinkingBlock,
  CanonicalToolCall,
  CanonicalUsage,
  CanonicalUsageMode,
} from "../protocol/canonical.js";
import type { CanonicalModelError } from "../protocol/errors.js";
import { aggregateCanonicalUsage, applyCanonicalUsage } from "./usageMode.js";

export type ModelMessageAssemblerState = {
  responseId?: string;
  content: CanonicalContentBlock[];
  textBuffer: string;
  model?: string;
  thinkingBuffer: string;
  thinkingReasoningContentBuffer: string;
  thinkingSignature?: string;
  usage: CanonicalUsage;
  usageByAttempt: Map<string, CanonicalUsage>;
  finishReason?: CanonicalFinishReason;
  hasMessageEnd: boolean;
  error?: CanonicalModelError;
  toolCalls: CanonicalToolCall[];
  hasRepairedToolCalls?: boolean;
};

export type AssembledAssistantMessage = {
  message: CanonicalMessage;
  finishReason: CanonicalFinishReason;
  usage?: CanonicalUsage;
  toolCalls: CanonicalToolCall[];
  error?: CanonicalModelError;
  hasRepairedToolCalls?: boolean;
  hasMessageEnd: boolean;
};

export function createModelMessageAssemblerState(responseId?: string): ModelMessageAssemblerState {
  return {
    ...(responseId ? { responseId } : {}),
    content: [],
    textBuffer: "",
    thinkingBuffer: "",
    thinkingReasoningContentBuffer: "",
    usage: {},
    usageByAttempt: new Map(),
    hasMessageEnd: false,
    toolCalls: [],
  };
}

/** The next delta and its eventual persisted block must carry the same ID. */
export function getModelStreamBlockId(state: ModelMessageAssemblerState, kind: 'text' | 'thinking'): string | undefined {
  return state.responseId ? `${state.responseId}:${kind}:${state.content.filter(block => block.type === kind).length}` : undefined;
}

export function applyModelEventToAssembler(
  state: ModelMessageAssemblerState,
  event: CanonicalModelEvent,
): void {
  switch (event.type) {
    case "request_started":
      state.model = event.model;
      return;
    case "message_start":
    case "tool_call_start":
    case "tool_call_delta":
      return;
    case "text_delta":
      if (state.thinkingBuffer || state.thinkingReasoningContentBuffer || state.thinkingSignature !== undefined) flushTextBuffers(state);
      state.textBuffer += event.text;
      return;
    case "thinking_delta":
      if (state.textBuffer) flushTextBuffers(state);
      state.thinkingBuffer += event.text;
      if (event.reasoningContent !== undefined) {
        state.thinkingReasoningContentBuffer += event.reasoningContent;
      }
      if (event.signature !== undefined && event.signature.length > 0) {
        state.thinkingSignature = event.signature;
      }
      return;
    case "tool_call_end":
      flushTextBuffers(state);
      state.toolCalls.push(event.toolCall);
      state.content.push({
        type: "tool_call",
        ...event.toolCall,
      });
      if (event.wasRepaired) {
        state.hasRepairedToolCalls = true;
      }
      return;
    case "message_end":
      flushTextBuffers(state);
      state.finishReason = event.finishReason;
      state.hasMessageEnd = true;
      return;
    case "usage":
      if (event.usageMode && event.attemptId) {
        state.usageByAttempt.set(event.attemptId,
          applyCanonicalUsage(state.usageByAttempt.get(event.attemptId), event.usage, event.usageMode));
        state.usage = aggregateCanonicalUsage(state.usageByAttempt.values()) ?? {};
      } else {
        state.usage = mergeUsage(state.usage, event.usage);
      }
      return;
    case "error":
      flushTextBuffers(state);
      state.error = event.error;
      state.finishReason = "error";
      return;
  }
}

export function assembleAssistantMessage(state: ModelMessageAssemblerState): AssembledAssistantMessage {
  flushTextBuffers(state);

  // Only structured provider events create tool calls. Text remains literal,
  // including examples of tool syntax and incomplete tags.
  normalizeToolCallIds(state);

  return {
    message: {
      role: "assistant",
      content: [...state.content],
      ...(state.model ? { metadata: { model: state.model } } : {}),
    },
    finishReason: state.finishReason ?? (state.error ? "error" : "unknown"),
    hasMessageEnd: state.hasMessageEnd,
    usage: hasUsage(state.usage) ? state.usage : undefined,
    toolCalls: [...state.toolCalls],
    error: state.error,
    hasRepairedToolCalls: state.hasRepairedToolCalls,
  };
}

function normalizeToolCallIds(state: ModelMessageAssemblerState): void {
  if (state.toolCalls.length === 0) return;

  const used = new Set<string>();
  const normalizedToolCalls = state.toolCalls.map((toolCall, index) => {
    const id = nextToolCallId(toolCall.id, index, used);
    used.add(id);
    return id === toolCall.id ? toolCall : { ...toolCall, id };
  });

  let toolCallIndex = 0;
  state.content = state.content.map((block) => {
    if (block.type !== "tool_call") return block;
    const normalized = normalizedToolCalls[toolCallIndex++];
    return normalized ? { ...block, id: normalized.id } : block;
  });
  state.toolCalls = normalizedToolCalls;
}

function nextToolCallId(rawId: string | undefined, index: number, used: Set<string>): string {
  const base = rawId && rawId.trim().length > 0 ? rawId.trim() : `call_${index}`;
  if (!used.has(base)) return base;

  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}_${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

function flushTextBuffers(state: ModelMessageAssemblerState): void {
  if (
    state.thinkingBuffer.length > 0 ||
    state.thinkingReasoningContentBuffer.length > 0 ||
    state.thinkingSignature !== undefined
  ) {
    const block: CanonicalThinkingBlock = {
      type: "thinking",
      text: state.thinkingBuffer,
      ...(state.responseId ? { blockId: getModelStreamBlockId(state, 'thinking') } : {}),
    };
    if (state.thinkingReasoningContentBuffer.length > 0) {
      block.reasoningContent = state.thinkingReasoningContentBuffer;
    }
    if (state.thinkingSignature !== undefined) {
      block.signature = state.thinkingSignature;
    }
    state.content.push(block);
    state.thinkingBuffer = "";
    state.thinkingReasoningContentBuffer = "";
    state.thinkingSignature = undefined;
  }

  if (state.textBuffer.length > 0) {
    state.content.push({
      type: "text",
      text: state.textBuffer,
      ...(state.responseId ? { blockId: getModelStreamBlockId(state, 'text') } : {}),
    } satisfies CanonicalTextBlock);
    state.textBuffer = "";
  }
}

function mergeUsage(first: CanonicalUsage, second: CanonicalUsage): CanonicalUsage {
  return {
    inputTokens: add(first.inputTokens, second.inputTokens),
    outputTokens: add(first.outputTokens, second.outputTokens),
    cacheReadTokens: add(first.cacheReadTokens, second.cacheReadTokens),
    cacheWriteTokens: add(first.cacheWriteTokens, second.cacheWriteTokens),
    totalTokens: add(first.totalTokens, second.totalTokens),
    nativeCost: add(first.nativeCost, second.nativeCost),
  };
}

function add(first: number | undefined, second: number | undefined): number | undefined {
  if (first === undefined && second === undefined) {
    return undefined;
  }
  return (first ?? 0) + (second ?? 0);
}

function hasUsage(usage: CanonicalUsage): boolean {
  return Object.values(usage).some((value) => value !== undefined);
}
