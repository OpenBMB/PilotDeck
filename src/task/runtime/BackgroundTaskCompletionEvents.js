import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/** Disposable, failure-isolated live completion observer registry. */
export class BackgroundTaskCompletionEventBus {
    options;
    subscriptions = new Set();
    disposed = false;
    constructor(options = {}) {
        this.options = options;
    }
    subscribe(handler) {
        if (this.disposed) {
            throw new Error("Cannot subscribe to background task completion events after the bus is disposed.");
        }
        let subscription;
        subscription = new BackgroundTaskCompletionSubscriptionImpl(handler, () => this.subscriptions.delete(subscription));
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
                logCaughtError("src/task/runtime/BackgroundTaskCompletionEvents.ts:49 BackgroundTaskCompletionEventBus.emit", error, {});
                try {
                    this.options.onSubscriberError?.(error, event);
                }
                catch (caughtError) {
                    logCaughtError("src/task/runtime/BackgroundTaskCompletionEvents.ts:52 BackgroundTaskCompletionEventBus.emit", caughtError, {});
                    // Diagnostics are never part of task completion semantics.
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
class BackgroundTaskCompletionSubscriptionImpl {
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
