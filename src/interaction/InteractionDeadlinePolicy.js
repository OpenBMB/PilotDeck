/**
 * Native profile provider. Values are normalized once at composition time so
 * every consumer of the same scope observes identical timeout semantics.
 */
export function createStaticInteractionDeadlinePolicy(options = {}) {
    const timeoutByKind = {
        permission: normalizeTimeout(options.permissionTimeoutMs),
        question: normalizeTimeout(options.questionTimeoutMs),
    };
    return {
        resolve: ({ kind }) => timeoutByKind[kind],
    };
}
function normalizeTimeout(timeoutMs) {
    if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs < 0)
        return undefined;
    return Math.floor(timeoutMs);
}
