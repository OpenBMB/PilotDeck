import { logLoopCatch } from "../loop/catchLogging.js";
export function resolveRoutedModelMaxContextTokens(input) {
    if (input.agentMaxContextTokens !== undefined &&
        input.provider === input.agentModel.provider &&
        input.model === input.agentModel.model) {
        return input.agentMaxContextTokens;
    }
    try {
        return input.modelRuntime.getCapabilities(input.provider, input.model).maxContextTokens;
    }
    catch (error) {
        logLoopCatch("agent-model:context-window-probe", error, "debug");
        return undefined;
    }
}
