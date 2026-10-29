import { logCaughtError } from "../../../composition/catchLogging.js";
import { RuntimeObservation } from "../../../agent/runtime/observation/RuntimeObservation.js";
import { validateModuleAssembly } from "../../../composition/moduleAssembly.js";
import { resolve } from "node:path";
export class PluginRegistry {
    observation;
    plugins = new Map();
    retiredPlugins = new Set();
    pluginLeaseCounts = new Map();
    pendingDisposals = new Map();
    disposedPlugins = new WeakSet();
    leaseWaiters = new Set();
    deletionFences = new Map();
    registryState = "active";
    generation = 0;
    disposalPromise;
    constructor(observation) {
        this.observation = observation;
    }
    observe(id, action, phase, beforeRevision = this.generation) {
        (this.observation ?? RuntimeObservation.current())?.record("lifecycle", "plugin.generation", {
            entityChange: { entity: { type: "plugin.generation", id, owner: "PluginRegistry", scope: "project" }, action, phase,
                beforeRevision, afterRevision: this.generation },
        });
    }
    get state() {
        return this.registryState;
    }
    get currentGeneration() {
        return this.generation;
    }
    acquire() {
        this.assertActive("acquire plugins");
        const generation = this.generation;
        const plugins = this.list();
        for (const plugin of plugins) {
            this.pluginLeaseCounts.set(plugin, (this.pluginLeaseCounts.get(plugin) ?? 0) + 1);
        }
        let releasePromise;
        return {
            generation,
            plugins,
            release: () => (releasePromise ??= this.release(plugins)),
        };
    }
    /**
     * Seal one exact loaded plugin, revoke it from new snapshots, and wait for
     * every existing registry lease plus the exact plugin disposer. The fence
     * remains installed until the owner reports its file/configuration commit.
     */
    beginDeletion(target) {
        this.assertActive("delete a plugin");
        const normalizedTarget = normalizeDeletionTarget(target);
        const existing = [...this.deletionFences.values()]
            .find((fence) => matchesDeletionTarget(fence.target, normalizedTarget));
        if (existing) {
            return Promise.resolve({ status: "result_unknown", reason: "Plugin deletion is already fenced." });
        }
        const plugins = this.findDeletionCandidates(normalizedTarget);
        if (plugins.length === 0) {
            return Promise.resolve({ status: "refused", reason: "The exact plugin instance is not loaded." });
        }
        const key = deletionKey(normalizedTarget);
        const beforeRevision = this.generation;
        const fence = {
            key,
            target: normalizedTarget,
            plugins,
            generation: ++this.generation,
            state: "draining",
            drain: Promise.resolve(),
        };
        this.deletionFences.set(key, fence);
        for (const plugin of plugins) {
            if (this.plugins.get(`${plugin.name}@${plugin.source}`) === plugin) {
                this.plugins.delete(`${plugin.name}@${plugin.source}`);
            }
            this.retiredPlugins.add(plugin);
        }
        this.notifyLeaseWaiters();
        this.observe(key, "delete-fence", "started", beforeRevision);
        fence.drain = settlePluginDisposals(plugins.map((plugin) => this.disposePluginWhenUnreferenced(plugin)), "Failed to dispose plugin deletion targets.");
        return fence.drain.then(() => {
            fence.state = "authorized";
            this.observe(key, "delete-fence", "confirmed", beforeRevision);
            const authorization = {
                target: fence.target,
                generation: fence.generation,
                finish: (outcome, rebuild) => this.finishDeletion(fence, outcome, rebuild),
            };
            return { status: "authorized", authorization };
        }, (error) => {
            fence.state = "result_unknown";
            this.observe(key, "delete-fence", "result_unknown", beforeRevision);
            return { status: "result_unknown", reason: error instanceof Error ? error.message : String(error) };
        });
    }
    isDeletionFenced(target) {
        const normalizedTarget = normalizeDeletionTarget(target);
        return [...this.deletionFences.values()]
            .some((fence) => matchesDeletionTarget(fence.target, normalizedTarget));
    }
    isDeletionFencedPath(name, contributionPath, source) {
        if (!name)
            return false;
        const path = resolve(contributionPath);
        return [...this.deletionFences.values()].some((fence) => {
            if (fence.target.name !== name || (fence.target.source !== undefined && fence.target.source !== source))
                return false;
            const root = resolve(fence.target.path);
            return path === root || path.startsWith(`${root}/`);
        });
    }
    /** Return every live or retired object covered by an exact owner target. */
    findDeletionCandidates(target) {
        const normalizedTarget = normalizeDeletionTarget(target);
        return [...this.list(), ...this.retiredPlugins, ...this.pendingDisposals.keys()]
            .filter((plugin, index, all) => all.indexOf(plugin) === index)
            .filter((plugin) => matchesDeletionTarget(plugin, normalizedTarget));
    }
    findActivePlugin(target) {
        const normalizedTarget = normalizeDeletionTarget(target);
        return this.list().find((plugin) => matchesDeletionTarget(plugin, normalizedTarget));
    }
    isDisposed(plugin) {
        return this.disposedPlugins.has(plugin);
    }
    replaceAll(plugins) {
        this.assertActive("replace plugins");
        if (plugins.some((plugin) => this.retiredPlugins.has(plugin) && !this.disposedPlugins.has(plugin))) {
            throw new Error("Cannot publish a retired plugin instance; load a fresh instance.");
        }
        validateModuleAssembly(plugins.map(plugin => ({
            moduleId: `plugin:${plugin.name}`, instanceId: `${plugin.name}@${plugin.source}`, contract: "PilotDeckLoadedPlugin", contractVersion: "1",
            implementationId: plugin.name, scope: { kind: "project", id: this.observation?.correlation.projectId ?? plugin.path }, instancePolicy: "parallel",
            provides: [{ port: "plugin-contributions", version: "1", methods: ["snapshot", "acquire", "release"], capabilities: [] }],
            requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "PluginRegistry",
            state: [{ entity: "plugin.generation", field: "contributions", kind: "projection", source: "Loaded plugin manifest and original contribution objects",
                    revision: "Registry generation and exact plugin identity", persistenceOwner: "Plugin files; registry holds no durable activation history" }],
            lifecycle: { activate: "Validate loaded contribution identity before publication.", ready: "Published generation available for new leases.",
                stopAccepting: "Registry draining rejects new leases and replacement.", drain: "Retired callbacks wait for original leases.", dispose: "Await original plugin.dispose.", rollback: "Staging failure retains original published generation." },
            observation: { tracking: "runtime-record", producer: "PluginRegistry", entities: ["plugin.generation"], queryScope: "Trusted host project namespace $project.",
                gaps: "Process-local generation/retirement observations; loaded plugin package version is optional and not a contract version." },
        })));
        const previous = this.list();
        // A deletion fence wins over a concurrent refresh. A rediscovered target
        // must not re-enter the published generation before the owner commits.
        const next = plugins.filter((plugin) => !this.isDeletionFenced(plugin) && !this.disposedPlugins.has(plugin));
        const nextKeys = new Set(next.map((plugin) => `${plugin.name}@${plugin.source}`));
        const removed = previous.filter((plugin) => !nextKeys.has(`${plugin.name}@${plugin.source}`));
        // Key equality is not instance equality. A disk reload can replace a
        // plugin with the same name/source while sessions still use its callbacks.
        const retired = previous.filter((plugin) => !next.includes(plugin));
        const retiringLeaseCount = retired.reduce((count, plugin) => count + (this.pluginLeaseCounts.get(plugin) ?? 0), 0);
        this.plugins.clear();
        for (const plugin of next) {
            this.plugins.set(`${plugin.name}@${plugin.source}`, plugin);
        }
        this.notifyLeaseWaiters();
        for (const plugin of retired)
            this.retiredPlugins.add(plugin);
        const generation = ++this.generation;
        this.observe(String(generation), "publish", "confirmed", generation - 1);
        let disposeRetired;
        return {
            generation,
            previous,
            next,
            removed,
            retired,
            retiringLeaseCount,
            disposeRemoved: () => (disposeRetired ??= this.disposeWhenUnreferenced(retired)),
        };
    }
    list() {
        return [...this.plugins.values()];
    }
    async dispose() {
        if (this.disposalPromise)
            return this.disposalPromise;
        if (this.registryState === "disposed")
            return;
        this.registryState = "draining";
        const plugins = new Set([...this.retiredPlugins, ...this.list()]);
        const finishes = [...this.deletionFences.values()]
            .flatMap((fence) => fence.finishPromise ? [fence.finishPromise] : []);
        this.plugins.clear();
        this.notifyLeaseWaiters();
        this.disposalPromise = (async () => {
            const finishResults = await Promise.allSettled(finishes);
            // An admitted cancellation can finish reconstructing after admission closes.
            for (const plugin of [...this.retiredPlugins, ...this.list()])
                plugins.add(plugin);
            this.plugins.clear();
            this.notifyLeaseWaiters();
            const disposeActive = this.disposeWhenUnreferenced([...plugins]);
            const pending = [...new Set([...this.pendingDisposals.values(), disposeActive])];
            const results = await Promise.allSettled(pending).then((results) => { for (const result of results)
                if (result.status === "rejected")
                    logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:107", result.reason); return results; });
            const errors = [...finishResults, ...results]
                .filter((result) => result.status === "rejected")
                .map((result) => result.reason);
            if (errors.length === 0)
                this.registryState = "disposed";
            if (errors.length === 1)
                throw errors[0];
            if (errors.length > 1)
                throw new AggregateError(errors, "Failed to dispose plugins.");
        })();
        return this.disposalPromise;
    }
    async release(plugins) {
        for (const plugin of plugins) {
            const current = this.pluginLeaseCounts.get(plugin) ?? 0;
            if (current <= 1) {
                this.pluginLeaseCounts.delete(plugin);
            }
            else {
                this.pluginLeaseCounts.set(plugin, current - 1);
            }
        }
        this.notifyLeaseWaiters();
        const pending = plugins
            .map((plugin) => this.pendingDisposals.get(plugin))
            .filter((value) => value !== undefined);
        const results = await Promise.allSettled(pending).then((results) => { for (const result of results)
            if (result.status === "rejected")
                logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:131", result.reason); return results; });
        const errors = results
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        if (errors.length === 1)
            throw errors[0];
        if (errors.length > 1)
            throw new AggregateError(errors, "Failed to dispose released plugins.");
    }
    disposeWhenUnreferenced(plugins) {
        const disposals = plugins.map((plugin) => this.disposePluginWhenUnreferenced(plugin));
        return settlePluginDisposals(disposals, "Failed to dispose retired plugins.");
    }
    disposePluginWhenUnreferenced(plugin) {
        if (this.disposedPlugins.has(plugin))
            return Promise.resolve();
        const pending = this.pendingDisposals.get(plugin);
        if (pending)
            return pending;
        // Register ownership before a plugin callback can reenter retirement.
        const disposal = Promise.resolve().then(async () => {
            while (this.isPluginReferenced(plugin)) {
                await this.waitForLeaseChange();
            }
            const id = `${plugin.name}@${plugin.source}`;
            this.observe(id, "retire", "started");
            try {
                await plugin.dispose?.();
                this.disposedPlugins.add(plugin);
                this.observe(id, "retire", "confirmed");
            }
            catch (error) {
                this.observe(id, "retire", "result_unknown");
                throw error;
            }
        });
        this.pendingDisposals.set(plugin, disposal);
        // A caller may intentionally defer retirement disposal until a session
        // releases its snapshot. Keep the rejection owned by the returned handle.
        void disposal.catch((caughtError) => { logCaughtError("extension/plugins/runtime/PluginRegistry.PluginRegistry.disposePluginWhenUnreferenced:156", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
        void disposal.then(() => {
            this.pendingDisposals.delete(plugin);
            this.retiredPlugins.delete(plugin);
        }, () => {
            // Retain failed retired owners and their rejected promise so a later
            // total dispose remains draining/rejected without replaying disposal.
        }).catch((caughtError) => { logCaughtError("extension/plugins/runtime/PluginRegistry.PluginRegistry.disposePluginWhenUnreferenced:157", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
        return disposal;
    }
    isPluginReferenced(plugin) {
        const activePlugin = this.plugins.get(`${plugin.name}@${plugin.source}`);
        return activePlugin === plugin || (this.pluginLeaseCounts.get(plugin) ?? 0) > 0;
    }
    waitForLeaseChange() {
        return new Promise((resolve) => this.leaseWaiters.add(resolve));
    }
    notifyLeaseWaiters() {
        for (const resolve of this.leaseWaiters)
            resolve();
        this.leaseWaiters.clear();
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; plugin registry is ${this.registryState}.`);
        }
    }
    finishDeletion(fence, outcome, rebuild) {
        if (this.registryState !== "active") {
            return Promise.reject(new Error(`Cannot finish plugin deletion; plugin registry is ${this.registryState}.`));
        }
        if (fence.state === "result_unknown") {
            return Promise.reject(new Error("Plugin deletion drain is result_unknown; reconciliation is required."));
        }
        if (fence.state !== "authorized") {
            return Promise.reject(new Error("Plugin deletion is not authorized."));
        }
        if (outcome === "cancelled" && !rebuild) {
            return Promise.reject(Object.assign(new Error("Cancelled plugin deletion requires rebuild validation."), { code: "result_unknown" }));
        }
        if (fence.finishPromise) {
            return fence.finishOutcome === outcome
                ? fence.finishPromise
                : Promise.reject(new Error("Plugin deletion outcome conflicts with its original completion."));
        }
        fence.finishOutcome = outcome;
        const attempt = Promise.resolve().then(async () => {
            if (outcome === "cancelled") {
                let restored;
                try {
                    restored = await rebuild();
                }
                catch (error) {
                    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { code: "result_unknown" });
                }
                if (restored.length === 0 || restored.some((plugin) => !matchesDeletionTarget(plugin, fence.target) || this.disposedPlugins.has(plugin))) {
                    throw Object.assign(new Error("Cancelled plugin deletion rebuild did not produce usable fresh contributions."), { code: "result_unknown" });
                }
                const identities = new Set(restored.map((plugin) => `${plugin.name}@${plugin.source}`));
                if (identities.size !== restored.length) {
                    throw Object.assign(new Error("Cancelled plugin deletion rebuild produced duplicate identities."), { code: "result_unknown" });
                }
                const displaced = restored.flatMap((plugin) => {
                    const active = this.plugins.get(`${plugin.name}@${plugin.source}`);
                    return active && active !== plugin ? [active] : [];
                });
                for (const plugin of displaced)
                    this.retiredPlugins.add(plugin);
                for (const plugin of restored)
                    this.plugins.set(`${plugin.name}@${plugin.source}`, plugin);
                this.notifyLeaseWaiters();
                this.generation++;
                try {
                    await this.disposeWhenUnreferenced(displaced);
                }
                catch (error) {
                    fence.state = "result_unknown";
                    throw error;
                }
            }
            fence.state = "finished";
            this.deletionFences.delete(fence.key);
            this.observe(fence.key, "delete-fence", "confirmed", fence.generation);
        });
        fence.finishPromise = attempt.then(undefined, (error) => {
            fence.finishPromise = undefined;
            fence.finishOutcome = undefined;
            throw error;
        });
        return fence.finishPromise;
    }
}
function normalizeDeletionTarget(target) {
    return Object.freeze({
        name: target.name,
        path: resolve(target.path),
        ...(target.source ? { source: target.source } : {}),
    });
}
function deletionKey(plugin) {
    return `${plugin.name}@${plugin.source ?? "*"}@${resolve(plugin.path)}`;
}
function matchesDeletionTarget(plugin, target) {
    return plugin.name === target.name && resolve(plugin.path) === target.path
        && (target.source === undefined || plugin.source === undefined || plugin.source === target.source);
}
async function settlePluginDisposals(disposals, message) {
    const results = await Promise.allSettled(disposals).then((results) => { for (const result of results)
        if (result.status === "rejected")
            logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:190", result.reason); return results; });
    const errors = results
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason);
    if (errors.length === 1)
        throw errors[0];
    if (errors.length > 1)
        throw new AggregateError(errors, message);
}
