const modelCleanupFailures = new WeakSet();
/** Mark one native cleanup error without changing its public shape or identity. */
export function markModelCleanupFailure(error) {
    if ((typeof error === "object" && error !== null) || typeof error === "function") {
        modelCleanupFailures.add(error);
    }
    return error;
}
/** True only for error objects marked at the native cleanup boundary. */
export function isModelCleanupFailure(error) {
    return ((typeof error === "object" && error !== null) || typeof error === "function")
        && modelCleanupFailures.has(error);
}
