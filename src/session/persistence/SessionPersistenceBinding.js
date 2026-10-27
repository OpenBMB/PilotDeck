export function attachSessionPersistence(runtime, persistence) {
    return runtime.subscribe((entry) => persistence.append(entry), {
        failureMode: "propagate",
        flush: () => persistence.flush(),
    });
}
