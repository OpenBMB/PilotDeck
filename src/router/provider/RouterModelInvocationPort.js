import { copySupportedUsageModes } from "../../model/streaming/usageMode.js";
/** Native provider adapter around the existing ModelRuntime implementation. */
export function createNativeRouterModelInvocationPort(runtime) {
    return {
        stream: (request, options) => runtime.stream(request, options),
        complete: (request, options) => runtime.complete(request, options),
        getCapabilities: (providerId, modelId) => runtime.getCapabilities(providerId, modelId),
        getMultimodal: (providerId, modelId) => runtime.getMultimodal(providerId, modelId),
        getProviderProtocol: (providerId) => runtime.getProviderProtocol(providerId),
        getProviderBaseUrl: (providerId) => runtime.getProviderBaseUrl(providerId),
        ...(runtime.getProviderGeneration ? { getProviderGeneration: runtime.getProviderGeneration.bind(runtime) } : {}),
        ...(runtime.getSupportedUsageModes ? {
            getSupportedUsageModes: (providerId, expectedGeneration) => copySupportedUsageModes(runtime.getSupportedUsageModes(providerId, expectedGeneration)),
        } : {}),
    };
}
/**
 * Consumer adapter for the route-provider registry. It deliberately does not
 * expose `dispose`: application composition owns registry teardown, while a
 * Router shutdown only releases Router-owned policies.
 */
export function createRegistryRouterModelInvocationPort(registry) {
    return {
        stream: (request, options) => registry.stream(request, options),
        complete: (request, options) => registry.complete(request, options),
        getCapabilities: (providerId, modelId) => registry.getCapabilities(providerId, modelId),
        getMultimodal: (providerId, modelId) => registry.getMultimodal(providerId, modelId),
        getProviderProtocol: (providerId) => registry.getProviderProtocol(providerId),
        getProviderBaseUrl: (providerId) => registry.getProviderBaseUrl(providerId),
        getProviderGeneration: (providerId) => registry.getProviderGeneration(providerId),
        getSupportedUsageModes: (providerId, expectedGeneration) => registry.getSupportedUsageModes(providerId, expectedGeneration),
    };
}
