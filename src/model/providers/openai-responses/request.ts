import { COMPUTER_USE_DIRECTORY, toolLoadingPlan } from "../../protocol/toolLoading.js";
import type {
  CanonicalContentBlock,
  CanonicalMessage,
  CanonicalToolChoice,
  CanonicalToolSchema,
  ModelDefinition,
  ProviderConfig,
  CanonicalModelRequest,
} from "../../protocol/canonical.js";
import { flattenToolResultBlockText } from "../../protocol/toolResultContent.js";
import { messageContent } from "../../protocol/clone.js";
import { normalizeOpenAISchema } from "../openai/schema.js";
import { resolveThinkingPlan, throwIfUnsupportedThinkingPlan } from "../../thinking/registry.js";
import { formatToolResultReferenceText } from "../toolResultReferenceText.js";
import { hasSpeedMapping, mapSpeedToOpenAIServiceTier } from "../../request/speedMapping.js";

export type OpenAIResponsesRequestBody = {
  model: string;
  input: OpenAIResponsesInputItem[];
  instructions?: string;
  max_output_tokens: number;
  stream?: boolean;
  service_tier?: "priority";
  metadata?: Record<string, unknown>;
  tools?: (OpenAIResponsesTool | {
    type: "tool_search"; execution: "client"; description?: string; parameters: Record<string, unknown>;
  })[];
  tool_choice?: unknown;
  text?: {
    format: {
      type: "json_schema";
      name: string;
      description?: string;
      schema: Record<string, unknown>;
      strict?: boolean;
    };
  };
  store?: boolean;
  reasoning?: {
    effort?: string;
  };
};

type OpenAIResponsesInputItem =
  | { type: "additional_tools"; role: "developer"; tools: OpenAIResponsesTool[] }
  | { type: "tool_search_call"; call_id: string; execution: "client"; arguments: unknown }
  | { type: "tool_search_output"; call_id: string; execution: "client"; tools: OpenAIResponsesTool[] }
  | {
      role: "user" | "assistant";
      content: Array<Record<string, unknown>>;
    }
  | {
      type: "function_call";
      call_id: string;
      name: string;
      arguments: string;
    }
  | {
      type: "function_call_output";
      call_id: string;
      output: string;
    };

type OpenAIResponsesTool = {
  type: "function";
  name: string;
  description?: string;
  parameters: Record<string, unknown>;
  strict: false;
};

export function buildOpenAIResponsesRequest(
  request: CanonicalModelRequest,
  model: ModelDefinition,
  provider?: ProviderConfig,
): OpenAIResponsesRequestBody {
  const thinkingPlan = resolveThinkingPlan(request.thinking, provider ?? { id: "openai", protocol: "openai-responses", url: "", apiKey: "", headers: {}, models: {} }, model);
  throwIfUnsupportedThinkingPlan(thinkingPlan, request);
  const plan = toolLoadingPlan(request, model, provider);
  const searches = new Set<string>();
  const body: OpenAIResponsesRequestBody = {
    model: request.model,
    input: request.messages.flatMap((message, index) => {
      const items = toResponsesInputItems(message, plan.mode === "tool_search" ? searches : undefined, plan.byCall);
      const additions = plan.afterMessage.get(index);
      if (additions && plan.mode === "additional_tools") {
        items.push({ type: "additional_tools", role: "developer", tools: additions.map(toResponsesTool) });
      }
      return items;
    }),
    instructions: request.systemPrompt,
    max_output_tokens: request.maxOutputTokens ?? model.capabilities.maxOutputTokens,
    tools: request.tools?.filter(tool => !plan.deferred(tool)).map(tool =>
      plan.mode === "tool_search" && tool.isToolDirectory
        ? { type: "tool_search", execution: "client", description: tool.description, parameters: normalizeOpenAISchema(tool.inputSchema) }
        : toResponsesTool(tool)),
    tool_choice: toResponsesToolChoice(request.toolChoice),
    service_tier: request.speed !== undefined && model.capabilities.supportsSpeed === true
      && hasSpeedMapping(provider?.speedMapping, "openai_service_tier")
      ? mapSpeedToOpenAIServiceTier(request.speed)
      : undefined,
    stream: request.stream,
    store: false,
  };

  if (thinkingPlan.useOpenAIReasoning && thinkingPlan.effort) {
    body.reasoning = { effort: thinkingPlan.effort };
  } else if (thinkingPlan.bodyPatch) {
    Object.assign(body, thinkingPlan.bodyPatch);
  }

  if (request.outputSchema) {
    body.text = {
      format: {
        type: "json_schema",
        name: request.outputSchema.name,
        description: request.outputSchema.description,
        schema: normalizeOpenAISchema(request.outputSchema.schema),
        strict: request.outputSchema.strict ?? true,
      },
    };
  }

  return body;
}

