import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  CanonicalModelResponse,
  ModelConfig,
  ModelProtocol,
} from "./protocol/canonical.js";
import type { ModelCapabilities } from "./protocol/capabilities.js";
import { ModelRequestError } from "./protocol/errors.js";
import type { MultimodalConstraints } from "./protocol/multimodal.js";
import { normalizeProviderBaseUrl } from "./normalizeProviderBaseUrl.js";
import { complete, streamModel, type ModelRuntimeOptions } from "./streaming/streamModel.js";

export interface ModelRuntime {
  stream(request: CanonicalModelRequest, options?: ModelRuntimeOptions): AsyncIterable<CanonicalModelEvent>;
  complete(request: CanonicalModelRequest, options?: ModelRuntimeOptions): Promise<CanonicalModelResponse>;
  getCapabilities(providerId: string, modelId: string): ModelCapabilities;
  getMultimodal(providerId: string, modelId: string): MultimodalConstraints;
  getProviderProtocol(providerId: string): ModelProtocol | undefined;
  getProviderBaseUrl(providerId: string): string | undefined;
}

export function createModelRuntime(
  config: ModelConfig,
  options: Omit<ModelRuntimeOptions, "cacheAffinity"> = {},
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

  // The runtime is shared. Only a caller can grant a route for an individual request.
  const forCall = (call?: ModelRuntimeOptions) => ({ ...options, ...call, cacheAffinity: call?.cacheAffinity });
  return {
    stream: (request, callOptions) => streamModel(request, config, forCall(callOptions)),
    complete: (request, callOptions) => complete(request, config, forCall(callOptions)),
    getCapabilities: (providerId, modelId) => getModel(providerId, modelId).capabilities,
    getMultimodal: (providerId, modelId) => getModel(providerId, modelId).multimodal,
    getProviderProtocol: (providerId) => config.providers[providerId]?.protocol,
    getProviderBaseUrl: (providerId) => {
      const url = config.providers[providerId]?.url;
      return url ? normalizeProviderBaseUrl(url) : undefined;
    },
  };
}
