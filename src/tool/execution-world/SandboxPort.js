/** Vocabulary for per-invocation filesystem confinement policy. */
export const SANDBOX_MODES = ["read-only", "workspace-write", "danger-full-access"];
/** Native and application-profile fallback when no sandbox mode is selected. */
export const DEFAULT_SANDBOX_MODE = "danger-full-access";
export function isSandboxMode(value) {
    return typeof value === "string" && SANDBOX_MODES.some((mode) => mode === value);
}
export function resolveSandboxMode(value, fallback = DEFAULT_SANDBOX_MODE) {
    return isSandboxMode(value) ? value : fallback;
}
export class SandboxUnavailableError extends Error {
    code = "sandbox_unavailable";
    constructor(mode) {
        super(`Sandbox mode ${mode} is requested but no enforcing sandbox provider is available.`);
        this.name = "SandboxUnavailableError";
    }
}
