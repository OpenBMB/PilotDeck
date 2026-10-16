import {
  materializeMediaReferences,
  messageContent,
  type CanonicalMessage,
  type CanonicalModelRequest,
} from "../../../model/index.js";
import { buildCachePlan } from "../../../context/cache/CachePlan.js";
import type { ModelContext } from "../../../context/protocol/types.js";

/** Normalize durable history before every context preparation, including previews. */
export function normalizeMessagesForModelRequest(messages: CanonicalMessage[]): CanonicalMessage[] {
  return normalizeMessagesWithSources(messages).messages;
}

export function normalizeMessagesWithSources(messages: CanonicalMessage[]): { messages: CanonicalMessage[]; sources: number[][] } {
  const out: CanonicalMessage[] = [];
  const sources: number[][] = [];
  for (const [index, rawMessage] of messages.entries()) {
    const message: CanonicalMessage = {
      ...rawMessage,
      content: messageContent(rawMessage),
    };
    const last = out[out.length - 1];
    if (last?.role === "assistant" && message.role === "assistant" && canMergeAssistantMessages(last, message)) {
      out[out.length - 1] = {
        role: "assistant",
        content: [...messageContent(last), ...messageContent(message)],
        metadata: mergeMessageMetadata(last.metadata, message.metadata),
      };
      sources[sources.length - 1].push(index);
      continue;
    }
    if (message.role === "assistant" && message.content.length === 0) continue;
    out.push(message);
    sources.push([index]);
  }
  return { messages: out, sources };
}

/**
 * Apply the post-context request steps shared by the sidecar kernel and a host
 * that evaluates sidecar compaction candidates. The caller owns preparation;
 * this helper owns only deterministic canonical request assembly.
 */
export async function finalizePreparedModelRequest(input: {
  request: CanonicalModelRequest;
  prepared: ModelContext;
  fallbackSystemPrompt?: string;
}): Promise<{
  request: CanonicalModelRequest;
  diagnostics: Awaited<ReturnType<typeof materializeMediaReferences>>["diagnostics"];
}> {
  const materialized = await materializeMediaReferences(input.prepared.messages);
  const messages = materialized.messages;
  const cachePlan = input.prepared.cachePlan
    ? buildCachePlan({
        provider: input.request.provider,
        model: input.request.model,
        systemPrompt: input.prepared.systemPrompt,
        tools: input.prepared.tools,
        messages,
        enabled: true,
      }, input.prepared.cachePlan.generation)
    : undefined;
  return {
    request: {
      ...input.request,
      messages,
      systemPrompt: input.prepared.systemPrompt ?? input.fallbackSystemPrompt,
      tools: input.prepared.tools,
      cacheBreakpoints: cachePlan?.messages ?? input.prepared.cacheBreakpoints,
      cachePlan,
    },
    diagnostics: materialized.diagnostics,
  };
}

function canMergeAssistantMessages(first: CanonicalMessage, second: CanonicalMessage): boolean {
  return !hasToolCallBlock(first) && !hasToolCallBlock(second);
}

function hasToolCallBlock(message: CanonicalMessage): boolean {
  return messageContent(message).some((block) => block.type === "tool_call");
}

function mergeMessageMetadata(
  first: CanonicalMessage["metadata"],
  second: CanonicalMessage["metadata"],
): CanonicalMessage["metadata"] {
  if (!first && !second) return undefined;
  return { ...(first ?? {}), ...(second ?? {}) };
}
