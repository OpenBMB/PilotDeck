import { LifecycleRuntime, } from "../../../lifecycle/index.js";
import { copyHookExecutionIdentity } from "../../../extension/hooks/protocol/input.js";
/**
 * LifecycleRuntime consumer that delegates hook execution to the host. The
 * host rebuilds ambient turn fields, so no process environment or hook
 * runtime object crosses the sidecar boundary.
 */
export class HostLifecycleRuntime extends LifecycleRuntime {
    callModule;
    binding;
    uuid;
    constructor(callModule, binding, uuid = () => Math.random().toString(36).slice(2)) {
        super();
        this.callModule = callModule;
        this.binding = binding;
        this.uuid = uuid;
    }
    async dispatch(input) {
        const execution = input.execution
            ? copyHookExecutionIdentity(input.execution, {
                sessionId: input.baseInput.sessionId,
                turnId: input.execution.turnId,
            })
            : undefined;
        if (execution) {
            if (execution.runId !== this.binding.runId || execution.operationId !== this.binding.operationId
                || execution.idempotencyKey !== this.binding.idempotencyKey) {
                throw new TypeError("Hook execution identity does not match the host lifecycle binding.");
            }
        }
        const response = await this.callModule({
            ...this.binding,
            requestId: `lifecycle-dispatch-${this.uuid()}`,
            module: "lifecycle",
            recordFailure: true,
            payload: {
                operation: "dispatch",
                event: input.event,
                ...(input.payload ? { payload: input.payload } : {}),
            },
        });
        if (!response.ok)
            throw moduleFailure(response);
        return parseDispatchResult(response.payload?.result);
    }
}
export function createHostLifecycleRuntime(callModule, binding, uuid) {
    return new HostLifecycleRuntime(callModule, binding, uuid);
}
function parseDispatchResult(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Lifecycle module response must contain a dispatch result.");
    }
    const result = value;
    if (!Array.isArray(result.effects)
        || !Array.isArray(result.messages)
        || !Array.isArray(result.events)
        || !Array.isArray(result.blockingErrors)
        || !Array.isArray(result.nonBlockingErrors)
        || (result.pendingAsyncHooks !== undefined && !Array.isArray(result.pendingAsyncHooks))) {
        throw new Error("Lifecycle module response has an invalid dispatch result.");
    }
    return result;
}
function moduleFailure(response) {
    const error = new Error(String(response.error?.message ?? response.code ?? "Lifecycle module failed."));
    error.code = response.code;
    return error;
}
