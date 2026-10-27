import { createStructuredOutputPolicy } from "./builtin/structuredOutputPolicy.js";
import { createModelCalibrationPolicy } from "./builtin/modelCalibrationPolicy.js";
import { createCompactionPolicy } from "./builtin/compactionPolicy.js";
import { createRecoveryPolicies } from "./builtin/recoveryPolicies.js";
import { expandedLoopPlugins } from "./config.js";
import { hostAdapters } from "./builtin/hostAdapters.js";
export function assembleLoopPlugins(env, budget, external) {
    const selected = expandedLoopPlugins(env.config.agentLoop);
    const recovery = createRecoveryPolicies(new Set(selected.map(p => p.id)), env);
    const factories = {
        "pilotdeck.auto-compact": () => createCompactionPolicy(env),
        "pilotdeck.model-calibration": () => createModelCalibrationPolicy(env, budget),
        "pilotdeck.structured-output": () => createStructuredOutputPolicy(env),
    };
    const definitions = selected.filter(entry => entry.id !== "pilotdeck.model-state").map(entry => {
        const plugin = recovery.find(p => p.id === entry.id) ?? external.find(p => p.id === entry.id);
        if (plugin)
            return plugin;
        const create = factories[entry.id];
        if (!create)
            throw new Error(`Missing AgentLoop plugin: ${entry.id}`);
        return { id: entry.id, apiVersion: 2, create };
    });
    const stateOwner = { id: "pilotdeck.model-state", apiVersion: 2, create: () => ({
            order: { requestRouted: { after: definitions.map(p => p.id) } },
            hooks: { requestRouted: view => {
                    const request = env.modelState.applyTokenCapsToRequest(structuredClone(view.request), view.prepared.provider, view.prepared.model);
                    env.modelState.consumeAttemptOutputCap(view.prepared.provider, view.prepared.model);
                    return { effects: [{ type: "request", request }] };
                } },
            snapshot: () => ({ version: 1, value: JSON.parse(JSON.stringify(env.modelState.snapshotModelSessionState())) }),
        }) };
    return [...hostAdapters(env, definitions.map(p => p.id)), ...(selected.some(p => p.id.startsWith("pilotdeck.")) ? [stateOwner] : []), ...definitions];
}
