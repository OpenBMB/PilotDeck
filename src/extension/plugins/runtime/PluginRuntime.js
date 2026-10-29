import { logCaughtError } from "../../../composition/catchLogging.js";
import { relative, resolve } from "node:path";
import { resolvePluginDirectories } from "../discovery/PluginDirectoryResolver.js";
import { discoverPluginPaths, discoverSkillPaths, } from "../discovery/discoverLocalPlugins.js";
import { loadPluginFromPath, loadPluginOutputStylesFromPath, loadSkillFromPath, } from "../loading/PluginLoader.js";
import { loadPluginHooks } from "../loading/PluginHookLoader.js";
import { PluginRegistry, } from "./PluginRegistry.js";
import { truncateMcpInstructionString } from "./truncateMcpString.js";
import { renderSkillContent } from "../../skills/renderSkillContent.js";
/** Read-only contribution view over a fixed plugin generation. */
export class PluginRuntimeView {
    plugins;
    assertAdmission;
    constructor(plugins, assertAdmission) {
        this.plugins = plugins;
        this.assertAdmission = assertAdmission;
        if (plugins.some(plugin => pluginResourceCallbacks(plugin).size > 0) && !assertAdmission) {
            throw Object.assign(new Error("Executable plugin views require an enrolled contribution owner."), { code: "result_unknown" });
        }
        assertAdmission?.();
    }
    snapshot() {
        this.assertAdmission?.();
        return [...this.plugins];
    }
    mcpServers() {
        return collectMcpServers(this.plugins);
    }
    getAllMcpInstructions() {
        return collectMcpInstructions(this.plugins);
    }
    snapshotContributions() {
        this.assertAdmission?.();
        return createContributionSnapshot({ generation: 0, plugins: this.plugins });
    }
    listOutputStyles() {
        return this.plugins
            .flatMap((plugin) => (plugin.outputStyles ?? []).map((style) => toOutputStyle(plugin, style)))
            .sort((left, right) => left.name.localeCompare(right.name));
    }
    getOutputStyle(name) {
        return this.listOutputStyles().find((style) => style.name === name);
    }
    getAllCommands() {
        return collectCommandContributions(this.plugins);
    }
    getAllSkills() {
        return collectSkillContributions(this.plugins);
    }
    lookupRouter(extensionId) {
        this.assertAdmission?.();
        return collectPluginRouterContributions(this.plugins)
            .find((entry) => entry.contribution.id === extensionId)
            ?.contribution.createCustomRouter();
    }
    async loadSkillPrompt(extensionId) {
        const plugins = sortByResolutionPriority([...this.plugins]);
        for (const plugin of plugins) {
            const prompt = plugin.promptContributions?.find((entry) => entry.name === extensionId);
            if (prompt)
                return prompt.content;
        }
        for (const plugin of plugins) {
            const skill = plugin.skills?.find((entry) => entry.name === extensionId || entry.name.endsWith(`:${extensionId}`));
            if (skill)
                return renderSkillContent(skill.content, skill.path);
        }
        for (const plugin of plugins) {
            const command = plugin.commands?.find((entry) => entry.name === extensionId || entry.name.endsWith(`:${extensionId}`));
            if (command)
                return command.content;
        }
        return undefined;
    }
}
export class PluginRuntime {
    options;
    registry;
    outputStyleRegistry = new Map();
    refreshPromise;
    pendingStyleReloads = new Set();
    disposalPromise;
    disposalRequested = false;
    pendingDeletionFinishes = new Set();
    pendingRebuildCleanup = new Map();
    constructor(options) {
        this.options = options;
        this.registry = new PluginRegistry(options.observation);
    }
    snapshot() {
        if (this.registry.list().length > 0)
            this.assertOwnerAdmission();
        return this.registry.list();
    }
    describeLoadedPlugins() {
        return this.registry.list().map(plugin => ({
            name: plugin.name, version: plugin.manifest.version, path: plugin.path, source: plugin.source,
        }));
    }
    createView(additional = []) {
        if (this.registry.list().length > 0 || additional.length > 0)
            this.assertOwnerAdmission();
        const admittedAdditional = additional.filter((plugin) => !this.registry.isDeletionFenced({
            name: plugin.name,
            path: plugin.path,
            source: plugin.source,
        }));
        const plugins = [...this.registry.list(), ...admittedAdditional];
        return new PluginRuntimeView(plugins, plugins.length > 0 ? () => this.assertOwnerAdmission() : undefined);
    }
    get lifecycleState() {
        if (this.disposalRequested && (this.registry.state !== "disposed" || this.pendingRebuildCleanup.size > 0))
            return "draining";
        return this.registry.state;
    }
    get generation() {
        return this.registry.currentGeneration;
    }
    /**
     * Create the owner-local deletion operation consumed by the Gateway/CLI
     * barrier. `drain()` closes new contribution admission for the exact plugin
     * path and waits for session/catalog leases plus that instance's disposer.
     * The fence stays installed until `finish()` records the outer file/config
     * commit or its explicit reconciliation outcome.
     */
    createPluginDeletionOwner(target) {
        const binding = Object.freeze({
            projectKey: this.options.projectRoot,
            runtime: this,
            pluginGeneration: this.registry.currentGeneration,
        });
        let result;
        let pending;
        let rebuildCandidates = [];
        const drain = async () => {
            if (!pending) {
                rebuildCandidates = this.registry.findDeletionCandidates({ name: target.pluginName, path: target.pluginPath });
                pending = this.registry.beginDeletion({ name: target.pluginName, path: target.pluginPath });
                if (this.registry.isDeletionFenced({ name: target.pluginName, path: target.pluginPath })) {
                    this.revokeOutputStyles(target.pluginPath);
                }
            }
            result ??= await pending;
            if (result.status !== "authorized") {
                throw Object.assign(new Error(result.reason), { code: result.status });
            }
        };
        const finish = async (outcome) => {
            await drain();
            const deletionResult = result;
            if (!deletionResult || deletionResult.status !== "authorized")
                throw new Error("Plugin deletion is not authorized.");
            if (this.disposalRequested)
                throw new Error("Cannot finish plugin deletion; runtime disposal has started.");
            const completion = deletionResult.authorization.finish(outcome, outcome === "cancelled" ? () => this.rebuildDeletionTarget(rebuildCandidates, target.pluginName, target.pluginPath) : undefined);
            this.pendingDeletionFinishes.add(completion);
            try {
                await completion;
            }
            finally {
                this.pendingDeletionFinishes.delete(completion);
            }
            if (outcome === "cancelled")
                this.syncOutputStylesFromRegistry();
        };
        return Object.freeze({ bindings: Object.freeze([binding]), drain, finish });
    }
    async rebuildDeletionTarget(candidates, pluginName, pluginPath) {
        // Failed candidate cleanup stays owned and is never replayed by another cancellation attempt.
        await Promise.all(this.pendingRebuildCleanup.values());
        if (this.disposalRequested)
            throw new Error("Cannot rebuild plugins; runtime disposal has started.");
        this.assertOwnerAdmission();
        const bySource = new Map();
        for (const candidate of candidates)
            if (!bySource.has(candidate.source))
                bySource.set(candidate.source, candidate);
        const rebuilt = [];
        const oldCallbacks = new Set(candidates.flatMap((plugin) => [...pluginResourceCallbacks(plugin)]));
        try {
            for (const candidate of bySource.values()) {
                if (candidate.source === "builtin" && !candidate.rebuild) {
                    throw new Error("Cancelled builtin deletion requires a resource rebuild factory.");
                }
                const reconstruction = candidate.source === "builtin" ? await candidate.rebuild() : undefined;
                if (candidate.source === "builtin" && !reconstruction) {
                    throw new Error("Cancelled builtin deletion resource rebuild returned no result.");
                }
                const fresh = reconstruction ? reconstruction.plugin : await loadPluginFromPath(candidate.path, candidate.source);
                if (!candidates.includes(fresh) && (!fresh.dispose || !oldCallbacks.has(fresh.dispose)))
                    rebuilt.push(fresh);
                if (candidates.includes(fresh) || [...pluginResourceCallbacks(fresh)].some((callback) => oldCallbacks.has(callback))) {
                    throw new Error("Cancelled plugin deletion rebuild reused an original resource callback.");
                }
                if (fresh.name !== pluginName || resolve(fresh.path) !== resolve(pluginPath) || fresh.source !== candidate.source) {
                    throw new Error("Cancelled plugin deletion rebuild identity mismatch.");
                }
                if (reconstruction && await reconstruction.validate() !== true) {
                    throw new Error("Cancelled plugin deletion resource validation failed.");
                }
            }
            if (this.disposalRequested)
                throw new Error("Cannot publish rebuilt plugins; runtime disposal has started.");
            this.assertOwnerAdmission();
        }
        catch (error) {
            const cleanup = await Promise.allSettled(rebuilt.map((plugin) => this.cleanupRebuiltPlugin(plugin)));
            const failures = cleanup.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
            if (failures.length)
                throw new AggregateError([error, ...failures], "Cancelled plugin reconstruction cleanup is unconfirmed.");
            throw error;
        }
        if (rebuilt.length === 0)
            throw new Error("Cancelled plugin deletion rebuild has no source candidate.");
        return rebuilt;
    }
    cleanupRebuiltPlugin(plugin) {
        const pending = this.pendingRebuildCleanup.get(plugin);
        if (pending)
            return pending;
        const cleanup = Promise.resolve().then(() => plugin.dispose?.());
        this.pendingRebuildCleanup.set(plugin, cleanup);
        void cleanup.then(() => this.pendingRebuildCleanup.delete(plugin), () => { });
        return cleanup;
    }
    syncOutputStylesFromRegistry() {
        this.outputStyleRegistry.clear();
        for (const plugin of this.registry.list()) {
            for (const style of plugin.outputStyles ?? []) {
                this.outputStyleRegistry.set(style.name, toOutputStyle(plugin, style));
            }
        }
    }
    revokeOutputStyles(pluginPath) {
        const root = resolve(pluginPath);
        for (const [name, style] of this.outputStyleRegistry) {
            const stylePath = resolve(style.path);
            const relativePath = relative(root, stylePath);
            if (relativePath === "" || (!relativePath.startsWith("..") && !relativePath.startsWith("../"))) {
                this.outputStyleRegistry.delete(name);
            }
        }
    }
    dispose() {
        if (this.disposalPromise)
            return this.disposalPromise;
        this.disposalRequested = true;
        const pendingRefresh = this.refreshPromise;
        this.disposalPromise = (async () => {
            await pendingRefresh?.catch((caughtError) => { logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.dispose:268", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
            await Promise.allSettled([...this.pendingStyleReloads]);
            await Promise.allSettled([...this.pendingDeletionFinishes]);
            const results = await Promise.allSettled([this.registry.dispose(), ...this.pendingRebuildCleanup.values()]);
            const failures = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
            if (failures.length === 1)
                throw failures[0];
            if (failures.length > 1)
                throw new AggregateError(failures, "Plugin runtime cleanup is unconfirmed.");
        })();
        return this.disposalPromise;
    }
    mcpServers() {
        return Object.assign({}, ...this.registry.list().map((plugin) => plugin.mcpServers ?? {}));
    }
    /**
     * Read-only static instructions aggregator (deferred-feature §5.3 / B3).
     * - Iterates `mcpServers` from every loaded plugin.
     * - Filters entries with a non-empty `instructions: string` field.
     * - Truncates each entry to {@link truncateMcpInstructionString} (2048 chars).
     * - Returns a stable list sorted by `serverName` (avoids prompt-cache thrash).
     *
     * Once C1 (real MCP runtime) lands, the runtime can layer dynamic
     * instructions on top via the same `getAllMcpInstructions` aggregator
     * surface used by `PluginRuntimeExtensionResolver`.
     */
    getAllMcpInstructions() {
        const entries = [];
        const seen = new Set();
        for (const plugin of this.registry.list()) {
            const servers = plugin.mcpServers;
            if (!servers || typeof servers !== "object")
                continue;
            for (const [serverName, raw] of Object.entries(servers)) {
                if (seen.has(serverName))
                    continue;
                if (!raw || typeof raw !== "object")
                    continue;
                const candidate = raw.instructions;
                if (typeof candidate !== "string")
                    continue;
                const trimmed = candidate.trim();
                if (trimmed.length === 0)
                    continue;
                seen.add(serverName);
                entries.push({
                    serverName,
                    instructions: truncateMcpInstructionString(trimmed),
                });
            }
        }
        entries.sort((a, b) => a.serverName.localeCompare(b.serverName));
        return entries;
    }
    lspServers() {
        return Object.assign({}, ...this.registry.list().map((plugin) => plugin.lspServers ?? {}));
    }
    /** @deprecated Use snapshotSessionContributions or snapshotCommandCatalog. */
    snapshotContributions() {
        this.assertContributionAdmission();
        return createContributionSnapshot({
            generation: this.registry.currentGeneration,
            plugins: this.registry.list(),
        });
    }
    snapshotSessionContributions() {
        this.assertContributionAdmission();
        return createSessionContributionSnapshot({
            generation: this.registry.currentGeneration,
            plugins: this.registry.list(),
        });
    }
    acquireSessionContributions(additionalPlugins = []) {
        this.assertContributionAdmission();
        const lease = this.registry.acquire();
        const admittedAdditionalPlugins = additionalPlugins.filter((plugin) => !this.registry.isDeletionFenced({
            name: plugin.name,
            path: plugin.path,
            source: plugin.source,
        }));
        return {
            generation: lease.generation,
            contributions: createSessionContributionSnapshot({
                generation: lease.generation,
                plugins: [...lease.plugins, ...admittedAdditionalPlugins],
            }),
            release: () => lease.release(),
        };
    }
    snapshotCommandCatalog() {
        this.assertContributionAdmission();
        return createCommandCatalogSnapshot({
            generation: this.registry.currentGeneration,
            plugins: this.registry.list(),
        });
    }
    acquireCommandCatalog() {
        this.assertContributionAdmission();
        const lease = this.registry.acquire();
        return {
            generation: lease.generation,
            contributions: createCommandCatalogSnapshot(lease),
            release: () => lease.release(),
        };
    }
    /** @deprecated Use acquireSessionContributions or acquireCommandCatalog. */
    acquireContributionSnapshot() {
        this.assertContributionAdmission();
        const lease = this.registry.acquire();
        return {
            generation: lease.generation,
            contributions: createContributionSnapshot(lease),
            release: () => lease.release(),
        };
    }
    assertContributionAdmission() {
        if (this.disposalRequested) {
            throw new Error("Cannot acquire contributions; plugin runtime is draining.");
        }
        this.assertOwnerAdmission();
    }
    assertOwnerAdmission() {
        const owner = this.options.contributionOwner;
        if (!owner || typeof owner.assertAdmission !== "function") {
            throw Object.assign(new Error("Plugin runtime publication requires an enrolled contribution owner."), { code: "result_unknown" });
        }
        owner.assertAdmission({ runtime: this, projectRoot: this.options.projectRoot, pilotHome: this.options.pilotHome });
    }
    listOutputStyles() {
        return [...this.outputStyleRegistry.values()]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((style) => ({ ...style }));
    }
    getOutputStyle(name) {
        const style = this.outputStyleRegistry.get(name);
        return style ? { ...style } : undefined;
    }
    /**
     * Refresh only output-style files. Other plugin contributions stay in the
     * existing registry, so a style reload cannot change hooks, commands, MCP,
     * skills, or routers for an active project runtime.
     */
    async reloadOutputStyles() {
        if (this.disposalRequested) {
            throw new Error("Cannot reload output styles; plugin runtime is draining.");
        }
        this.assertOwnerAdmission();
        const pending = Promise.resolve().then(() => this.performOutputStyleReload());
        this.pendingStyleReloads.add(pending);
        try {
            return await pending;
        }
        finally {
            this.pendingStyleReloads.delete(pending);
        }
    }
    async performOutputStyleReload() {
        const paths = resolvePluginDirectories({
            projectRoot: this.options.projectRoot,
            pilotHome: this.options.pilotHome,
        });
        const discovered = await discoverPluginPaths([
            { path: paths.globalPluginsDir, source: "global" },
            { path: paths.projectPluginsDir, source: "project" },
        ]);
        const next = new Map();
        for (const plugin of enabledBuiltinPlugins(this.options.builtinPlugins ?? [], this.options.builtinPluginsEnabled ?? {})) {
            if (this.registry.isDeletionFenced({ name: plugin.name, path: plugin.path, source: plugin.source }))
                continue;
            for (const style of plugin.outputStyles ?? []) {
                next.set(style.name, toOutputStyle(plugin, style));
            }
        }
        for (const plugin of discovered) {
            try {
                const loaded = await loadPluginOutputStylesFromPath(plugin.path, plugin.source);
                if (this.registry.isDeletionFenced({ name: loaded.name, path: loaded.path, source: loaded.source }))
                    continue;
                for (const style of loaded.outputStyles) {
                    next.set(style.name, {
                        name: style.name,
                        description: typeof style.frontmatter.description === "string" ? style.frontmatter.description : undefined,
                        content: style.content,
                        path: style.path,
                        plugin: loaded.name,
                        source: loaded.source,
                    });
                }
            }
            catch (caughtError) {
                const code = caughtError.code;
                if (code !== undefined && code !== "ENOENT")
                    throw caughtError;
                logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.reloadOutputStyles:416", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                // A malformed style is omitted from the new registry; unrelated
                // plugin contributions remain available and are not reloaded.
            }
        }
        for (const [key, style] of next) {
            if (this.registry.isDeletionFencedPath(style.plugin, style.path, style.source))
                next.delete(key);
        }
        this.assertOwnerAdmission();
        const changed = [...new Set([
                ...this.outputStyleRegistry.keys(),
                ...next.keys(),
            ])].filter((key) => JSON.stringify(this.outputStyleRegistry.get(key)) !== JSON.stringify(next.get(key)));
        this.outputStyleRegistry.clear();
        for (const [key, style] of next)
            this.outputStyleRegistry.set(key, style);
        return { changed };
    }
    getAllCommands() {
        return [...this.snapshotCommandCatalog().commands];
    }
    getAllSkills() {
        return [...this.snapshotSessionContributions().skills];
    }
    async loadSkillPrompt(extensionId) {
        const plugins = sortByResolutionPriority(this.registry.list());
        for (const plugin of plugins) {
            const prompt = plugin.promptContributions?.find((contribution) => contribution.name === extensionId);
            if (prompt) {
                return prompt.content;
            }
        }
        for (const plugin of plugins) {
            const skill = plugin.skills?.find((entry) => entry.name === extensionId);
            if (skill) {
                return renderSkillContent(skill.content, skill.path);
            }
        }
        // Resolve namespaced plugin skills by their short name only after exact
        // standalone names have had a chance to resolve.
        for (const plugin of plugins) {
            const skill = plugin.skills?.find((entry) => entry.name.endsWith(`:${extensionId}`));
            if (skill) {
                return renderSkillContent(skill.content, skill.path);
            }
        }
        for (const plugin of plugins) {
            const command = plugin.commands?.find((entry) => entry.name === extensionId || entry.name.endsWith(`:${extensionId}`));
            if (command) {
                return command.content;
            }
        }
        return undefined;
    }
    async refresh() {
        return (await this.refreshWithReport()).next;
    }
    async refreshWithReport() {
        if (this.disposalRequested) {
            throw new Error("Cannot refresh plugins; plugin runtime is draining.");
        }
        this.assertOwnerAdmission();
        if (this.refreshPromise)
            return this.refreshPromise;
        const pending = this.performRefreshWithReport();
        this.refreshPromise = pending;
        try {
            return await pending;
        }
        finally {
            if (this.refreshPromise === pending)
                this.refreshPromise = undefined;
        }
    }
    async performRefreshWithReport() {
        const previous = this.registry.list();
        const paths = resolvePluginDirectories({
            projectRoot: this.options.projectRoot,
            pilotHome: this.options.pilotHome,
        });
        const [discovered, discoveredSkills, loadedBuiltins] = await Promise.all([
            discoverPluginPaths([
                { path: paths.globalPluginsDir, source: "global" },
                { path: paths.projectPluginsDir, source: "project" },
            ]),
            discoverSkillPaths([
                ...(this.options.builtinSkillsRoot
                    ? [{ path: this.options.builtinSkillsRoot, source: "builtin" }]
                    : []),
                { path: paths.globalSkillsDir, source: "global" },
                { path: paths.projectSkillsDir, source: "project" },
            ]),
            Promise.all((this.options.builtinPlugins ?? []).map((plugin) => loadPluginFromPath(plugin.path, "builtin").catch((caughtError) => {
                logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.performRefreshWithReport:511", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                const active = this.registry.findActivePlugin({ name: plugin.name, path: plugin.path, source: "builtin" });
                return active ?? plugin;
            }))),
        ]);
        const [pluginAttempts, skillAttempts] = await Promise.all([
            Promise.all(discovered.map((plugin) => loadPluginAttempt(plugin))),
            Promise.all(discoveredSkills.map((skill) => loadSkillAttempt(skill))),
        ]);
        const attempts = [...pluginAttempts, ...skillAttempts];
        const successfulPaths = new Set(attempts
            .filter((attempt) => attempt.plugin !== undefined)
            .map((attempt) => discoveredPathKey(attempt.candidate)));
        const stagedFailures = attempts
            .filter((attempt) => attempt.plugin === undefined && !successfulPaths.has(discoveredPathKey(attempt.candidate)))
            .map((attempt) => ({
            path: attempt.candidate.path,
            source: attempt.candidate.source,
            kind: attempt.kind,
        }));
        // Refresh is a staging transaction for active disk contributions. If an
        // existing source path is still present but no longer loadable, publishing
        // a partial generation would revoke tools/MCP/hooks from live sessions.
        // Keep the old generation intact; a real deletion has no discovered path
        // and therefore continues through normal retirement below.
        if (stagedFailures.some((failure) => previous.some((plugin) => matchesDiscoveredPath(plugin, failure)))) {
            return {
                generation: this.registry.currentGeneration,
                previous,
                next: previous,
                added: [],
                removed: [],
                stagedFailures,
            };
        }
        const plugins = [
            ...enabledBuiltinPlugins(loadedBuiltins, this.options.builtinPluginsEnabled ?? {}),
            ...pluginAttempts.flatMap((attempt) => attempt.plugin ? [attempt.plugin] : []),
        ];
        // A standalone skill can share a name/source with a real plugin. Keep its
        // contribution on that plugin instead of overwriting the plugin's ports.
        for (const attempt of skillAttempts) {
            if (!attempt.plugin)
                continue;
            const skill = attempt.plugin;
            const existing = plugins.findIndex(plugin => plugin.name === skill.name && plugin.source === skill.source);
            if (existing < 0)
                plugins.push(skill);
            else {
                const plugin = plugins[existing];
                plugins[existing] = { ...plugin, skills: [...(plugin.skills ?? []), ...(skill.skills ?? [])] };
            }
        }
        this.assertOwnerAdmission();
        const replacement = this.registry.replaceAll(plugins);
        const retirement = replacement.disposeRemoved();
        if (replacement.retiringLeaseCount === 0) {
            await retirement;
        }
        else {
            // A session retaining this generation observes disposal failure during
            // its own release. New sessions must select the published generation
            // instead of waiting for an unrelated active session to finish.
            void retirement.catch((caughtError) => { logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.performRefreshWithReport:564", caughtError, "debug", {}); return undefined; });
        }
        this.outputStyleRegistry.clear();
        for (const plugin of replacement.next) {
            for (const style of plugin.outputStyles ?? []) {
                this.outputStyleRegistry.set(style.name, toOutputStyle(plugin, style));
            }
        }
        const published = replacement.next;
        return {
            generation: replacement.generation,
            previous,
            next: published,
            added: published.filter((plugin) => !hasPlugin(previous, plugin)),
            removed: previous.filter((plugin) => !hasPlugin(published, plugin)),
            stagedFailures,
        };
    }
}
async function loadPluginAttempt(candidate) {
    try {
        return {
            candidate,
            kind: "plugin",
            plugin: await loadPluginFromPath(candidate.path, candidate.source),
        };
    }
    catch (caughtError) {
        logCaughtError("extension/plugins/runtime/PluginRuntime.loadPluginAttempt:596", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        return { candidate, kind: "plugin" };
    }
}
async function loadSkillAttempt(candidate) {
    try {
        return {
            candidate,
            kind: "skill",
            plugin: await loadSkillFromPath(candidate.path, candidate.source),
        };
    }
    catch (caughtError) {
        logCaughtError("extension/plugins/runtime/PluginRuntime.loadSkillAttempt:608", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        return { candidate, kind: "skill" };
    }
}
function discoveredPathKey(candidate) {
    return `${candidate.source}:${candidate.path}`;
}
function matchesDiscoveredPath(plugin, candidate) {
    return plugin.source === candidate.source && plugin.path === candidate.path;
}
function createContributionSnapshot(input) {
    const plugins = [...input.plugins];
    return {
        generation: input.generation,
        plugins,
        tools: collectPluginToolContributions(plugins),
        routers: collectPluginRouterContributions(plugins),
        commands: collectCommandContributions(plugins),
        skills: collectSkillContributions(plugins),
        outputStyles: plugins.flatMap((plugin) => plugin.outputStyles ?? []),
        hooks: loadPluginHooks(plugins),
        mcpServers: collectMcpServers(plugins),
        lspServers: collectLspServers(plugins),
        mcpInstructions: collectMcpInstructions(plugins),
    };
}
function createSessionContributionSnapshot(input) {
    const plugins = [...input.plugins];
    return Object.freeze({
        generation: input.generation,
        tools: Object.freeze(collectPluginToolContributions(plugins)),
        routers: Object.freeze(collectPluginRouterContributions(plugins)),
        commands: Object.freeze(collectCommandContributions(plugins)),
        skills: Object.freeze(collectSkillContributions(plugins)),
        prompts: Object.freeze(collectPluginPromptContributions(plugins)),
        hooks: Object.freeze(loadPluginHooks(plugins)),
        mcpServers: Object.freeze(collectMcpServers(plugins)),
        mcpInstructions: Object.freeze(collectMcpInstructions(plugins)),
    });
}
function createCommandCatalogSnapshot(input) {
    return Object.freeze({
        generation: input.generation,
        commands: Object.freeze(collectCommandContributions(input.plugins)),
    });
}
function collectMcpServers(plugins) {
    return Object.assign({}, ...plugins.map((plugin) => plugin.mcpServers ?? {}));
}
function collectLspServers(plugins) {
    return Object.assign({}, ...plugins.map((plugin) => plugin.lspServers ?? {}));
}
function collectMcpInstructions(plugins) {
    const entries = [];
    const seen = new Set();
    for (const plugin of plugins) {
        const servers = plugin.mcpServers;
        if (!servers || typeof servers !== "object")
            continue;
        for (const [serverName, raw] of Object.entries(servers)) {
            if (seen.has(serverName))
                continue;
            if (!raw || typeof raw !== "object")
                continue;
            const candidate = raw.instructions;
            if (typeof candidate !== "string")
                continue;
            const trimmed = candidate.trim();
            if (trimmed.length === 0)
                continue;
            seen.add(serverName);
            entries.push({
                serverName,
                instructions: truncateMcpInstructionString(trimmed),
            });
        }
    }
    entries.sort((a, b) => a.serverName.localeCompare(b.serverName));
    return entries;
}
function enabledBuiltinPlugins(plugins, enabled) {
    return plugins.filter((plugin) => plugin.source !== "builtin" || enabled[plugin.name] !== false);
}
function pluginResourceCallbacks(plugin) {
    const callbacks = new Set(), visited = new Set();
    const visit = (value) => {
        if (typeof value === "function") {
            callbacks.add(value);
            return;
        }
        if (!value || typeof value !== "object" || visited.has(value))
            return;
        visited.add(value);
        for (const [key, child] of Object.entries(value))
            if (key !== "rebuild")
                visit(child);
    };
    visit(plugin);
    return callbacks;
}
function hasPlugin(plugins, plugin) {
    return plugins.some((candidate) => candidate.name === plugin.name && candidate.source === plugin.source);
}
function toCommandContribution(plugin, command) {
    return {
        name: command.name,
        description: typeof command.frontmatter.description === "string" ? command.frontmatter.description : undefined,
        argumentHint: typeof command.frontmatter["argument-hint"] === "string"
            ? command.frontmatter["argument-hint"]
            : undefined,
        content: command.content,
        namespace: plugin.name,
    };
}
function toOutputStyle(plugin, style) {
    return {
        name: style.name,
        description: typeof style.frontmatter.description === "string" ? style.frontmatter.description : undefined,
        content: style.content,
        path: style.path,
        plugin: plugin.name,
        source: plugin.source,
    };
}
/**
 * Select one immutable command body per model-facing command name. Plugin
 * discovery order is not a command-resolution policy: project overrides
 * global, which overrides builtin, matching the existing skill contract.
 */
function collectCommandContributions(plugins) {
    const selected = new Map();
    for (const plugin of plugins) {
        const priority = sourcePriority(plugin.source);
        for (const command of plugin.commands ?? []) {
            const contribution = toCommandContribution(plugin, command);
            const existing = selected.get(contribution.name);
            if (!existing || priority >= existing.priority) {
                selected.set(contribution.name, { contribution, priority });
            }
        }
    }
    return [...selected.values()]
        .map((entry) => entry.contribution)
        .sort((left, right) => left.name.localeCompare(right.name));
}
function toSkillContribution(plugin, skill) {
    return {
        name: skill.name,
        description: typeof skill.frontmatter.description === "string" ? skill.frontmatter.description : undefined,
        path: skill.path,
        content: skill.content,
        namespace: plugin.name,
    };
}
function sourcePriority(source) {
    switch (source) {
        case "project":
            return 2;
        case "global":
            return 1;
        case "builtin":
        default:
            return 0;
    }
}
export function collectPluginPromptContributions(plugins) {
    const selected = new Map();
    for (const plugin of plugins) {
        const priority = sourcePriority(plugin.source);
        for (const prompt of plugin.promptContributions ?? []) {
            const rawName = prompt.name.trim();
            if (rawName.length === 0 || prompt.content.trim().length === 0)
                continue;
            const name = `${plugin.name}:${rawName}`;
            const existing = selected.get(name);
            if (!existing || priority >= existing.priority) {
                selected.set(name, {
                    priority,
                    contribution: { name, namespace: plugin.name, content: prompt.content },
                });
            }
        }
    }
    return [...selected.values()]
        .map((entry) => entry.contribution)
        .sort((left, right) => left.name.localeCompare(right.name));
}
function sortByResolutionPriority(plugins) {
    return [...plugins].sort((a, b) => sourcePriority(b.source) - sourcePriority(a.source));
}
/**
 * Select one deterministic definition per model-visible tool name. The
 * project/global/builtin precedence mirrors prompt and skill resolution;
 * ties use the plugin name so filesystem discovery order never changes a
 * session's tool schema.
 */
export function collectPluginToolContributions(plugins) {
    const selected = new Map();
    for (const plugin of plugins) {
        const priority = sourcePriority(plugin.source);
        for (const group of plugin.toolContributions ?? []) {
            for (const tool of group.tools) {
                const name = tool.name.trim();
                if (name.length === 0)
                    continue;
                const contribution = {
                    namespace: plugin.name,
                    tool: cloneToolDefinition(tool),
                };
                const existing = selected.get(name);
                if (!existing
                    || priority > existing.priority
                    || (priority === existing.priority && contribution.namespace.localeCompare(existing.contribution.namespace) < 0)) {
                    selected.set(name, { contribution, priority });
                }
            }
        }
    }
    return [...selected.values()]
        .map((entry) => entry.contribution)
        .sort((left, right) => left.tool.name.localeCompare(right.tool.name));
}
function collectPluginRouterContributions(plugins) {
    const selected = new Map();
    for (const plugin of plugins) {
        const priority = sourcePriority(plugin.source);
        for (const router of plugin.routerContributions ?? []) {
            const id = router.id.trim();
            if (id.length === 0)
                continue;
            const contribution = { namespace: plugin.name, contribution: router };
            const existing = selected.get(id);
            if (!existing
                || priority > existing.priority
                || (priority === existing.priority && contribution.namespace.localeCompare(existing.contribution.namespace) < 0)) {
                selected.set(id, { contribution, priority });
            }
        }
    }
    return [...selected.values()]
        .map((entry) => entry.contribution)
        .sort((left, right) => left.contribution.id.localeCompare(right.contribution.id));
}
function cloneToolDefinition(tool) {
    return {
        ...tool,
        ...(tool.aliases ? { aliases: [...tool.aliases] } : {}),
        ...(tool.requiredRuntimeCapabilities ? { requiredRuntimeCapabilities: [...tool.requiredRuntimeCapabilities] } : {}),
    };
}
function collectSkillContributions(plugins) {
    const selected = new Map();
    for (const plugin of plugins) {
        const priority = sourcePriority(plugin.source);
        for (const skill of plugin.skills ?? []) {
            const contribution = toSkillContribution(plugin, skill);
            const existing = selected.get(contribution.name);
            if (!existing || priority >= existing.priority) {
                selected.set(contribution.name, { contribution, priority });
            }
        }
    }
    return [...selected.values()].map((entry) => entry.contribution);
}
