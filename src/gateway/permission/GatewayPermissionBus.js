/**
 * In-process pending-request store for Web permission round-trips.
 *
 * Mirrors {@link import("../elicitation/GatewayElicitationBus.js").GatewayElicitationBus}
 * but for `permission_request` events: a tool that needs UI confirmation
 * registers a pending entry; the Web UI eventually calls
 * `Gateway.permissionDecide({ requestId, decision })` and the bus resolves.
 *
 * One bus per process, keyed by `sessionKey`. Pending entries are dropped
 * (rejected) when the turn ends so leaked promises do not hang.
 */
import { createNativeInteractionReconnectPort, } from "../../interaction/index.js";
export class GatewayPermissionBus {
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
            throw new Error("Gateway permission bus is disposed.");
        let bucket = this.bySession.get(sessionKey);
        if (!bucket) {
            bucket = new Map();
            this.bySession.set(sessionKey, bucket);
        }
        if (bucket.has(entry.requestId)) {
            throw new Error(`Permission request ${entry.requestId} is already pending for session ${sessionKey}.`);
        }
        const reconnectRegistration = this.reconnectPort.register({
            ownerId: sessionKey,
            requestId: entry.requestId,
            kind: "permission",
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
                const current = this.bySession.get(sessionKey);
                if (current?.get(entry.requestId) === entry) {
                    current.delete(entry.requestId);
                    if (current.size === 0)
                        this.bySession.delete(sessionKey);
                }
                reconnectRegistration.dispose();
            },
        };
    }
    consume(sessionKey, requestId, binding) {
        if (binding && !this.reconnectPort.isCurrent(sessionKey, "permission", requestId, binding))
            return undefined;
        const bucket = this.bySession.get(sessionKey);
        if (!bucket)
            return undefined;
        const entry = bucket.get(requestId);
        if (!entry)
            return undefined;
        bucket.delete(requestId);
        this.registrations.get(entry)?.();
        if (bucket.size === 0)
            this.bySession.delete(sessionKey);
        this.reconnectRegistrations.get(entry)?.dispose();
        return entry;
    }
    hasPending(sessionKey, requestId) {
        return this.bySession.get(sessionKey)?.has(requestId) ?? false;
    }
    rejectSession(sessionKey, reason) {
        this.settleSession(sessionKey, entry => entry.reject(new Error(reason)));
    }
    /**
     * Close every pending permission as a deterministic deny. Permission
     * requests guard side effects, so session/turn teardown must not surface as
     * an unresolved ask or leave the callback waiting for a host that is gone.
     */
    denySession(sessionKey, reason) {
        this.settleSession(sessionKey, entry => entry.resolve({ requestId: entry.requestId, decision: "deny", reason }));
    }
    settleSession(sessionKey, settle) {
        const bucket = this.bySession.get(sessionKey);
        if (!bucket)
            return;
        this.bySession.delete(sessionKey);
        const entries = [...bucket.values()];
        const errors = [];
        // Retire the original inventory before terminal callbacks can reenter.
        for (const entry of entries)
            this.registrations.get(entry)?.();
        for (const entry of entries) {
            try {
                this.reconnectRegistrations.get(entry)?.dispose();
            }
            catch (error) {
                errors.push(error);
            }
        }
        for (const entry of entries) {
            try {
                settle(entry);
            }
            catch (error) {
                errors.push(error);
            }
        }
        if (errors.length)
            throw new AggregateError(errors, "Failed to settle permission requests.");
    }
    pendingCount(sessionKey) {
        return this.bySession.get(sessionKey)?.size ?? 0;
    }
    hasPendingSession(sessionKey) {
        return this.pendingCount(sessionKey) > 0;
    }
    /** Resolve every pending approval as a deny before the Gateway owner exits. */
    dispose(reason = "gateway_disposed") {
        this.disposed = true;
        const errors = [];
        for (const sessionKey of [...this.bySession.keys()]) {
            try {
                this.denySession(sessionKey, reason);
            }
            catch (error) {
                errors.push(error);
            }
        }
        if (errors.length)
            throw new AggregateError(errors, "Failed to dispose permission requests.");
    }
    reconnect(sessionKey, next, previous) {
        return this.reconnectPort.reconnect(sessionKey, next, previous);
    }
    snapshot(sessionKey) {
        return this.reconnectPort.snapshot(sessionKey).filter((request) => request.kind === "permission");
    }
    disconnect(sessionKey, binding) {
        return this.reconnectPort.disconnect(sessionKey, binding);
    }
    currentBinding(sessionKey) {
        return this.reconnectPort.currentBinding(sessionKey);
    }
}
