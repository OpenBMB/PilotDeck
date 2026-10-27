import { stripSubagentTagFromMessages } from "../scenario/subagentDetector.js";
import { logCatch } from "../../telemetry/catchLog.js";
/** Native provider preserving cache-plan, subagent-tag, and model-cap behavior. */
export function createNativeRouterRequestMaterializer(modelRuntime) {
    return {
        materialize(decision, request) {
            let messages = decision.requestPatch?.messages ?? request.messages;
            if (decision.mutations.subagentTagStripped) {
                messages = stripSubagentTagFromMessages(messages);
            }
            const routedCachePlan = request.cachePlan &&
                (request.cachePlan.provider === undefined || request.cachePlan.provider === decision.provider) &&
                (request.cachePlan.model === undefined || request.cachePlan.model === decision.model)
                ? request.cachePlan
                : undefined;
            return clampMaxOutputTokensToModelCap({
                ...request,
                ...decision.requestPatch,
                provider: decision.provider,
                model: decision.model,
                messages,
                cacheBreakpoints: request.cachePlan !== undefined
                    ? routedCachePlan?.messages
                    : request.cacheBreakpoints,
                cachePlan: routedCachePlan,
            }, modelRuntime);
        },
    };
}
export function clampMaxOutputTokensToModelCap(request, modelRuntime) {
    const requested = request.maxOutputTokens;
    if (requested === undefined) {
        return request;
    }
    try {
        const cap = modelRuntime.getCapabilities(request.provider, request.model).maxOutputTokens;
        if (Number.isFinite(cap) && cap > 0 && requested > cap) {
            return { ...request, maxOutputTokens: cap };
        }
    }
    catch (error) {
        logCatch("debug", "router.materialize.model_capabilities", error, { providerId: request.provider, modelId: request.model });
        // Unknown provider/model — let validateModelRequest surface the real error.
    }
    return request;
}
