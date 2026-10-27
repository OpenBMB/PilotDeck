export function emptyLifecycleDispatchResult() {
    return {
        effects: [],
        messages: [],
        events: [],
        blockingErrors: [],
        nonBlockingErrors: [],
        pendingAsyncHooks: [],
    };
}
