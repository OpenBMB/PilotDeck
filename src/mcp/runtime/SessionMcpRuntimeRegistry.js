import { logCatch } from "../../tool/catchLogging.js";
export class SessionMcpRuntimeRegistry {
    entriesBySession = new Map();
    state_ = "active";
    disposePromise;
    get state() {
        return this.state_;
    }
    get size() {
        let count = 0;
        for (const entries of this.entriesBySession.values())
            count += entries.size;
        return count;
    }
    register(sessionKey, runtime) {
        if (this.state_ !== "active") {
            throw new Error(`Cannot register per-session MCP runtime; registry is ${this.state_}.`);
        }
        const entry = { runtime };
        let entries = this.entriesBySession.get(sessionKey);
        if (!entries) {
            entries = new Set();
            this.entriesBySession.set(sessionKey, entries);
        }
        entries.add(entry);
        return {
            dispose: () => this.release(sessionKey, entry),
        };
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.state_ = "draining";
        this.disposePromise = this.disposeEntries();
        return this.disposePromise;
    }
    async disposeEntries() {
        const entries = [...this.entriesBySession.entries()];
        const results = await Promise.allSettled(entries.flatMap(([sessionKey, sessionEntries]) => [...sessionEntries].map((entry) => this.release(sessionKey, entry))));
        const failures = results
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        for (const error of failures)
            logCatch("warn", "mcp.runtime.SessionMcpRuntimeRegistry.dispose", error);
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to dispose per-session MCP runtimes.");
        }
        this.state_ = "disposed";
    }
    release(sessionKey, entry) {
        if (!entry.releasePromise) {
            entry.releasePromise = this.stop(entry).then(() => {
                const entries = this.entriesBySession.get(sessionKey);
                entries?.delete(entry);
                if (entries?.size === 0)
                    this.entriesBySession.delete(sessionKey);
            });
        }
        return entry.releasePromise;
    }
    stop(entry) {
        if (!entry.stopPromise)
            entry.stopPromise = Promise.resolve().then(() => entry.runtime.stop());
        return entry.stopPromise;
    }
}