function toResponsesInputItems(message: CanonicalMessage, searches: Set<string> | undefined,
  byCall: Map<string, CanonicalToolSchema[]>): OpenAIResponsesInputItem[] {
  const items: OpenAIResponsesInputItem[] = [];
  const normalContent: CanonicalContentBlock[] = [];
  const content = messageContent(message);

  const flushContent = () => {
    if (normalContent.length === 0) return;
    const content = normalContent.flatMap((block) => toResponsesContentPart(block, message.role));
    if (content.length > 0) {
      items.push({ role: message.role, content });
    }
    normalContent.length = 0;
  };

  for (const block of content) {
    if (searches && block.type === "tool_call" && block.name === COMPUTER_USE_DIRECTORY) {
      flushContent();
      searches.add(block.id);
      items.push({ type: "tool_search_call", call_id: block.id, execution: "client", arguments: block.input });
      continue;
    }
    if ((block.type === "tool_result" || block.type === "tool_result_reference") && searches?.has(block.toolCallId)) {
      flushContent();
      items.push({ type: "tool_search_output", call_id: block.toolCallId, execution: "client",
        tools: (byCall.get(block.toolCallId) ?? []).map(toResponsesTool) });
      continue;
    }
    if (block.type === "tool_call") {
      flushContent();
      items.push({
        type: "function_call",
        call_id: block.id,
        name: block.name,
        arguments: JSON.stringify(block.input ?? {}),
      });
      continue;
    }

    if (block.type === "tool_result") {
      flushContent();
      items.push({
        type: "function_call_output",
        call_id: block.toolCallId,
        output: flattenToolResultBlockText(block),
      });
      const visualContent = block.content.filter((part) => part.type === "image" || part.type === "pdf");
      if (visualContent.length > 0) {
        items.push({
          role: "user",
          content: [
            { type: "input_text", text: "[Visual content from tool result]" },
            ...visualContent.flatMap((part) => toResponsesContentPart(part)),
          ],
        });
      }
      continue;
    }

    if (block.type === "tool_result_reference") {
      flushContent();
      items.push({
        type: "function_call_output",
        call_id: block.toolCallId,
        output: formatToolResultReferenceText(block),
      });
      continue;
    }

    normalContent.push(block);
  }

  flushContent();
  return items;
}

function toResponsesContentPart(
  block: CanonicalContentBlock,
  role: "user" | "assistant" = "user",
): Record<string, unknown>[] {
  const textType = role === "assistant" ? "output_text" : "input_text";
  switch (block.type) {
    case "text":
      return [{ type: textType, text: block.text }];
    case "thinking":
      return [{ type: textType, text: block.text }];
    case "image":
      return [{
        type: "input_image",
        image_url: block.source === "url" ? block.data : `data:${block.mimeType};base64,${block.data}`,
        detail: block.detail,
      }];
    case "pdf":
      return [{
        type: "input_file",
        filename: "document.pdf",
        file_data: `data:${block.mimeType};base64,${block.data}`,
      }];
    case "audio":
      return block.source === "url"
        ? [{ type: textType, text: `[Audio URL: ${block.data}]` }]
        : [{ type: textType, text: "[Audio content omitted]" }];
    case "media_reference":
      return [{ type: textType, text: block.preview }];
    case "tool_call":
    case "tool_result":
    case "tool_result_reference":
      return [];
  }
}

function toResponsesTool(tool: CanonicalToolSchema): OpenAIResponsesTool {
  return {
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: normalizeOpenAISchema(tool.inputSchema),
    // Tool schemas include optional fields and open objects; preserve their semantics.
    strict: false,
  };
}

function toResponsesToolChoice(toolChoice: CanonicalToolChoice | undefined): unknown {
  if (!toolChoice) {
    return undefined;
  }

  if (toolChoice === "auto" || toolChoice === "none" || toolChoice === "required") {
    return toolChoice;
  }

  return { type: "function", name: toolChoice.name };
}
