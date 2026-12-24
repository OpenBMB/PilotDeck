import type {
  CanonicalContentBlock, CanonicalMessage, CanonicalModelRequest, CanonicalToolCallBlock,
  CanonicalToolSchema, ModelDefinition, ProviderConfig,
} from "./canonical.js";

export const COMPUTER_USE_DIRECTORY = "computer_use";
export const COMPUTER_USE_PREFIX = "mcp__pilotdeck-computer-use__";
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

export function computerUseActions(input: unknown): string[] {
  const tools = (input as { tools?: unknown } | null)?.tools;
  return Array.isArray(tools) && tools.every(name => typeof name === "string") ? tools : [];
}

/** Call IDs are only unique within one assistant batch on some compatible APIs.
 * Keep pairs together even when parallel results span multiple user messages. */
export function* directoryResults(messages: CanonicalMessage[]) {
  const pending = new Map<string, CanonicalToolCallBlock>();
  for (const [index, message] of messages.entries()) {
    if (message.role === "assistant") {
      pending.clear();
      for (const block of message.content) {
        if (block.type === "tool_call") pending.set(block.id, block);
      }
      continue;
    }
    if (message.role !== "user") continue;
    for (const result of message.content) {
      if (result.type !== "tool_result" && result.type !== "tool_result_reference") continue;
      const call = pending.get(result.toolCallId);
      pending.delete(result.toolCallId);
      if (!call) continue;
      const selection = message.metadata?.toolSelections?.find(entry => entry.toolCallId === call.id);
      if (!selection && call.name !== COMPUTER_USE_DIRECTORY) continue;
      // Histories saved before selections were recorded only carry the original arguments.
      const names = result.isError ? [] : selection?.names ?? computerUseActions(call.input).map(name => COMPUTER_USE_PREFIX + name);
      yield { call, result, index, names };
    }
  }
}

/** Reconstruct loading positions from the final history. If truncation removed
 * a result, keep its active schema eager rather than dropping the tool. */
export function toolLoadingPlan(request: CanonicalModelRequest, model: ModelDefinition, provider?: ProviderConfig) {
  const mode = request.tools?.some(tool => tool.isToolDirectory) ? loadingMode(model, provider) : "incremental";
  const byResult = new Map<CanonicalContentBlock, CanonicalToolSchema[]>();
  const searches = new Set<CanonicalToolCallBlock>();
  const afterMessage = new Map<number, CanonicalToolSchema[]>();
  const deferred = new Set<CanonicalToolSchema>();
  if (mode !== "incremental") {
    const schemas = new Map(request.tools?.map(tool => [tool.name, tool]));
    for (const { call, result, index, names } of directoryResults(request.messages)) {
      const tools: CanonicalToolSchema[] = [];
      for (const name of names) {
        const tool = schemas.get(name);
        if (!tool || tool.loadedBy !== call.id || deferred.has(tool)) continue;
        tools.push(tool);
        deferred.add(tool);
      }
      if (mode === "tool_search" || mode === "tool_reference") {
        if (mode === "tool_search") searches.add(call);
        byResult.set(result, tools);
      } else if (tools.length) {
        // Never interrupt a parallel batch of tool results with a developer/system item.
        let end = index;
        while (request.messages[end + 1]?.content.some(b => b.type === "tool_result" || b.type === "tool_result_reference")) end++;
        afterMessage.set(end, [...(afterMessage.get(end) ?? []), ...tools]);
      }
    }
  }
  return { mode, searches, byResult, afterMessage, deferred: (tool: CanonicalToolSchema) => deferred.has(tool) };
}
