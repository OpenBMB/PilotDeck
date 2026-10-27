import { resolveRuntimeContextSurface, } from "../context/index.js";
import { resolveInteractionProfile, } from "../interaction/index.js";
import { resolveSandboxMode, } from "../tool/execution-world/SandboxPort.js";
/** Resolve native provider selections from one agent configuration snapshot. */
export function resolvePilotDeckRuntimeProfile(input) {
    const selectedInteraction = input.interactionProfileOverride
        ?? (input.autoElicitation ? "headless" : input.agent.interactionProfile);
    return {
        sandboxMode: resolveSandboxMode(input.agent.sandboxMode),
        runtimeContextSurface: resolveRuntimeContextSurface(input.agent.runtimeContextSurface),
        interaction: resolveInteractionProfile(selectedInteraction),
    };
}
