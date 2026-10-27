import { SessionRouterStore, } from "./SessionRouterStore.js";
/**
 * Creates the native volatile routing-state provider. It is intentionally
 * backed by the existing bounded/TTL SessionRouterStore implementation.
 */
export function createNativeRouterSessionStateProvider(options = {}) {
    return new SessionRouterStore(options);
}
