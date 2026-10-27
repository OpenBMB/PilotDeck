const DEFAULT_EVENT_LIMIT = 500;
const DEFAULT_BYTE_LIMIT = 256 * 1024;
const DEFAULT_TERMINAL_RETENTION_MS = 30_000;
/**
 * Native bounded in-memory provider for reconnect replay of Gateway frames.
 * Session history remains the durable source of truth; this provider exists
 * only while the Gateway process is alive.
 */
export class GatewayTurnReplayStore {
    eventLimit;
    byteLimit;
    terminalRetentionMs;
    cloneEvent;
    replays = new Map();
    terminalTimers = new Map();
    constructor(options = {}) {
        this.eventLimit = Math.max(1, options.eventLimit ?? DEFAULT_EVENT_LIMIT);
        this.byteLimit = Math.max(1, options.byteLimit ?? DEFAULT_BYTE_LIMIT);
        this.terminalRetentionMs = Math.max(0, options.terminalRetentionMs ?? DEFAULT_TERMINAL_RETENTION_MS);
        this.cloneEvent = options.cloneEvent ?? cloneGatewayEvent;
    }
    start(sessionKey, runId) {
        this.clearTerminal(sessionKey);
        this.replays.set(sessionKey, {
            sessionKey,
            runId,
            active: true,
            events: [],
            bytes: 0,
            truncated: false,
        });
    }
    record(sessionKey, event) {
        const replay = this.replays.get(sessionKey);
        if (!replay)
            return;
        const copy = this.cloneEvent(event);
        const bytes = Buffer.byteLength(JSON.stringify(copy), "utf8");
        replay.events.push(copy);
        replay.bytes += bytes;
        while (replay.events.length > this.eventLimit || replay.bytes > this.byteLimit) {
            const dropped = replay.events.shift();
            if (!dropped)
                break;
            replay.bytes -= Buffer.byteLength(JSON.stringify(dropped), "utf8");
            replay.truncated = true;
        }
    }
    retainTerminal(sessionKey, runId) {
        const replay = this.replays.get(sessionKey);
        if (!replay || replay.runId !== runId)
            return;
        replay.active = false;
        const previousTimer = this.terminalTimers.get(sessionKey);
        if (previousTimer)
            clearTimeout(previousTimer);
        const timer = setTimeout(() => {
            if (this.replays.get(sessionKey) === replay && replay.active === false) {
                this.replays.delete(sessionKey);
            }
            if (this.terminalTimers.get(sessionKey) === timer) {
                this.terminalTimers.delete(sessionKey);
            }
        }, this.terminalRetentionMs);
        timer.unref?.();
        this.terminalTimers.set(sessionKey, timer);
    }
    clearTerminal(sessionKey) {
        const timer = this.terminalTimers.get(sessionKey);
        if (timer)
            clearTimeout(timer);
        this.terminalTimers.delete(sessionKey);
        const replay = this.replays.get(sessionKey);
        if (replay?.active === false)
            this.replays.delete(sessionKey);
    }
    withRunId(sessionKey, event) {
        if (hasRunId(event))
            return event;
        const replay = this.replays.get(sessionKey);
        return replay ? { ...event, runId: replay.runId } : event;
    }
    snapshot(input) {
        const replay = this.replays.get(input.sessionKey);
        if (!replay) {
            return { active: false, sessionKey: input.sessionKey, events: [] };
        }
        const active = replay.active !== false;
        return {
            active,
            sessionKey: replay.sessionKey,
            runId: replay.runId,
            events: input.includeEvents === false ? [] : replay.events.map(this.cloneEvent),
            ...(replay.truncated ? { truncated: true } : {}),
            ...(!active ? { terminal: true } : {}),
        };
    }
    dispose() {
        for (const timer of this.terminalTimers.values())
            clearTimeout(timer);
        this.terminalTimers.clear();
        this.replays.clear();
    }
}
function cloneGatewayEvent(event) {
    return JSON.parse(JSON.stringify(event));
}
function hasRunId(event) {
    return typeof event.runId === "string" && event.runId.trim().length > 0;
}
