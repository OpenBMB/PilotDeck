import { ModelRequestError } from "./protocol/errors.js";
import { normalizeProviderBaseUrl } from "./normalizeProviderBaseUrl.js";
import { complete, streamModel } from "./streaming/streamModel.js";
import { NATIVE_SUPPORTED_USAGE_MODES } from "./streaming/usageMode.js";
export function createModelRuntime(config, options = {}) {
    const getModel = (providerId, modelId) => {
        const provider = config.providers[providerId];
        if (!provider) {
            throw new ModelRequestError("provider_not_found", `Provider ${providerId} does not exist.`);
        }
        const model = provider.models[modelId];
        if (!model) {
            throw new ModelRequestError("model_not_found", `Model ${modelId} does not exist in provider ${providerId}.`);
        }
        return model;
    };
    return {
        stream: (request, callOptions) => streamModel(request, config, { ...options, ...callOptions }),
        complete: (request, callOptions) => complete(request, config, { ...options, ...callOptions }),
        getSupportedUsageModes: (providerId, expectedGeneration) => expectedGeneration === undefined && config.providers[providerId] ? NATIVE_SUPPORTED_USAGE_MODES : undefined,
        getCapabilities: (providerId, modelId) => getModel(providerId, modelId).capabilities,
        getMultimodal: (providerId, modelId) => getModel(providerId, modelId).multimodal,
        getProviderProtocol: (providerId) => config.providers[providerId]?.protocol,
        getProviderBaseUrl: (providerId) => {
            const url = config.providers[providerId]?.url;
            return url ? normalizeProviderBaseUrl(url) : undefined;
        },
    };
}
