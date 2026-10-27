export const RUNTIME_CONTEXT_SURFACES = ["system_prompt", "user_message"];
/** Default projection preserves the native owner system-prompt surface. */
export const DEFAULT_RUNTIME_CONTEXT_SURFACE = "system_prompt";
/** Direct ContextRuntime compatibility default. */
export const LEGACY_RUNTIME_CONTEXT_SURFACE = "system_prompt";
export function isRuntimeContextSurface(value) {
    return value === "system_prompt" || value === "user_message";
}
export function resolveRuntimeContextSurface(value, fallback = DEFAULT_RUNTIME_CONTEXT_SURFACE) {
    return isRuntimeContextSurface(value) ? value : fallback;
}
