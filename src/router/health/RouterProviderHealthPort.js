import { ProviderHealthTracker } from "./ProviderHealthTracker.js";
/**
 * Native provider for per-session, generation-aware provider circuits.
 *
 * A RouterRuntime owns this provider unless application composition injects
 * one. `dispose()` drops only volatile circuit observations; it never changes
 * model-provider, Router, Session, or transport state.
 */
export function createNativeRouterProviderHealthPort(options = {}) {
    const trackers = new Map();
    const now = options.now ?? Date.now;
    const trackerFor = (input) => {
        let tracker = trackers.get(input.sessionId);
        if (!tracker) {
            tracker = new ProviderHealthTracker({ now });
            trackers.set(input.sessionId, tracker);
        }
        return tracker;
    };
    const providerKey = (input) => `${input.providerId}\u0000${input.providerGeneration ?? "legacy"}`;
    return {
        shouldSkip(input) {
            return trackerFor(input).shouldSkip(providerKey(input));
        },
        recordFailure(input) {
            trackerFor(input).recordFailure(providerKey(input));
        },
        recordSuccess(input) {
            trackerFor(input).recordSuccess(providerKey(input));
        },
        dispose() {
            trackers.clear();
        },
    };
}
