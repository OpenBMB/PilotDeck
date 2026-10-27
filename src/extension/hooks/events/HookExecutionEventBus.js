import { logCaughtError } from "../../../composition/catchLogging.js";
export class HookExecutionEventBus {
    options;
    subscriptions = new Set();
    disposed = false;
    constructor(options = {}) {
        this.options = options;
    }
    subscribe(handler) {
        if (this.disposed) {
            throw new Error("Cannot subscribe to hook execution events after the bus is disposed.");
        }
        let subscription;
        subscription = new HookExecutionEventSubscriptionImpl(handler, () => this.subscriptions.delete(subscription));
        this.subscriptions.add(subscription);
        return subscription;
    }
    emit(event) {
        if (this.disposed)
            return;
        for (const subscription of [...this.subscriptions]) {
            if (!subscription.active)
                continue;
            try {
                subscription.handle(event);
            }
            catch (error) {
                logCaughtError("hook.event.subscriber", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: event.sessionId });
                try {
                    this.options.onSubscriberError?.(error, event);
                }
                catch (diagnosticError) {
                    logCaughtError("hook.event.diagnosticObserver", diagnosticError, () => diagnosticError instanceof Error && (diagnosticError.name === "AbortError" || diagnosticError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: event.sessionId });
                    // A diagnostic observer is never part of hook execution semantics.
                }
            }
        }
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        for (const subscription of [...this.subscriptions])
            subscription.dispose();
    }
}
class HookExecutionEventSubscriptionImpl {
    handler;
    remove;
    activeState = true;
    constructor(handler, remove) {
        this.handler = handler;
        this.remove = remove;
    }
    get active() {
        return this.activeState;
    }
    handle(event) {
        this.handler(event);
    }
    dispose() {
        if (!this.activeState)
            return;
        this.activeState = false;
        this.remove();
    }
}
