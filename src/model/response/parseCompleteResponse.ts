import type { CanonicalModelResponse, ProviderConfig } from "../protocol/canonical.js";
import { ModelProviderError } from "../protocol/errors.js";
import { normalizeModelError } from "../errors/normalizeModelError.js";
import { isExpectedProviderResponseShape } from "../providerEndpoint.js";
import { parseModelResponse } from "./parseModelResponse.js";

/** 防止宽松的协议解析器把错误对象或其他 JSON 解析成空成功。 */
export function parseCompleteResponse(provider: ProviderConfig, raw: unknown): CanonicalModelResponse {
  const record = raw && typeof raw === "object" ? raw as Record<string, unknown> : undefined;
  if (record?.error || record?.type === "error" || record?.status === "failed") {
    throw new ModelProviderError(normalizeModelError(provider.id, provider.protocol, raw));
  }
  if (!isExpectedProviderResponseShape(provider.protocol, raw) || !hasCompletionPayload(provider, record!)) {
    throw new ModelProviderError({
      provider: provider.id, protocol: provider.protocol, code: "invalid_response",
      message: "Provider returned an invalid completion response.", retryable: false, raw,
    });
  }
  return parseModelResponse(provider.protocol, raw, provider.id);
}

function hasCompletionPayload(provider: ProviderConfig, record: Record<string, unknown>): boolean {
  switch (provider.protocol) {
    case "openai": {
      const choice = Array.isArray(record.choices) ? record.choices[0] : undefined;
      return Boolean(choice?.message && typeof choice.message === "object" && !Array.isArray(choice.message));
    }
    case "anthropic":
      return Array.isArray(record.content);
    case "openai-responses":
      return Array.isArray(record.output) || typeof record.output_text === "string";
    case "google":
      return Array.isArray(record.candidates);
  }
}
