/**
 * In-process pending-request store for elicitation round-trips. Per-session.
 *
 * Behaviour parity with the legacy upstream elicitation handler:
 *   - One bus per session — concurrent tool calls within a session share the
 *     same map.
 *   - Each entry tracks `(resolve, reject, signal-listener)` so an aborted
 *     turn rejects pending askUser() calls instead of leaking them.
 *   - The bus is intentionally untyped about transport: callers (gateway,
 *     channel) own their own event/payload shapes and just use the bus to
 *     bridge promise-resolution.
 */
import { createNativeInteractionReconnectPort, } from "../../interaction/index.js";
/**
 * Per-process registry: one map per `sessionKey`.
 * Singleton lifetime — owned by the `InProcessGateway`.
 */
export class GatewayElicitationBus {
    reconnectPort;
    bySession = new Map();
    registrations = new WeakMap();
    reconnectRegistrations = new WeakMap();
    disposed = false;
    constructor(reconnectPort = createNativeInteractionReconnectPort()) {
        this.reconnectPort = reconnectPort;
    }
    register(sessionKey, entry, options = {}) {
        if (this.disposed)
            throw new Error("Elicitation bus is disposed.");
        let bucket = this.bySession.get(sessionKey);
        if (!bucket) {
            bucket = new Map();
            this.bySession.set(sessionKey, bucket);
        }
        if (bucket.has(entry.requestId)) {
            throw new Error(`Elicitation request ${entry.requestId} is already pending for session ${sessionKey}.`);
        }
        const reconnectRegistration = this.reconnectPort.register({
            ownerId: sessionKey,
            requestId: entry.requestId,
            kind: "question",
            toolCallId: entry.toolCallId,
            toolName: entry.toolName,
            ...(options.payload !== undefined ? { payload: options.payload } : {}),
        });
        bucket.set(entry.requestId, entry);
        let active = true;
        const deactivate = () => {
            active = false;
        };
        this.registrations.set(entry, deactivate);
        this.reconnectRegistrations.set(entry, reconnectRegistration);
        return {
            get active() {
                return active;
            },
            dispose: () => {
                if (!active)
                    return;
                deactivate();
                reconnectRegistration.dispose();
                const current = this.bySession.get(sessionKey);
                if (current?.get(entry.requestId) !== entry)
                    return;
                current.delete(entry.requestId);
                if (current.size === 0)
                    this.bySession.delete(sessionKey);
            },
        };
    }
    /** Returns the matching entry and removes it from the bucket. */
    consume(sessionKey, requestId, binding) {
        if (binding && !this.reconnectPort.isCurrent(sessionKey, "question", requestId, binding))
            return undefined;
        const bucket = this.bySession.get(sessionKey);
        if (!bucket)
            return undefined;
        const entry = bucket.get(requestId);
        if (!entry)
            return undefined;
        bucket.delete(requestId);
        this.registrations.get(entry)?.();
        this.reconnectRegistrations.get(entry)?.dispose();
        if (bucket.size === 0)
            this.bySession.delete(sessionKey);
        return entry;
    }
    /** True while a host response is still expected for this request. */
    hasPending(sessionKey, requestId) {
        return this.bySession.get(sessionKey)?.has(requestId) ?? false;
    }
    /**
     * Reject and drop every pending entry for a session. Called when a turn
     * ends (success / error / abort) so leaked askUser promises are surfaced
     * with a clear reason rather than hanging indefinitely.
     */
    rejectSession(sessionKey, reason) {
        const bucket = this.bySession.get(sessionKey);
        if (!bucket)
            return;
        this.bySession.delete(sessionKey);
        const errors = [];
        for (const entry of [...bucket.values()]) {
            try {
                this.registrations.get(entry)?.();
                this.reconnectRegistrations.get(entry)?.dispose();
            }
            catch (error) {
                errors.push(error);
            }
            try {
                entry.reject(new Error(reason));
            }
            catch (error) {
                errors.push(error);
            }
        }
        if (errors.length)
            throw new AggregateError(errors, "Failed to reject elicitation requests.");
    }
    /** For tests / debugging. */
    pendingCount(sessionKey) {
        return this.bySession.get(sessionKey)?.size ?? 0;
    }
    hasPendingSession(sessionKey) {
        return this.pendingCount(sessionKey) > 0;
    }
    /** Reject every pending host round-trip before the Gateway owner exits. */
    dispose(reason = "gateway_disposed") {
        this.disposed = true;
        const errors = [];
        for (const sessionKey of [...this.bySession.keys()]) {
            try {
                this.rejectSession(sessionKey, reason);
            }
            catch (error) {
                errors.push(error);
            }
        }
        if (errors.length)
            throw new AggregateError(errors, "Failed to dispose elicitation requests.");
    }
    reconnect(sessionKey, next, previous) {
        return this.reconnectPort.reconnect(sessionKey, next, previous);
    }
    snapshot(sessionKey) {
        return this.reconnectPort.snapshot(sessionKey).filter((request) => request.kind === "question");
    }
    disconnect(sessionKey, binding) {
        return this.reconnectPort.disconnect(sessionKey, binding);
    }
    currentBinding(sessionKey) {
        return this.reconnectPort.currentBinding(sessionKey);
    }
}
