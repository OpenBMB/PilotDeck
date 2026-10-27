import { logCaughtError } from "../../../composition/catchLogging.js";
import { readFile, writeFile, mkdir, rename, unlink } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { randomUUID } from "node:crypto";
/**
 * Persists IM channel session-mapper state to disk so that active sessions
 * and project bindings survive PilotDeck restarts.
 *
 * Each channel gets its own `<channelKey>.state.json` file under `stateDir`.
 * Writes are debounced to avoid excessive I/O during high-frequency messaging.
 */
export class ChannelStatePersistence {
    stateDir;
    debounceMs;
    pending = new Map();
    dirty = new Map();
    inFlight = new Map();
    constructor(options) {
        this.stateDir = options.stateDir;
        this.debounceMs = options.debounceMs ?? 2000;
    }
    async load(channelKey) {
        const filePath = this.filePath(channelKey);
        try {
            const raw = await readFile(filePath, "utf8");
            return JSON.parse(raw);
        }
        catch (caughtError) {
            logCaughtError("adapters/channel/protocol/ChannelStatePersistence.ChannelStatePersistence.load:34", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return undefined;
        }
    }
    save(channelKey, state) {
        this.dirty.set(channelKey, { state: structuredClone(state) });
        const existing = this.pending.get(channelKey);
        if (existing)
            clearTimeout(existing);
        this.pending.set(channelKey, setTimeout(() => {
            this.pending.delete(channelKey);
            void this.ensureWrite(channelKey).catch((err) => {
                logCaughtError("adapters/channel/protocol/ChannelStatePersistence.ChannelStatePersistence.save:47", err, () => err instanceof Error && (err.name === "AbortError" || err.name === "SidecarAbortError") ? "debug" : "warn", {});
            });
        }, this.debounceMs));
    }
    async flush() {
        for (const [key, timer] of this.pending) {
            clearTimeout(timer);
            this.pending.delete(key);
        }
        const keys = new Set([...this.dirty.keys(), ...this.inFlight.keys()]);
        await Promise.all([...keys].map((key) => this.ensureWrite(key)));
    }
    ensureWrite(channelKey) {
        const existing = this.inFlight.get(channelKey);
        if (existing)
            return existing;
        const write = this.drainWrites(channelKey).finally(() => {
            if (this.inFlight.get(channelKey) === write) {
                this.inFlight.delete(channelKey);
            }
        });
        this.inFlight.set(channelKey, write);
        return write;
    }
    async drainWrites(channelKey) {
        while (this.dirty.has(channelKey)) {
            await this.writeToDisk(channelKey);
        }
    }
    async writeToDisk(channelKey) {
        const pending = this.dirty.get(channelKey);
        if (pending === undefined)
            return;
        const filePath = this.filePath(channelKey);
        const dir = dirname(filePath);
        await mkdir(dir, { recursive: true });
        const tmpPath = resolve(dir, `.${channelKey}.state.${randomUUID().slice(0, 8)}.tmp`);
        try {
            await writeFile(tmpPath, JSON.stringify(pending.state, null, 2), "utf8");
            await rename(tmpPath, filePath);
            if (this.dirty.get(channelKey) === pending)
                this.dirty.delete(channelKey);
        }
        catch (err) {
            logCaughtError("adapters/channel/protocol/ChannelStatePersistence.ChannelStatePersistence.writeToDisk:97", err, () => err instanceof Error && (err.name === "AbortError" || err.name === "SidecarAbortError") ? "debug" : "warn", {});
            await unlink(tmpPath).catch((caughtError) => { logCaughtError("adapters/channel/protocol/ChannelStatePersistence.ChannelStatePersistence.writeToDisk:98", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); });
            throw err;
        }
    }
    filePath(channelKey) {
        return resolve(this.stateDir, `${channelKey}.state.json`);
    }
}
