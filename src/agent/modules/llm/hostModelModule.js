/** 每轮绑定独立的路由状态；流关闭时沿用 sidecar 的档位清理语义。 */
export function createHostModelModule(ports) {
    const metadata = hasModelMetadata(ports.metadata) ? { metadata: ports.metadata } : {};
    const materialize = ports.routing?.materializeRequest
        ? {
            materializeRequest: (prepared, request, context) => ports.routing.materializeRequest.call(ports.routing, prepared, request, context),
        }
        : {};
    if (!ports.routing?.invalidateSticky) {
        return Object.freeze({ execution: ports.model, ...metadata, ...materialize });
    }
    return Object.freeze({
        execution: ports.model,
        ...metadata,
        ...materialize,
        bindTurn: ({ sessionId }, recordingExecution) => {
            const model = recordingExecution ?? ports.model;
            const sticky = ports.routing.invalidateSticky(sessionId);
            let previousTier = sticky?.previousTier;
            const routeMetadata = () => {
                if (sticky) {
                    return {
                        ...(previousTier ? { previousTier } : {}),
                        ...(sticky.previousProvider ? { previousProvider: sticky.previousProvider } : {}),
                        ...(sticky.previousModel ? { previousModel: sticky.previousModel } : {}),
                    };
                }
                return previousTier ? { previousTier } : undefined;
            };
            const execution = Object.freeze({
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
                    }
                    finally {
                        if (!sticky?.orchestrating)
                            previousTier = undefined;
                    }
                },
            });
            return Object.freeze({ execution, ...metadata, ...materialize });
        },
    });
}
function hasModelMetadata(metadata) {
    return metadata?.getModelMaxContextTokens !== undefined
        || metadata?.getModelMaxOutputTokens !== undefined
        || metadata?.getModelTokenLimits !== undefined
        || metadata?.getModelProtocol !== undefined
        || metadata?.getModelSupportsPromptCache !== undefined;
}
