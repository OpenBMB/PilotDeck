import { GatewayTurnReplayStore } from "./GatewayTurnReplayStore.js";
/**
 * Native owner for the live Gateway sink and bounded replay buffer.
 *
 * It does not decide which events exist, when a turn is admitted, or when a
 * Session/Router closes. The Gateway host supplies those decisions and only
 * uses this coordinator to publish, retain, and replay already-derived events.
 */
export class GatewayTurnEventCoordinator {
    replayStore;
    sinks = new Map();
    constructor(options = {}) {
        this.replayStore = options.replayStore ?? new GatewayTurnReplayStore();
    }
    start(sessionKey, runId, sink) {
        this.replayStore.start(sessionKey, runId);
        this.sinks.set(sessionKey, { runId, emit: sink });
    }
    record(sessionKey, event) {
        this.replayStore.record(sessionKey, event);
    }
    emit(sessionKey, event) {
        const sink = this.sinks.get(sessionKey);
        if (!sink)
            return false;
        const eventWithRunId = this.replayStore.withRunId(sessionKey, event);
        this.replayStore.record(sessionKey, eventWithRunId);
        sink.emit(eventWithRunId);
        return true;
    }
    retainTerminal(sessionKey, runId) {
        if (this.sinks.get(sessionKey)?.runId === runId)
            this.sinks.delete(sessionKey);
        this.replayStore.retainTerminal(sessionKey, runId);
    }
    snapshot(input) {
        return this.replayStore.snapshot(input);
    }
    dispose() {
        this.sinks.clear();
        this.replayStore.dispose();
    }
}
