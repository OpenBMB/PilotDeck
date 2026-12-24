import type { CanonicalModelRequest, CanonicalToolSchema, ModelDefinition, ProviderConfig } from "./canonical.js";

export const COMPUTER_USE_DIRECTORY = "computer_use";
export type ToolLoading = "incremental" | "additional_tools" | "tool_search" | "tool_addition" | "tool_reference";

// A config reload creates new provider objects, allowing renegotiation.
const rejected = new WeakMap<ProviderConfig, Set<string>>();

export function rejectNativeToolLoading(provider: ProviderConfig, model: string): void {
  const models = rejected.get(provider) ?? new Set<string>();
  models.add(model);
  rejected.set(provider, models);
}

/** Never infer extensions from a model name alone on a compatible endpoint. */
function loadingMode(model: ModelDefinition, provider?: ProviderConfig): ToolLoading {
  if (provider && rejected.get(provider)?.has(model.id)) return "incremental";
  if (model.capabilities.toolLoading) return model.capabilities.toolLoading;
  if (!provider || !URL.canParse(provider.url)) return "incremental";
  const { origin } = new URL(provider.url);
  if (origin === "https://api.openai.com" && provider.protocol === "openai-responses"
    && /^gpt-(?:5\.(?:[4-9]|\d{2,})|[6-9](?:\.\d+)?)(?:-|$)/.test(model.id)) return "additional_tools";
  if (origin === "https://api.deepseek.com" && model.id === "deepseek-flash") {
    if (provider.protocol === "anthropic") return "tool_addition";
    if (provider.protocol === "openai-responses") return "tool_search";
  }
  if (origin === "https://api.anthropic.com" && provider.protocol === "anthropic"
    && /^claude-(?:opus|sonnet|haiku|fable|mythos)-(?:4-[5-9]|5)(?:-|$)/.test(model.id)) return "tool_reference";
  return "incremental";
}

/** Reconstruct loading positions from the *final* history. If truncation removed
 * a result, keep its active schema eager rather than dropping the tool. */
export function toolLoadingPlan(request: CanonicalModelRequest, model: ModelDefinition, provider?: ProviderConfig) {
  const mode = request.tools?.some(tool => tool.isToolDirectory) ? loadingMode(model, provider) : "incremental";
  const byCall = new Map<string, CanonicalToolSchema[]>();
  const afterMessage = new Map<number, CanonicalToolSchema[]>();
  if (mode !== "incremental") {
    const positions = new Map<string, number>();
    const pending = new Set<string>();
    request.messages.forEach((message, index) => {
      for (const block of message.content) {
        if (block.type === "tool_call" && block.name === COMPUTER_USE_DIRECTORY) pending.add(block.id);
        if ((block.type === "tool_result" || block.type === "tool_result_reference")
          && pending.delete(block.toolCallId) && !block.isError) {
          positions.set(block.toolCallId, index);
        }
      }
    });
    for (const tool of request.tools ?? []) {
      if (!tool.loadedBy) continue;
      const index = positions.get(tool.loadedBy);
      if (index === undefined) continue;
      const group = byCall.get(tool.loadedBy) ?? [];
      group.push(tool);
      byCall.set(tool.loadedBy, group);
    }
    for (const [callId, tools] of byCall) {
      // Never interrupt a parallel batch of tool results with a developer/system item.
      let end = positions.get(callId)!;
      while (request.messages[end + 1]?.content.some(b => b.type === "tool_result" || b.type === "tool_result_reference")) end++;
      afterMessage.set(end, [...(afterMessage.get(end) ?? []), ...tools]);
    }
  }
  const deferred = (tool: CanonicalToolSchema) => !!tool.loadedBy && byCall.has(tool.loadedBy);
  return { mode, byCall, afterMessage, deferred };
}
