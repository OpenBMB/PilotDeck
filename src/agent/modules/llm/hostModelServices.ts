import type { HostModelRoutingPort } from "./hostModelModule.js";
import type { AgentRuntimeDependencies } from "../../runtime/AgentRuntimeDependencies.js";
import type { AuxiliaryModelPort, ModelBudgetPort, ModelMetadataPort } from "../../loop/AgentTurnCapabilities.js";

/** 宿主模型模块直接装配路由、计量及辅助模型服务，不经过循环 capabilities 聚合。 */
export function createHostModelServices(dependencies: Pick<AgentRuntimeDependencies,
  "ports" | "router" | "tokenAccounting" | "getModelMaxContextTokens" | "getModelMaxOutputTokens"
  | "getModelTokenLimits" | "getModelProtocol" | "getModelSupportsPromptCache"
>, cwd: string): {
  metadata: ModelMetadataPort;
  budget?: ModelBudgetPort;
  routing?: HostModelRoutingPort;
  auxiliary?: AuxiliaryModelPort;
} {
  const { router, tokenAccounting, ports } = dependencies;
  const metadata = ports?.metadata ?? Object.freeze({
    getModelMaxContextTokens: dependencies.getModelMaxContextTokens,
    getModelMaxOutputTokens: dependencies.getModelMaxOutputTokens,
    getModelTokenLimits: dependencies.getModelTokenLimits,
    getModelProtocol: dependencies.getModelProtocol,
    getModelSupportsPromptCache: dependencies.getModelSupportsPromptCache,
  });
  const budget = ports?.budget ?? (tokenAccounting || router?.estimateUsageCost ? Object.freeze({
    ...(tokenAccounting?.estimateRequestInput ? {
      estimateRequestInput: tokenAccounting.estimateRequestInput.bind(tokenAccounting),
    } : {}),
    ...(tokenAccounting?.evaluateRequestBudget ? {
      evaluateRequestBudget: tokenAccounting.evaluateRequestBudget.bind(tokenAccounting),
    } : {}),
    ...(router?.estimateUsageCost ? { estimateUsageCost: router.estimateUsageCost.bind(router) } : {}),
  }) : undefined);
  const routing: HostModelRoutingPort | undefined = ports?.routing ? {
    invalidateSticky: ports.routing.invalidateSticky?.bind(ports.routing),
    ...(ports.routing.materializeRequest ? {
      materializeRequest: (prepared, request) => ports.routing!.materializeRequest!(prepared.opaque as never, request),
    } : {}),
  } : router ? {
    invalidateSticky: router.invalidateSticky?.bind(router),
    materializeRequest: (prepared, request) => router.materializeRequest
      ? router.materializeRequest(prepared.opaque as never, request)
      : { ...request, provider: prepared.provider, model: prepared.model },
  } : undefined;
  const auxiliary: AuxiliaryModelPort | undefined = ports?.auxiliaryModel ?? (router ? {
    stream: () => { throw new Error("Host auxiliary model requires a turn binding."); },
    forTurn: context => ({
      stream: (request, signal) => router.stream(request, {
        sessionId: context.sessionId,
        turnId: context.turnId,
        projectPath: context.projectPath ?? cwd,
        abortSignal: signal,
        isMainAgent: false,
      }),
    }),
  } : undefined);
  return { metadata, budget, routing, auxiliary };
}
