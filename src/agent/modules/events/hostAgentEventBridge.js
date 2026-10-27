import { logLoopCatch } from "../../loop/catchLogging.js";
/**
 * Serializes volatile AgentLoop-emitted events into ordered host module calls.
 * Delivery failures do not change the AgentLoop terminal, matching the kernel
 * fire-and-forget event-emitter contract.
 */
export function createHostAgentEventBridge(callModule, binding, uuid = () => Math.random().toString(36).slice(2)) {
    let tail = Promise.resolve();
    return {
        emitter(event) {
            tail = tail
                .then(async () => {
                const response = await callModule({
                    ...binding,
                    requestId: `agent-event-${uuid()}`,
                    module: "event",
                    recordFailure: false,
                    payload: { operation: "emit", event },
                });
                if (!response.ok)
                    throw moduleFailure(response);
            })
                // Native AgentEventEmitter has no error channel. Preserve terminal
                // semantics while still serializing later events after a failure.
                .catch((error) => {
                logLoopCatch("host-agent-event:delivery", error, "warn", binding);
            });
        },
        flush: () => tail,
    };
}
function moduleFailure(response) {
    const error = new Error(String(response.error?.message ?? response.code ?? "Agent event module failed."));
    error.code = response.code;
    return error;
}
