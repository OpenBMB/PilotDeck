import { logCatch } from "./catchLogging.js";
const PROMPT_DEPENDENT_TOOL_NAMES = new Set([
    "enter_plan_mode",
]);
export function requiresPromptCapability(tool, input) {
    if (PROMPT_DEPENDENT_TOOL_NAMES.has(tool.name)) {
        return true;
    }
    try {
        return tool.requiresUserInteraction?.(input) === true;
    }
    catch (caughtError) {
        logCatch("debug", "tool.userInteractionConstraints.requiresPromptCapability.catch16", caughtError);
        return false;
    }
}
