import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  CanonicalModelResponse,
  ModelConfig,
  ModelProtocol,
  CanonicalUsageMode,
} from "./protocol/canonical.js";
import type { ModelCapabilities } from "./protocol/capabilities.js";
import { ModelRequestError } from "./protocol/errors.js";
import type { MultimodalConstraints } from "./protocol/multimodal.js";
import { normalizeProviderBaseUrl } from "./normalizeProviderBaseUrl.js";
import { complete, streamModel, type ModelRuntimeOptions } from "./streaming/streamModel.js";
import { NATIVE_SUPPORTED_USAGE_MODES } from "./streaming/usageMode.js";

export interface ModelRuntime {
  stream(request: CanonicalModelRequest, options?: ModelRuntimeOptions): AsyncIterable<CanonicalModelEvent>;
  complete(request: CanonicalModelRequest, options?: ModelRuntimeOptions): Promise<CanonicalModelResponse>;
  getCapabilities(providerId: string, modelId: string): ModelCapabilities;
  getMultimodal(providerId: string, modelId: string): MultimodalConstraints;
  getProviderProtocol(providerId: string): ModelProtocol | undefined;
  getProviderBaseUrl(providerId: string): string | undefined;
  getProviderGeneration?(providerId: string): number | undefined;
  getSupportedUsageModes?(providerId: string, expectedGeneration?: number): readonly CanonicalUsageMode[] | undefined;
}

export function createModelRuntime(
  config: ModelConfig,
  options: ModelRuntimeOptions = {},
): ModelRuntime {
  const getModel = (providerId: string, modelId: string) => {
    const provider = config.providers[providerId];
    if (!provider) {
      throw new ModelRequestError("provider_not_found", `Provider ${providerId} does not exist.`);
    }

    const model = provider.models[modelId];
    if (!model) {
      throw new ModelRequestError(
        "model_not_found",
        `Model ${modelId} does not exist in provider ${providerId}.`,
      );
    }

    return model;
  };

  return {
    stream: (request, callOptions) => streamModel(request, config, { ...options, ...callOptions }),
    complete: (request, callOptions) => complete(request, config, { ...options, ...callOptions }),
    getSupportedUsageModes: (providerId, expectedGeneration) =>
      expectedGeneration === undefined && config.providers[providerId] ? NATIVE_SUPPORTED_USAGE_MODES : undefined,
    getCapabilities: (providerId, modelId) => getModel(providerId, modelId).capabilities,
    getMultimodal: (providerId, modelId) => getModel(providerId, modelId).multimodal,
    getProviderProtocol: (providerId) => config.providers[providerId]?.protocol,
    getProviderBaseUrl: (providerId) => {
      const url = config.providers[providerId]?.url;
      return url ? normalizeProviderBaseUrl(url) : undefined;
    },
  };
}
