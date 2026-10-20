import type { ModelRuntime } from "../../model/index.js";
import { type ModelInvocationProviderRegistry } from "../../model/index.js";
import type { ModelInvokerPort } from "../../agent/modules/protocol.js";
import { copySupportedUsageModes } from "../../model/streaming/usageMode.js";
import type { JudgeInvokerForExecution } from "./JudgeAccountingScope.js";

/** DSH-style invocation Definition consumed by RouterRuntime. */
export type RouterModelInvocationPort = Pick<
  ModelRuntime,
  "stream" | "getCapabilities" | "getMultimodal" | "getProviderProtocol" | "getProviderBaseUrl"
> & {
  /** Present when this invocation provider can also serve the token-saver judge. */
  complete?: ModelRuntime["complete"];
  /** Current route generation when the provider has replacement lifecycle. */
  getProviderGeneration?(providerId: string): number | undefined;
  getSupportedUsageModes?: ModelRuntime["getSupportedUsageModes"];
  dispose?(): void | Promise<void>;
};

/**
 * Narrow judge consumer contract. A direct judge may use the prepared model
 * port; legacy complete-only callers remain supported by the classifier.
 */
export type RouterJudgeInvocationPort = {
  forExecution?: JudgeInvokerForExecution;
  complete?: ModelRuntime["complete"];
  prepare?: ModelInvokerPort["prepare"];
  stream?: ModelInvokerPort["stream"];
  settleInvocation?: ModelInvokerPort["settleInvocation"];
};

/** Native provider adapter around the existing ModelRuntime implementation. */
export function createNativeRouterModelInvocationPort(
  runtime: ModelRuntime,
): RouterModelInvocationPort {
  return {
    stream: (request, options) => runtime.stream(request, options),
    complete: (request, options) => runtime.complete(request, options),
    getCapabilities: (providerId, modelId) => runtime.getCapabilities(providerId, modelId),
    getMultimodal: (providerId, modelId) => runtime.getMultimodal(providerId, modelId),
    getProviderProtocol: (providerId) => runtime.getProviderProtocol(providerId),
    getProviderBaseUrl: (providerId) => runtime.getProviderBaseUrl(providerId),
    ...(runtime.getProviderGeneration ? { getProviderGeneration: runtime.getProviderGeneration.bind(runtime) } : {}),
    ...(runtime.getSupportedUsageModes ? {
      getSupportedUsageModes: (providerId: string, expectedGeneration?: number) =>
        copySupportedUsageModes(runtime.getSupportedUsageModes!(providerId, expectedGeneration)),
    } : {}),
  };
}

/**
 * Consumer adapter for the route-provider registry. It deliberately does not
 * expose `dispose`: application composition owns registry teardown, while a
 * Router shutdown only releases Router-owned policies.
 */
export function createRegistryRouterModelInvocationPort(
  registry: ModelInvocationProviderRegistry,
): RouterModelInvocationPort {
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
