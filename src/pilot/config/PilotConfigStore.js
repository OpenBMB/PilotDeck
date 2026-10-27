import { existsSync, watch } from "node:fs";
import { dirname } from "node:path";
import { getPilotProjectConfigFilePath } from "../paths.js";
import { classifyConfigChanges, diffConfigSnapshots } from "./classifyChanges.js";
import { loadPilotConfig, resolvePilotConfigPath } from "./loadPilotConfig.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
import { PilotConfigError, } from "./types.js";
export async function createPilotConfigStore(options = {}) {
    return createPilotConfigStoreSync(options);
}
export function createPilotConfigStoreSync(options = {}) {
    const initialSnapshot = loadPilotConfig(options);
    return new DefaultPilotConfigStore(initialSnapshot, options);
}
class DefaultPilotConfigStore {
    options;
    currentSnapshot;
    lastReloadDiagnostics = [];
    listeners = new Set();
    reloading;
    nextVersion;
    constructor(initialSnapshot, options) {
        this.options = options;
        this.currentSnapshot = initialSnapshot;
        this.nextVersion = initialSnapshot.version + 1;
    }
    getSnapshot() {
        return this.currentSnapshot;
    }
    getDiagnostics() {
        return [...this.currentSnapshot.diagnostics, ...this.lastReloadDiagnostics];
    }
    async reload(reason = "manual") {
        if (this.reloading) {
            return this.reloading;
        }
        this.reloading = Promise.resolve()
            .then(() => {
            const previousSnapshot = this.currentSnapshot;
            const nextSnapshot = loadPilotConfig({
                ...this.options,
                version: this.nextVersion,
            });
            const changedPaths = diffConfigSnapshots(previousSnapshot, nextSnapshot);
            const changeClasses = classifyConfigChanges(changedPaths);
            this.currentSnapshot = nextSnapshot;
            this.nextVersion = nextSnapshot.version + 1;
            this.lastReloadDiagnostics = [];
            this.publish({
                previousSnapshot,
                nextSnapshot,
                changedPaths,
                changeClasses,
            });
            return nextSnapshot;
        })
            .catch((error) => {
            logLoopCatch("pilot-config:reload", error, "warn", { reason });
            if (error instanceof PilotConfigError) {
                this.lastReloadDiagnostics = error.diagnostics;
            }
            throw error;
        })
            .finally(() => {
            this.reloading = undefined;
        });
        return this.reloading;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
    startWatching(options = {}) {
        const debounceMs = options.debounceMs ?? 250;
        const watchers = [];
        let timer;
        const scheduleReload = () => {
            if (timer) {
                clearTimeout(timer);
            }
            timer = setTimeout(() => {
                void this.reload("watch").catch((error) => {
                    logLoopCatch("pilot-config:watch-reload", error, "warn");
                    // Reload diagnostics are retained on the store; watchers must not crash the runtime.
                });
            }, debounceMs);
        };
        for (const path of this.getWatchedPaths()) {
            const watchedPath = existsSync(path) ? path : dirname(path);
            try {
                watchers.push(watch(watchedPath, scheduleReload));
            }
            catch (error) {
                logLoopCatch("pilot-config:watch", error, "debug", { path: watchedPath });
                // Watcher support is best effort. Manual reload remains available.
            }
        }
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
            for (const watcher of watchers) {
                watcher.close();
            }
        };
    }
    publish(event) {
        for (const listener of this.listeners) {
            try {
                listener(event);
            }
            catch (error) {
                logLoopCatch("pilot-config:subscriber", error, "warn");
                // Subscribers cannot block or break snapshot publication.
            }
        }
    }
    getWatchedPaths() {
        return [...new Set([
                resolvePilotConfigPath(this.options),
                ...(this.options.projectRoot
                    ? [getPilotProjectConfigFilePath(this.options.projectRoot)]
                    : []),
            ])];
    }
}
