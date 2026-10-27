/** Permission policies accepted by runtime and transport consumers. */
export const PERMISSION_MODES = ["default", "plan", "bypassPermissions"];
/** Compatibility fallback used when a caller does not explicitly choose a policy. */
export const DEFAULT_PERMISSION_MODE = "default";
export function isPermissionMode(value) {
    return typeof value === "string" && PERMISSION_MODES.some((mode) => mode === value);
}
export function emptyPermissionRuleSet() {
    return {
        allow: [],
        deny: [],
        ask: [],
    };
}
export function createDefaultPermissionContext(options) {
    return {
        mode: options.mode ?? DEFAULT_PERMISSION_MODE,
        canPrompt: options.canPrompt ?? false,
        ...(options.policyCanPrompt === false ? { policyCanPrompt: false } : {}),
        bypassAvailable: options.bypassAvailable ?? false,
        ...(options.acceptEdits !== undefined ? { acceptEdits: options.acceptEdits } : {}),
        cwd: options.cwd,
        additionalWorkingDirectories: options.additionalWorkingDirectories ?? [],
        ...(options.planDirectoryPath ? { planDirectoryPath: options.planDirectoryPath } : {}),
        rules: {
            ...emptyPermissionRuleSet(),
            ...options.rules,
        },
    };
}
