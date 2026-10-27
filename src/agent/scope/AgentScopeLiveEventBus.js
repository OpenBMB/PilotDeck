/**
 * Volatile event carrier owned by an AgentRuntimeScope.
 *
 * It deliberately has no replay, persistence, or state-folding API. Durable
 * session facts stay in SessionRuntime; this carrier only gives scoped live
 * consumers DSH-style ancestor visibility and lifecycle ownership.
 */
import { logLoopCatch } from "../loop/catchLogging.js";
/**
 * Routes one volatile event to its exact scope and its ancestors.
 *
 * A child can observe only events it emits itself or from descendants; it
 * cannot observe its parent or siblings. Every subscription belongs to the
 * bus on which it was registered and is removed when that scope disposes.
 */
export class AgentScopeLiveEventBus {
    name;
    parent;
    onSubscriberError;
    subscriptions = new Set();
    busState = "active";
    activePublishes = 0;
    drainPromise;
    resolveDrain;
    disposePromise;
    constructor(options = {}) {
        this.name = options.name ?? "agent-runtime";
        this.parent = options.parent;
        this.onSubscriberError = options.onSubscriberError ?? (() => undefined);
    }
    get state() {
        return this.busState;
    }
    get inFlight() {
        return this.activePublishes;
    }
    createChild(options = {}) {
        return new AgentScopeLiveEventBus({
            ...options,
            name: options.name ?? `${this.name}:child`,
            parent: this,
            onSubscriberError: options.onSubscriberError ?? this.onSubscriberError,
        });
    }
    subscribe(handler) {
        if (this.busState !== "active") {
            throw new Error(`Cannot subscribe to scoped live events; scope event bus ${this.name} is ${this.busState}.`);
        }
        let subscription;
        subscription = new AgentScopeLiveEventSubscriptionImpl(handler, () => {
            this.subscriptions.delete(subscription);
        });
        this.subscriptions.add(subscription);
        return subscription;
    }
    /**
     * Admit one live event. Handlers are invoked synchronously in registration
     * order, while promise-returning handlers remain part of the drain barrier.
     * Subscriber failures are reported but never prevent sibling delivery.
     */
    publish(event) {
        if (this.busState !== "active")
            return Promise.resolve(false);
        const groups = this.snapshotSubscriptionGroups();
        const drainingBuses = new Set([this]);
        for (const group of groups)
            drainingBuses.add(group.owner);
        for (const bus of drainingBuses)
            bus.activePublishes += 1;
        const pending = [];
        for (const group of groups) {
            for (const subscription of group.subscriptions) {
                try {
                    pending.push(Promise.resolve(subscription.handler(event)).catch((error) => {
                        group.owner.reportSubscriberError(error, event);
                    }));
                }
                catch (error) {
                    group.owner.reportSubscriberError(error, event);
                }
            }
        }
        return Promise.all(pending)
            .then(() => true)
            .finally(() => {
            for (const bus of drainingBuses)
                bus.releasePublish();
        });
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.busState = "draining";
        this.disposePromise = this.finishDispose();
        return this.disposePromise;
    }
    snapshotSubscriptionGroups() {
        const result = [];
        for (let cursor = this; cursor; cursor = cursor.parent) {
            if (cursor.busState !== "active" || cursor.subscriptions.size === 0)
                continue;
            result.push({ owner: cursor, subscriptions: [...cursor.subscriptions] });
        }
        return result;
    }
    async finishDispose() {
        await this.whenDrained();
        for (const subscription of this.subscriptions)
            subscription.dispose();
        this.subscriptions.clear();
        this.busState = "disposed";
    }
    whenDrained() {
        if (this.activePublishes === 0)
            return Promise.resolve();
        if (!this.drainPromise) {
            this.drainPromise = new Promise((resolve) => {
                this.resolveDrain = resolve;
            });
        }
        return this.drainPromise;
    }
    releasePublish() {
        this.activePublishes -= 1;
        if (this.activePublishes === 0) {
            this.resolveDrain?.();
            this.resolveDrain = undefined;
            this.drainPromise = undefined;
        }
    }
    reportSubscriberError(error, event) {
        logLoopCatch("agent-live-events:subscriber", error, "warn");
        try {
            this.onSubscriberError(error, event);
        }
        catch (failure) {
            logLoopCatch("agent-live-events:error-callback", failure, "warn");
            // Observability must not turn a failed subscriber into a failed event bus.
        }
    }
}
class AgentScopeLiveEventSubscriptionImpl {
    handler;
    onDisposed;
    activeState = true;
    constructor(handler, onDisposed) {
        this.handler = handler;
        this.onDisposed = onDisposed;
    }
    get active() {
        return this.activeState;
    }
    dispose() {
        if (!this.activeState)
            return;
        this.activeState = false;
        this.onDisposed();
    }
}
