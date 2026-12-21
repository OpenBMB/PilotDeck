import { buildAnthropicRequest, type AnthropicRequestBody } from "../providers/anthropic/request.js";
import { buildGoogleRequest, type GoogleRequestBody } from "../providers/google/request.js";
import { buildOpenAIRequest, type OpenAIRequestBody } from "../providers/openai/request.js";
import {
  buildOpenAIResponsesRequest,
  type OpenAIResponsesRequestBody,
} from "../providers/openai-responses/request.js";
import type { CanonicalModelRequest, ModelConfig } from "../protocol/canonical.js";
import { resolveThinkingPlan } from "../thinking/registry.js";
import { validateModelRequest } from "./validateModelRequest.js";

export type ProviderRequestBody =
  | AnthropicRequestBody
  | GoogleRequestBody
  | OpenAIRequestBody
  | OpenAIResponsesRequestBody;

export function buildModelRequest(
  request: CanonicalModelRequest,
  config: ModelConfig,
): ProviderRequestBody {
  const { provider, model: configured } = validateModelRequest(request, config);
  let model = configured;
  // The independent reviewer has a short deadline. Keep its preference local
  // to this request and respect formats that cannot turn reasoning off.
  if (request.metadata?.purpose === "permission_review" && request.thinking?.mode === "off"
    && request.thinking.enabled === false && configured.thinking) {
    const fast = { ...configured, thinking: { ...configured.thinking, state: "disabled" as const } };
    if (!resolveThinkingPlan(request.thinking, provider, fast).unsupportedReason) model = fast;
  }

  if (provider.protocol === "anthropic") {
    return buildAnthropicRequest(request, model, provider);
  }

  if (provider.protocol === "google") {
    return buildGoogleRequest(request, model);
  }

  if (provider.protocol === "openai-responses") {
    return buildOpenAIResponsesRequest(request, model, provider);
  }

  return buildOpenAIRequest(request, model, provider);
}
