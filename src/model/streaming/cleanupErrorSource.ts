const modelCleanupFailures = new WeakSet<object>();

/** Mark one native cleanup error without changing its public shape or identity. */
export function markModelCleanupFailure<T>(error: T): T {
  if ((typeof error === "object" && error !== null) || typeof error === "function") {
    modelCleanupFailures.add(error as object);
  }
  return error;
}

/** True only for error objects marked at the native cleanup boundary. */
export function isModelCleanupFailure(error: unknown): boolean {
  return ((typeof error === "object" && error !== null) || typeof error === "function")
    && modelCleanupFailures.has(error as object);
}
