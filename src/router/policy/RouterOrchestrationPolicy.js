import { applyOrchestration } from "../orchestrate/applyOrchestration.js";
/** Native provider preserving config-driven auto-orchestration behavior. */
export function createNativeRouterOrchestrationPolicy(config) {
    return {
        decide(input) {
            const autoOrchestrate = config.autoOrchestrate;
            if (!autoOrchestrate)
                return { mutations: {}, applied: false };
            return applyOrchestration({ config: autoOrchestrate, ...input });
        },
    };
}
