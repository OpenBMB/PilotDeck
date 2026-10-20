import type { ModelExecutionPort, ModelMetadataPort, ModelRequestMaterializationPort } from "../../loop/AgentTurnCapabilities.js";
import type { ModelExecutionContext, PreparedModelInvocation } from "../protocol.js";
import type { CanonicalModelRequest } from "../../../model/index.js";

/** 宿主独占的路由生命周期；不暴露给 sidecar 内核。 */
export type HostModelRoutingPort = Readonly<{
  invalidateSticky?(sessionId: string): { previousTier?: string; previousProvider?: string; previousModel?: string; orchestrating?: boolean } | undefined;
  materializeRequest?: ModelRequestMaterializationPort["materializePreparedRequest"];
}>;

export type HostModelModulePort = Readonly<{
  execution: ModelExecutionPort;
  metadata?: ModelMetadataPort;
  materializeRequest?: ModelRequestMaterializationPort["materializePreparedRequest"];
  bindTurn?(input: Readonly<{ sessionId: string; turnId: string }>, execution?: ModelExecutionPort): HostModelModulePort;
}>;

/** 每轮绑定独立的路由状态；流关闭时沿用 sidecar 的档位清理语义。 */
export function createHostModelModule(ports: { model: ModelExecutionPort; metadata?: ModelMetadataPort; routing?: HostModelRoutingPort }): HostModelModulePort {
  const metadata = hasModelMetadata(ports.metadata) ? { metadata: ports.metadata } : {};
  const materialize = ports.routing?.materializeRequest
    ? {
        materializeRequest: (prepared: PreparedModelInvocation, request: CanonicalModelRequest, context?: ModelExecutionContext) =>
          ports.routing!.materializeRequest!.call(ports.routing, prepared, request, context),
      }
    : {};
  if (!ports.routing?.invalidateSticky) {
    return Object.freeze({ execution: ports.model, ...metadata, ...materialize });
  }
  return Object.freeze({
    execution: ports.model,
    ...metadata,
    ...materialize,
    bindTurn: ({ sessionId }, recordingExecution?: ModelExecutionPort) => {
      const model = recordingExecution ?? ports.model;
      const sticky = ports.routing!.invalidateSticky!(sessionId);
      let previousTier = sticky?.previousTier;
      const routeMetadata = (): Record<string, unknown> | undefined => {
        if (sticky) {
          return {
            ...(previousTier ? { previousTier } : {}),
            ...(sticky.previousProvider ? { previousProvider: sticky.previousProvider } : {}),
            ...(sticky.previousModel ? { previousModel: sticky.previousModel } : {}),
          };
        }
        return previousTier ? { previousTier } : undefined;
      };
      const execution: ModelExecutionPort = Object.freeze({
        ...(model.usageMode ? { usageMode: model.usageMode } : {}),
        ...(model.preparedUsageModes ? { preparedUsageModes: model.preparedUsageModes } : {}),
        ...(model.queryInvocationAccounting
          ? { queryInvocationAccounting: model.queryInvocationAccounting.bind(model) }
          : {}),
        ...(model.consumeAccounting
          ? { consumeAccounting: model.consumeAccounting.bind(model) }
          : {}),
        settleInvocation: model.settleInvocation?.bind(model),
        validateSelection: model.validateSelection?.bind(model),
        prepare: ({ request, context, usageModes }) => model.prepare.call(model, {
          request,
          ...(usageModes ? { usageModes } : {}),
          context: {
            ...context,
            ...(routeMetadata()
              ? { metadata: { ...context.metadata, ...routeMetadata() } }
              : {}),
          },
        }),
        async *stream(input) {
          try {
            yield* model.stream.call(model, input);
          } finally {
            if (!sticky?.orchestrating) previousTier = undefined;
          }
        },
      });
      return Object.freeze({ execution, ...metadata, ...materialize });
    },
  });
}

function hasModelMetadata(metadata: ModelMetadataPort | undefined): metadata is ModelMetadataPort {
  return metadata?.getModelMaxContextTokens !== undefined
    || metadata?.getModelMaxOutputTokens !== undefined
    || metadata?.getModelTokenLimits !== undefined
    || metadata?.getModelProtocol !== undefined
    || metadata?.getModelSupportsPromptCache !== undefined;
}
