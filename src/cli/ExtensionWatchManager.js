import { logCaughtError } from "../composition/catchLogging.js";
import { existsSync, watch } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { getPilotExtensionPaths } from "../pilot/index.js";
export class ExtensionWatchManager {
    options;
    scopes = new Map();
    started = false;
    generation = 0;
    constructor(options) {
        this.options = options;
    }
    start() {
        if (this.started) {
            return () => this.stop();
        }
        this.started = true;
        this.generation++;
        this.ensureGlobalScope();
        for (const record of this.scopes.values()) {
            if (record.watchers.length === 0) {
                record.watchers.push(...this.createWatchers(record.scope, record.watchedPaths));
            }
        }
        return () => this.stop();
    }
    stop() {
        this.started = false;
        this.generation++;
        for (const record of this.scopes.values()) {
            if (record.timer) {
                clearTimeout(record.timer);
                record.timer = undefined;
            }
            for (const watcher of record.watchers) {
                try {
                    watcher.close();
                }
                catch (caughtError) {
                    logCaughtError("cli/ExtensionWatchManager.ExtensionWatchManager.stop:60", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                    // Best-effort shutdown.
                }
            }
            record.watchers = [];
            record.pendingPaths.clear();
        }
    }
    watchProject(projectRoot) {
        this.ensureGlobalScope();
        this.ensureScope({ kind: "project", projectRoot: resolve(projectRoot) });
    }
    ensureGlobalScope() {
        this.ensureScope({ kind: "global" });
    }
    ensureScope(scope) {
        const key = scopeKey(scope);
        if (this.scopes.has(key)) {
            return;
        }
        const watchedPaths = this.getWatchedPaths(scope);
        const record = {
            scope,
            watchedPaths,
            watchers: [],
            pendingPaths: new Set(),
        };
        if (this.started) {
            record.watchers.push(...this.createWatchers(scope, watchedPaths));
        }
        this.scopes.set(key, record);
    }
    getWatchedPaths(scope) {
        if (scope.kind === "global") {
            return [
                resolve(this.options.pilotHome, "mcp.json"),
                resolve(this.options.pilotHome, "plugins"),
                resolve(this.options.pilotHome, "skills"),
                ...(this.options.builtinSkillsRoot ? [resolve(this.options.builtinSkillsRoot)] : []),
            ];
        }
        const paths = getPilotExtensionPaths(scope.projectRoot, this.options.pilotHome);
        return [resolve(scope.projectRoot, ".pilotdeck", "mcp.json"), paths.projectPluginsDir, paths.projectSkillsDir];
    }
    createWatchers(scope, watchedPaths) {
        const watchers = [];
        const generation = this.generation;
        const active = () => this.started && generation === this.generation;
        for (const watchedPath of watchedPaths) {
            const watchTarget = resolveExistingWatchTarget(watchedPath);
            const schedule = (filename) => {
                if (active() && shouldHandleWatchSignal(watchTarget, watchedPath, filename)) {
                    this.schedule(scope, watchedPath);
                }
            };
            const errorTarget = (error) => {
                if (active())
                    this.options.onError?.(scope, error instanceof Error ? error : new Error(String(error)));
            };
            const recursiveWatcher = this.tryWatch(watchTarget, true, schedule, errorTarget);
            if (recursiveWatcher) {
                watchers.push(recursiveWatcher);
                continue;
            }
            const plainWatcher = this.tryWatch(watchTarget, false, schedule, errorTarget);
            if (plainWatcher) {
                watchers.push(plainWatcher);
            }
        }
        return watchers;
    }
    tryWatch(target, recursive, onSignal, onError) {
        try {
            const watcher = watch(target, { recursive }, (_event, filename) => onSignal(toUtf8(filename)));
            watcher.on("error", onError);
            return watcher;
        }
        catch (caughtError) {
            logCaughtError("cli/ExtensionWatchManager.ExtensionWatchManager.tryWatch:143", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            return undefined;
        }
    }
    schedule(scope, changedPath) {
        if (!this.started)
            return;
        const generation = this.generation;
        const record = this.scopes.get(scopeKey(scope));
        if (!record) {
            return;
        }
        record.pendingPaths.add(changedPath);
        if (record.timer) {
            clearTimeout(record.timer);
        }
        record.timer = setTimeout(() => {
            if (!this.started || generation !== this.generation)
                return;
            record.timer = undefined;
            const changedPaths = [...record.pendingPaths].sort();
            record.pendingPaths.clear();
            this.options.onChange({ scope: record.scope, changedPaths });
        }, this.options.debounceMs ?? 250);
    }
}
function scopeKey(scope) {
    return scope.kind === "global" ? "__global__" : scope.projectRoot;
}
function resolveExistingWatchTarget(path) {
    let current = path;
    while (!existsSync(current)) {
        const parent = dirname(current);
        if (parent === current) {
            break;
        }
        current = parent;
    }
    return current;
}
function shouldHandleWatchSignal(watchTarget, watchedPath, filename) {
    if (filename.length === 0) {
        return true;
    }
    const absoluteChanged = resolve(watchTarget, filename);
    return absoluteChanged === watchedPath || absoluteChanged.startsWith(`${watchedPath}${sep}`);
}
function toUtf8(value) {
    if (typeof value === "string") {
        return value;
    }
    if (value && typeof value.toString === "function") {
        return value.toString("utf8");
    }
    return "";
}
