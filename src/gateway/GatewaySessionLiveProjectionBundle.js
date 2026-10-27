import { logCaughtError } from "../composition/catchLogging.js";
import { createGatewayHookExecutionProjection, createGatewaySdkHookExecutionProjection, } from "./hooks/GatewayHookExecutionProjection.js";
import { createGatewayBackgroundTaskCompletionProjection } from "./tasks/GatewayBackgroundTaskCompletionProjection.js";
/**
 * Composes the two existing session-local live projections without taking
 * ownership of either producer. The AgentRuntimeScope owns the resulting
 * registration, so session teardown stops projection but leaves project task
 * and session hook runtimes usable by their existing owners.
 */
export class GatewaySessionLiveProjectionBundle {
    options;
    attached = false;
    constructor(options) {
        this.options = options;
    }
    attach() {
        if (this.attached) {
            throw new Error("GatewaySessionLiveProjectionBundle is already attached.");
        }
        let hookSubscription;
        let taskSubscription;
        let projectionSubscription;
        try {
            const hookProjection = (this.options.hookEventFormat === "sdk"
                ? createGatewaySdkHookExecutionProjection
                : createGatewayHookExecutionProjection)({
                sessionKey: this.options.sessionKey,
                emit: this.options.emit,
            });
            const taskProjection = createGatewayBackgroundTaskCompletionProjection({
                sessionKey: this.options.sessionKey,
                emit: this.options.emit,
            });
            projectionSubscription = this.options.scope.liveEvents.subscribe((event) => {
                if (isGatewayHookExecutionLiveEvent(event) && event.sessionKey === this.options.sessionKey) {
                    hookProjection(event.event);
                }
                if (isGatewayBackgroundTaskCompletionLiveEvent(event) && event.sessionKey === this.options.sessionKey) {
                    taskProjection(event.event);
                }
            });
            hookSubscription = this.options.hookExecutionEvents.subscribeHookExecutionEvents((event) => this.publishHookExecutionEvent(event));
            taskSubscription = this.options.backgroundTaskCompletionEvents.subscribeCompletionEvents((event) => this.publishBackgroundTaskCompletionEvent(event));
            const attachedHookSubscription = hookSubscription;
            const attachedTaskSubscription = taskSubscription;
            this.options.scope.own(() => disposeSubscriptions([
                attachedTaskSubscription,
                attachedHookSubscription,
            ]));
            this.attached = true;
        }
        catch (error) {
            logCaughtError("gateway/GatewaySessionLiveProjectionBundle.GatewaySessionLiveProjectionBundle.attach:111", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
            try {
                disposeSubscriptions([taskSubscription, hookSubscription, projectionSubscription]);
            }
            catch (disposeError) {
                logCaughtError("gateway/GatewaySessionLiveProjectionBundle.GatewaySessionLiveProjectionBundle.attach:114", disposeError, () => disposeError instanceof Error && (disposeError.name === "AbortError" || disposeError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
                throw new AggregateError([error, disposeError], "Failed to attach Gateway session live projections.");
            }
            throw error;
        }
    }
    publishHookExecutionEvent(event) {
        if (event.sessionId !== this.options.sessionKey)
            return;
        const scopedEvent = {
            type: "gateway.hook_execution",
            sessionKey: this.options.sessionKey,
            event,
        };
        void this.options.scope.liveEvents.publish(scopedEvent);
    }
    publishBackgroundTaskCompletionEvent(event) {
        if (event.sessionId !== this.options.sessionKey)
            return;
        const scopedEvent = {
            type: "gateway.background_task_completion",
            sessionKey: this.options.sessionKey,
            event,
        };
        void this.options.scope.liveEvents.publish(scopedEvent);
    }
}
function disposeSubscriptions(subscriptions) {
    const errors = [];
    for (const subscription of subscriptions) {
        try {
            subscription?.dispose();
        }
        catch (error) {
            logCaughtError("gateway/GatewaySessionLiveProjectionBundle.disposeSubscriptions:157", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            errors.push(error);
        }
    }
    if (errors.length === 1)
        throw errors[0];
    if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to dispose Gateway session live projections.");
    }
}
function isGatewayHookExecutionLiveEvent(event) {
    return event.type === "gateway.hook_execution";
}
function isGatewayBackgroundTaskCompletionLiveEvent(event) {
    return event.type === "gateway.background_task_completion";
}
