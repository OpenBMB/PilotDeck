/** Normalize adapter input without changing the existing `0ms` semantics. */
export function normalizeInteractionTimeout(timeoutMs) {
    if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs < 0)
        return undefined;
    return Math.floor(timeoutMs);
}
/** Canonical outcome used when an interaction deadline expires. */
export function interactionTimeoutOutcome() {
    return "timeout";
}
