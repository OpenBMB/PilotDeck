import { createNativeGoalRuntime } from "../goal/index.js";
/** Composes the session-bound durable goal runtime over the shared event log. */
export class SessionGoalBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    compose() {
        return {
            goalManager: createNativeGoalRuntime({
                sessionId: this.options.sessionKey,
                transcript: this.options.storage.transcript,
                projections: this.options.storage.projections,
                uuid: this.options.uuid,
                observation: this.options.observation,
            }),
        };
    }
}
