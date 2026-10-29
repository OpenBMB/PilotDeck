import { logCaughtError } from "../../../composition/catchLogging.js";
import { relative, resolve } from "node:path";
import { resolvePluginDirectories } from "../discovery/PluginDirectoryResolver.js";
import {
  discoverPluginPaths,
  discoverSkillPaths,
  type DiscoveredPluginPath,
} from "../discovery/discoverLocalPlugins.js";
import {
  loadPluginFromPath,
  loadPluginOutputStylesFromPath,
  loadSkillFromPath,
} from "../loading/PluginLoader.js";
import { loadPluginHooks } from "../loading/PluginHookLoader.js";
import type { LoadedPluginCommand } from "../loading/PluginCommandLoader.js";
import type { PilotDeckLoadedPlugin } from "../protocol/plugin.js";
import {
  PluginRegistry,
  type PluginDeletionOutcome,
  type PluginDeletionResult,
  type PluginRegistryLease,
} from "./PluginRegistry.js";
import { truncateMcpInstructionString } from "./truncateMcpString.js";
import type { PilotDeckHooksSettings } from "../../hooks/protocol/settings.js";
import type { PilotDeckToolDefinition } from "../../../tool/protocol/types.js";
import { renderSkillContent } from "../../skills/renderSkillContent.js";
import type { RouterContribution } from "../../contributions/RouterContribution.js";
import type { PilotDeckCustomRouter } from "../../../router/customRouter/customRouter.js";

/**
 * Static MCP server contribution shape callers can rely on. Manifests load
 * `mcpServers` as `Record<string, unknown>` to stay forward-compatible, so
 * this type is *advisory* — the runtime only reads `instructions` and falls
 * back gracefully when missing.
 */
export type PilotDeckMcpServerStaticSpec = {
  instructions?: string;
  [key: string]: unknown;
};

/**
 * Aggregated B3 instruction entry (always non-empty `instructions`). Exposed
 * as a stricter alias of {@link PluginMcpInstruction} so callers that only
 * care about *populated* entries keep a non-optional `instructions` field.
 */
export type PilotDeckMcpInstructionEntry = {
  serverName: string;
  instructions: string;
};

export type PluginRuntimeOptions = {
  observation?: import("../../../agent/runtime/observation/RuntimeObservation.js").RuntimeObservation;
  projectRoot: string;
  pilotHome: string;
  /** Read-only skills shipped with the active PilotDeck build. */
  builtinSkillsRoot?: string;
  builtinPlugins?: PilotDeckLoadedPlugin[];
  builtinPluginsEnabled?: Record<string, boolean>;
  /** Original host owner enrollment; parsers can be used independently without a runtime. */
  contributionOwner?: PluginRuntimeContributionOwner;
};

export type PluginRuntimeContributionOwner = {
  assertAdmission(input: { runtime: object; projectRoot: string; pilotHome: string }): void;
};

export type PluginDeletionOwnerBinding = Readonly<{
  projectKey: string;
  runtime: object;
  pluginGeneration: number;
}>;

export type PluginDeletionOwner = Readonly<{
  bindings: readonly PluginDeletionOwnerBinding[];
  drain(): Promise<void>;
  finish(outcome: PluginDeletionOutcome): Promise<void>;
}>;

export type PluginRefreshResult = {
  generation: number;
  previous: PilotDeckLoadedPlugin[];
  next: PilotDeckLoadedPlugin[];
  added: PilotDeckLoadedPlugin[];
  removed: PilotDeckLoadedPlugin[];
  /** Disk candidates that could not be loaded during staging. */
  stagedFailures: PluginRefreshFailure[];
};

export type PluginRefreshFailure = {
  path: string;
  source: PilotDeckLoadedPlugin["source"];
  kind: "plugin" | "skill";
};

export type PluginCommandContribution = {
  name: string;
  description?: string;
  argumentHint?: string;
  /** Command instructions from the exact plugin generation. */
  content?: string;
  namespace?: string;
};

export type PluginSkillContribution = {
  name: string;
  description?: string;
  /** Absolute path to the resolved SKILL.md. */
  path: string;
  /** Parsed Markdown body retained with the immutable plugin generation. */
  content?: string;
  namespace?: string;
};

export type PluginMcpInstruction = {
  serverName: string;
  instructions?: string;
};

/** A frozen plugin tool definition together with its source namespace. */
export type PluginToolContribution = {
  namespace: string;
  tool: PilotDeckToolDefinition;
};

/** A custom-router contribution retained with one plugin generation. */
export type PluginRouterContribution = {
  namespace: string;
  contribution: RouterContribution;
};

export type PluginPromptContribution = {
  name: string;
  namespace: string;
  content: string;
};

export type OutputStyleContribution = {
  name: string;
  description?: string;
  content: string;
  path: string;
  plugin?: string;
  source?: PilotDeckLoadedPlugin["source"];
};

/** Read-only contribution view over a fixed plugin generation. */
export class PluginRuntimeView {
  constructor(private readonly plugins: readonly PilotDeckLoadedPlugin[], private readonly assertAdmission?: () => void) {
    if (plugins.some(plugin => pluginResourceCallbacks(plugin).size > 0) && !assertAdmission) {
      throw Object.assign(new Error("Executable plugin views require an enrolled contribution owner."), { code: "result_unknown" });
    }
    assertAdmission?.();
  }

  snapshot(): PilotDeckLoadedPlugin[] {
    this.assertAdmission?.();
    return [...this.plugins];
  }

  mcpServers(): Record<string, unknown> {
    return collectMcpServers(this.plugins);
  }

  getAllMcpInstructions(): PilotDeckMcpInstructionEntry[] {
    return collectMcpInstructions(this.plugins);
  }

  snapshotContributions(): PluginContributionSnapshot {
    this.assertAdmission?.();
    return createContributionSnapshot({ generation: 0, plugins: this.plugins });
  }

  listOutputStyles(): OutputStyleContribution[] {
    return this.plugins
      .flatMap((plugin) => (plugin.outputStyles ?? []).map((style) => toOutputStyle(plugin, style)))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  getOutputStyle(name: string): OutputStyleContribution | undefined {
    return this.listOutputStyles().find((style) => style.name === name);
  }

  getAllCommands(): PluginCommandContribution[] {
    return collectCommandContributions(this.plugins);
  }

  getAllSkills(): PluginSkillContribution[] {
    return collectSkillContributions(this.plugins);
  }

  lookupRouter(extensionId: string): PilotDeckCustomRouter | undefined {
    this.assertAdmission?.();
    return collectPluginRouterContributions(this.plugins)
      .find((entry) => entry.contribution.id === extensionId)
      ?.contribution.createCustomRouter();
  }

  async loadSkillPrompt(extensionId: string): Promise<string | undefined> {
    const plugins = sortByResolutionPriority([...this.plugins]);
    for (const plugin of plugins) {
      const prompt = plugin.promptContributions?.find((entry) => entry.name === extensionId);
      if (prompt) return prompt.content;
    }
    for (const plugin of plugins) {
      const skill = plugin.skills?.find((entry) => entry.name === extensionId || entry.name.endsWith(`:${extensionId}`));
      if (skill) return renderSkillContent(skill.content, skill.path);
    }
    for (const plugin of plugins) {
      const command = plugin.commands?.find((entry) => entry.name === extensionId || entry.name.endsWith(`:${extensionId}`));
      if (command) return command.content;
    }
    return undefined;
  }
}

export type PluginSessionContributionSnapshot = Readonly<{
  generation: number;
  tools: readonly PluginToolContribution[];
  routers: readonly PluginRouterContribution[];
  commands: readonly PluginCommandContribution[];
  skills: readonly PluginSkillContribution[];
  prompts: readonly PluginPromptContribution[];
  hooks: Readonly<PilotDeckHooksSettings>;
  mcpServers: Readonly<Record<string, unknown>>;
  mcpInstructions: readonly PluginMcpInstruction[];
}>;

export type PluginCommandCatalogSnapshot = Readonly<{
  generation: number;
  commands: readonly PluginCommandContribution[];
}>;

export type PluginSessionContributionLease = {
  readonly generation: number;
  readonly contributions: PluginSessionContributionSnapshot;
  release(): Promise<void>;
};

export type PluginCommandCatalogLease = {
  readonly generation: number;
  readonly contributions: PluginCommandCatalogSnapshot;
  release(): Promise<void>;
};

/** @deprecated Use a consumer-specific session or command catalog snapshot. */
export type PluginContributionSnapshot = {
  generation: number;
  plugins: PilotDeckLoadedPlugin[];
  tools: PluginToolContribution[];
  routers: PluginRouterContribution[];
  commands: PluginCommandContribution[];
  skills: PluginSkillContribution[];
  outputStyles: LoadedPluginCommand[];
  hooks: PilotDeckHooksSettings;
  mcpServers: Record<string, unknown>;
  lspServers: Record<string, unknown>;
  mcpInstructions: PluginMcpInstruction[];
};

/**
 * @deprecated Use PluginSessionContributionLease or PluginCommandCatalogLease.
 *
 * A session-scoped retain on one immutable plugin contribution generation.
 * Releasing it permits a retired plugin instance to run its disposer.
 */
export type PluginContributionLease = {
  readonly generation: number;
  readonly contributions: PluginContributionSnapshot;
  release(): Promise<void>;
};

export class PluginRuntime {
  private readonly registry: PluginRegistry;
  private readonly outputStyleRegistry = new Map<string, OutputStyleContribution>();
  private refreshPromise?: Promise<PluginRefreshResult>;
  private readonly pendingStyleReloads = new Set<Promise<{ changed: string[] }>>();
  private disposalPromise?: Promise<void>;
  private disposalRequested = false;
  private readonly pendingDeletionFinishes = new Set<Promise<void>>();
  private readonly pendingRebuildCleanup = new Map<PilotDeckLoadedPlugin, Promise<void>>();

  constructor(private readonly options: PluginRuntimeOptions) {
    this.registry = new PluginRegistry(options.observation);
  }

  snapshot(): PilotDeckLoadedPlugin[] {
    if (this.registry.list().length > 0) this.assertOwnerAdmission();
    return this.registry.list();
  }

  describeLoadedPlugins() {
    return this.registry.list().map(plugin => ({
      name: plugin.name, version: plugin.manifest.version, path: plugin.path, source: plugin.source,
    }));
  }

  createView(additional: readonly PilotDeckLoadedPlugin[] = []): PluginRuntimeView {
    if (this.registry.list().length > 0 || additional.length > 0) this.assertOwnerAdmission();
    const admittedAdditional = additional.filter((plugin) => !this.registry.isDeletionFenced({
      name: plugin.name,
      path: plugin.path,
      source: plugin.source,
    }));
    const plugins = [...this.registry.list(), ...admittedAdditional];
    return new PluginRuntimeView(plugins, plugins.length > 0 ? () => this.assertOwnerAdmission() : undefined);
  }

  get lifecycleState() {
    if (this.disposalRequested && (this.registry.state !== "disposed" || this.pendingRebuildCleanup.size > 0)) return "draining";
    return this.registry.state;
  }

  get generation(): number {
    return this.registry.currentGeneration;
  }

  /**
   * Create the owner-local deletion operation consumed by the Gateway/CLI
   * barrier. `drain()` closes new contribution admission for the exact plugin
   * path and waits for session/catalog leases plus that instance's disposer.
   * The fence stays installed until `finish()` records the outer file/config
   * commit or its explicit reconciliation outcome.
   */
  createPluginDeletionOwner(target: { pluginName: string; pluginPath: string }): PluginDeletionOwner {
    const binding: PluginDeletionOwnerBinding = Object.freeze({
      projectKey: this.options.projectRoot,
      runtime: this,
      pluginGeneration: this.registry.currentGeneration,
    });
    let result: PluginDeletionResult | undefined;
    let pending: Promise<PluginDeletionResult> | undefined;
    let rebuildCandidates: readonly PilotDeckLoadedPlugin[] = [];
    const drain = async (): Promise<void> => {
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
    const finish = async (
      outcome: PluginDeletionOutcome,
    ): Promise<void> => {
      await drain();
      const deletionResult = result;
      if (!deletionResult || deletionResult.status !== "authorized") throw new Error("Plugin deletion is not authorized.");
      if (this.disposalRequested) throw new Error("Cannot finish plugin deletion; runtime disposal has started.");
      const completion = deletionResult.authorization.finish(
        outcome,
        outcome === "cancelled" ? () => this.rebuildDeletionTarget(rebuildCandidates, target.pluginName, target.pluginPath) : undefined,
      );
      this.pendingDeletionFinishes.add(completion);
      try { await completion; }
      finally { this.pendingDeletionFinishes.delete(completion); }
      if (outcome === "cancelled") this.syncOutputStylesFromRegistry();
    };
    return Object.freeze({ bindings: Object.freeze([binding]), drain, finish });
  }

  private async rebuildDeletionTarget(
    candidates: readonly PilotDeckLoadedPlugin[],
    pluginName: string,
    pluginPath: string,
  ): Promise<readonly PilotDeckLoadedPlugin[]> {
    // Failed candidate cleanup stays owned and is never replayed by another cancellation attempt.
    await Promise.all(this.pendingRebuildCleanup.values());
    if (this.disposalRequested) throw new Error("Cannot rebuild plugins; runtime disposal has started.");
    this.assertOwnerAdmission();
    const bySource = new Map<PilotDeckLoadedPlugin["source"], PilotDeckLoadedPlugin>();
    for (const candidate of candidates) if (!bySource.has(candidate.source)) bySource.set(candidate.source, candidate);
    const rebuilt: PilotDeckLoadedPlugin[] = [];
    const oldCallbacks = new Set(candidates.flatMap((plugin) => [...pluginResourceCallbacks(plugin)]));
    try {
      for (const candidate of bySource.values()) {
        if (candidate.source === "builtin" && !candidate.rebuild) {
          throw new Error("Cancelled builtin deletion requires a resource rebuild factory.");
        }
        const reconstruction = candidate.source === "builtin" ? await candidate.rebuild!() : undefined;
        if (candidate.source === "builtin" && !reconstruction) {
          throw new Error("Cancelled builtin deletion resource rebuild returned no result.");
        }
        const fresh = reconstruction ? reconstruction.plugin : await loadPluginFromPath(candidate.path, candidate.source);
        if (!candidates.includes(fresh) && (!fresh.dispose || !oldCallbacks.has(fresh.dispose))) rebuilt.push(fresh);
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
      if (this.disposalRequested) throw new Error("Cannot publish rebuilt plugins; runtime disposal has started.");
      this.assertOwnerAdmission();
    } catch (error) {
      const cleanup = await Promise.allSettled(rebuilt.map((plugin) => this.cleanupRebuiltPlugin(plugin)));
      const failures = cleanup.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
      if (failures.length) throw new AggregateError([error, ...failures], "Cancelled plugin reconstruction cleanup is unconfirmed.");
      throw error;
    }
    if (rebuilt.length === 0) throw new Error("Cancelled plugin deletion rebuild has no source candidate.");
    return rebuilt;
  }

  private cleanupRebuiltPlugin(plugin: PilotDeckLoadedPlugin): Promise<void> {
    const pending = this.pendingRebuildCleanup.get(plugin);
    if (pending) return pending;
    const cleanup = Promise.resolve().then(() => plugin.dispose?.());
    this.pendingRebuildCleanup.set(plugin, cleanup);
    void cleanup.then(() => this.pendingRebuildCleanup.delete(plugin), () => {});
    return cleanup;
  }

  private syncOutputStylesFromRegistry(): void {
    this.outputStyleRegistry.clear();
    for (const plugin of this.registry.list()) {
      for (const style of plugin.outputStyles ?? []) {
        this.outputStyleRegistry.set(style.name, toOutputStyle(plugin, style));
      }
    }
  }

  private revokeOutputStyles(pluginPath: string): void {
    const root = resolve(pluginPath);
    for (const [name, style] of this.outputStyleRegistry) {
      const stylePath = resolve(style.path);
      const relativePath = relative(root, stylePath);
      if (relativePath === "" || (!relativePath.startsWith("..") && !relativePath.startsWith("../"))) {
        this.outputStyleRegistry.delete(name);
      }
    }
  }

  dispose(): Promise<void> {
    if (this.disposalPromise) return this.disposalPromise;
    this.disposalRequested = true;
    const pendingRefresh = this.refreshPromise;
    this.disposalPromise = (async () => {
      await pendingRefresh?.catch((caughtError: unknown) => { logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.dispose:268", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
      await Promise.allSettled([...this.pendingStyleReloads]);
      await Promise.allSettled([...this.pendingDeletionFinishes]);
      const results = await Promise.allSettled([this.registry.dispose(), ...this.pendingRebuildCleanup.values()]);
      const failures = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
      if (failures.length === 1) throw failures[0];
      if (failures.length > 1) throw new AggregateError(failures, "Plugin runtime cleanup is unconfirmed.");
    })();
    return this.disposalPromise;
  }

  mcpServers(): Record<string, unknown> {
    return Object.assign({}, ...this.registry.list().map((plugin) => plugin.mcpServers ?? {})) as Record<string, unknown>;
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
  getAllMcpInstructions(): PilotDeckMcpInstructionEntry[] {
    const entries: PilotDeckMcpInstructionEntry[] = [];
    const seen = new Set<string>();
    for (const plugin of this.registry.list()) {
      const servers = plugin.mcpServers;
      if (!servers || typeof servers !== "object") continue;
      for (const [serverName, raw] of Object.entries(servers)) {
        if (seen.has(serverName)) continue;
        if (!raw || typeof raw !== "object") continue;
        const candidate = (raw as PilotDeckMcpServerStaticSpec).instructions;
        if (typeof candidate !== "string") continue;
        const trimmed = candidate.trim();
        if (trimmed.length === 0) continue;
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

  lspServers(): Record<string, unknown> {
    return Object.assign({}, ...this.registry.list().map((plugin) => plugin.lspServers ?? {})) as Record<string, unknown>;
  }

  /** @deprecated Use snapshotSessionContributions or snapshotCommandCatalog. */
  snapshotContributions(): PluginContributionSnapshot {
    this.assertContributionAdmission();
    return createContributionSnapshot({
      generation: this.registry.currentGeneration,
      plugins: this.registry.list(),
    });
  }

  snapshotSessionContributions(): PluginSessionContributionSnapshot {
    this.assertContributionAdmission();
    return createSessionContributionSnapshot({
      generation: this.registry.currentGeneration,
      plugins: this.registry.list(),
    });
  }

  acquireSessionContributions(
    additionalPlugins: readonly PilotDeckLoadedPlugin[] = [],
  ): PluginSessionContributionLease {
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

  snapshotCommandCatalog(): PluginCommandCatalogSnapshot {
    this.assertContributionAdmission();
    return createCommandCatalogSnapshot({
      generation: this.registry.currentGeneration,
      plugins: this.registry.list(),
    });
  }

  acquireCommandCatalog(): PluginCommandCatalogLease {
    this.assertContributionAdmission();
    const lease = this.registry.acquire();
    return {
      generation: lease.generation,
      contributions: createCommandCatalogSnapshot(lease),
      release: () => lease.release(),
    };
  }

  /** @deprecated Use acquireSessionContributions or acquireCommandCatalog. */
  acquireContributionSnapshot(): PluginContributionLease {
    this.assertContributionAdmission();
    const lease = this.registry.acquire();
    return {
      generation: lease.generation,
      contributions: createContributionSnapshot(lease),
      release: () => lease.release(),
    };
  }

  private assertContributionAdmission(): void {
    if (this.disposalRequested) {
      throw new Error("Cannot acquire contributions; plugin runtime is draining.");
    }
    this.assertOwnerAdmission();
  }

  private assertOwnerAdmission(): void {
    const owner = this.options.contributionOwner;
    if (!owner || typeof owner.assertAdmission !== "function") {
      throw Object.assign(new Error("Plugin runtime publication requires an enrolled contribution owner."), { code: "result_unknown" });
    }
    owner.assertAdmission({ runtime: this, projectRoot: this.options.projectRoot, pilotHome: this.options.pilotHome });
  }

  listOutputStyles(): OutputStyleContribution[] {
    return [...this.outputStyleRegistry.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((style) => ({ ...style }));
  }

  getOutputStyle(name: string): OutputStyleContribution | undefined {
    const style = this.outputStyleRegistry.get(name);
    return style ? { ...style } : undefined;
  }

  /**
   * Refresh only output-style files. Other plugin contributions stay in the
   * existing registry, so a style reload cannot change hooks, commands, MCP,
   * skills, or routers for an active project runtime.
   */
  async reloadOutputStyles(): Promise<{ changed: string[] }> {
    if (this.disposalRequested) {
      throw new Error("Cannot reload output styles; plugin runtime is draining.");
    }
    this.assertOwnerAdmission();
    const pending = Promise.resolve().then(() => this.performOutputStyleReload());
    this.pendingStyleReloads.add(pending);
    try {
      return await pending;
    } finally {
      this.pendingStyleReloads.delete(pending);
    }
  }

  private async performOutputStyleReload(): Promise<{ changed: string[] }> {
    const paths = resolvePluginDirectories({
      projectRoot: this.options.projectRoot,
      pilotHome: this.options.pilotHome,
    });
    const discovered = await discoverPluginPaths([
      { path: paths.globalPluginsDir, source: "global" },
      { path: paths.projectPluginsDir, source: "project" },
    ]);
    const next = new Map<string, OutputStyleContribution>();
    for (const plugin of enabledBuiltinPlugins(this.options.builtinPlugins ?? [], this.options.builtinPluginsEnabled ?? {})) {
      if (this.registry.isDeletionFenced({ name: plugin.name, path: plugin.path, source: plugin.source })) continue;
      for (const style of plugin.outputStyles ?? []) {
        next.set(style.name, toOutputStyle(plugin, style));
      }
    }
    for (const plugin of discovered) {
      try {
        const loaded = await loadPluginOutputStylesFromPath(plugin.path, plugin.source);
        if (this.registry.isDeletionFenced({ name: loaded.name, path: loaded.path, source: loaded.source })) continue;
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
      } catch (caughtError) {
        const code = (caughtError as NodeJS.ErrnoException).code;
        if (code !== undefined && code !== "ENOENT") throw caughtError;
        logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.reloadOutputStyles:416", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        // A malformed style is omitted from the new registry; unrelated
        // plugin contributions remain available and are not reloaded.
      }
    }
    for (const [key, style] of next) {
      if (this.registry.isDeletionFencedPath(style.plugin, style.path, style.source)) next.delete(key);
    }
    this.assertOwnerAdmission();
    const changed = [...new Set([
      ...this.outputStyleRegistry.keys(),
      ...next.keys(),
    ])].filter((key) => JSON.stringify(this.outputStyleRegistry.get(key)) !== JSON.stringify(next.get(key)));
    this.outputStyleRegistry.clear();
    for (const [key, style] of next) this.outputStyleRegistry.set(key, style);
    return { changed };
  }

  getAllCommands(): PluginCommandContribution[] {
    return [...this.snapshotCommandCatalog().commands];
  }

  getAllSkills(): PluginSkillContribution[] {
    return [...this.snapshotSessionContributions().skills];
  }

  async loadSkillPrompt(extensionId: string): Promise<string | undefined> {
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

  async refresh(): Promise<PilotDeckLoadedPlugin[]> {
    return (await this.refreshWithReport()).next;
  }

  async refreshWithReport(): Promise<PluginRefreshResult> {
    if (this.disposalRequested) {
      throw new Error("Cannot refresh plugins; plugin runtime is draining.");
    }
    this.assertOwnerAdmission();
    if (this.refreshPromise) return this.refreshPromise;
    const pending = this.performRefreshWithReport();
    this.refreshPromise = pending;
    try {
      return await pending;
    } finally {
      if (this.refreshPromise === pending) this.refreshPromise = undefined;
    }
  }

  private async performRefreshWithReport(): Promise<PluginRefreshResult> {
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
          ? [{ path: this.options.builtinSkillsRoot, source: "builtin" as const }]
          : []),
        { path: paths.globalSkillsDir, source: "global" },
        { path: paths.projectSkillsDir, source: "project" },
      ]),
      Promise.all(
        (this.options.builtinPlugins ?? []).map((plugin) =>
          loadPluginFromPath(plugin.path, "builtin").catch((caughtError: unknown) => {
            logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.performRefreshWithReport:511", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            const active = this.registry.findActivePlugin({ name: plugin.name, path: plugin.path, source: "builtin" });
            return active ?? plugin;
          }),
        ),
      ),
    ]);
    const [pluginAttempts, skillAttempts] = await Promise.all([
      Promise.all(
        discovered.map((plugin) => loadPluginAttempt(plugin)),
      ),
      Promise.all(
        discoveredSkills.map((skill) => loadSkillAttempt(skill)),
      ),
    ]);
    const attempts = [...pluginAttempts, ...skillAttempts];
    const successfulPaths = new Set(
      attempts
        .filter((attempt): attempt is PluginLoadAttempt & { plugin: PilotDeckLoadedPlugin } => attempt.plugin !== undefined)
        .map((attempt) => discoveredPathKey(attempt.candidate)),
    );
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
      if (!attempt.plugin) continue;
      const skill = attempt.plugin;
      const existing = plugins.findIndex(plugin => plugin.name === skill.name && plugin.source === skill.source);
      if (existing < 0) plugins.push(skill);
      else {
        const plugin = plugins[existing]!;
        plugins[existing] = { ...plugin, skills: [...(plugin.skills ?? []), ...(skill.skills ?? [])] };
      }
    }
    this.assertOwnerAdmission();
    const replacement = this.registry.replaceAll(plugins);
    const retirement = replacement.disposeRemoved();
    if (replacement.retiringLeaseCount === 0) {
      await retirement;
    } else {
      // A session retaining this generation observes disposal failure during
      // its own release. New sessions must select the published generation
      // instead of waiting for an unrelated active session to finish.
      void retirement.catch((caughtError: unknown) => { logCaughtError("extension/plugins/runtime/PluginRuntime.PluginRuntime.performRefreshWithReport:564", caughtError, "debug", {}); return undefined; });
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

type PluginLoadAttempt = {
  candidate: DiscoveredPluginPath;
  kind: "plugin" | "skill";
  plugin?: PilotDeckLoadedPlugin;
};

async function loadPluginAttempt(candidate: DiscoveredPluginPath): Promise<PluginLoadAttempt> {
  try {
    return {
      candidate,
      kind: "plugin",
      plugin: await loadPluginFromPath(candidate.path, candidate.source),
    };
  } catch (caughtError) {
    logCaughtError("extension/plugins/runtime/PluginRuntime.loadPluginAttempt:596", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
    return { candidate, kind: "plugin" };
  }
}

async function loadSkillAttempt(candidate: DiscoveredPluginPath): Promise<PluginLoadAttempt> {
  try {
    return {
      candidate,
      kind: "skill",
      plugin: await loadSkillFromPath(candidate.path, candidate.source),
    };
  } catch (caughtError) {
    logCaughtError("extension/plugins/runtime/PluginRuntime.loadSkillAttempt:608", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
    return { candidate, kind: "skill" };
  }
}

function discoveredPathKey(candidate: DiscoveredPluginPath): string {
  return `${candidate.source}:${candidate.path}`;
}

function matchesDiscoveredPath(plugin: PilotDeckLoadedPlugin, candidate: PluginRefreshFailure): boolean {
  return plugin.source === candidate.source && plugin.path === candidate.path;
}

function createContributionSnapshot(input: {
  generation: number;
  plugins: readonly PilotDeckLoadedPlugin[];
}): PluginContributionSnapshot {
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

function createSessionContributionSnapshot(input: {
  generation: number;
  plugins: readonly PilotDeckLoadedPlugin[];
}): PluginSessionContributionSnapshot {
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

function createCommandCatalogSnapshot(input: {
  generation: number;
  plugins: readonly PilotDeckLoadedPlugin[];
}): PluginCommandCatalogSnapshot {
  return Object.freeze({
    generation: input.generation,
    commands: Object.freeze(collectCommandContributions(input.plugins)),
  });
}

function collectMcpServers(plugins: readonly PilotDeckLoadedPlugin[]): Record<string, unknown> {
  return Object.assign({}, ...plugins.map((plugin) => plugin.mcpServers ?? {})) as Record<string, unknown>;
}

function collectLspServers(plugins: readonly PilotDeckLoadedPlugin[]): Record<string, unknown> {
  return Object.assign({}, ...plugins.map((plugin) => plugin.lspServers ?? {})) as Record<string, unknown>;
}

function collectMcpInstructions(plugins: readonly PilotDeckLoadedPlugin[]): PilotDeckMcpInstructionEntry[] {
  const entries: PilotDeckMcpInstructionEntry[] = [];
  const seen = new Set<string>();
  for (const plugin of plugins) {
    const servers = plugin.mcpServers;
    if (!servers || typeof servers !== "object") continue;
    for (const [serverName, raw] of Object.entries(servers)) {
      if (seen.has(serverName)) continue;
      if (!raw || typeof raw !== "object") continue;
      const candidate = (raw as PilotDeckMcpServerStaticSpec).instructions;
      if (typeof candidate !== "string") continue;
      const trimmed = candidate.trim();
      if (trimmed.length === 0) continue;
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

function enabledBuiltinPlugins(
  plugins: PilotDeckLoadedPlugin[],
  enabled: Record<string, boolean>,
): PilotDeckLoadedPlugin[] {
  return plugins.filter((plugin) => plugin.source !== "builtin" || enabled[plugin.name] !== false);
}

function pluginResourceCallbacks(plugin: PilotDeckLoadedPlugin): Set<Function> {
  const callbacks = new Set<Function>(), visited = new Set<object>();
  const visit = (value: unknown): void => {
    if (typeof value === "function") { callbacks.add(value); return; }
    if (!value || typeof value !== "object" || visited.has(value)) return;
    visited.add(value);
    for (const [key, child] of Object.entries(value)) if (key !== "rebuild") visit(child);
  };
  visit(plugin);
  return callbacks;
}

function hasPlugin(plugins: PilotDeckLoadedPlugin[], plugin: PilotDeckLoadedPlugin): boolean {
  return plugins.some((candidate) => candidate.name === plugin.name && candidate.source === plugin.source);
}

function toCommandContribution(
  plugin: PilotDeckLoadedPlugin,
  command: LoadedPluginCommand,
): PluginCommandContribution {
  return {
    name: command.name,
    description: typeof command.frontmatter.description === "string" ? command.frontmatter.description : undefined,
    argumentHint:
      typeof command.frontmatter["argument-hint"] === "string"
        ? command.frontmatter["argument-hint"]
        : undefined,
    content: command.content,
    namespace: plugin.name,
  };
}

function toOutputStyle(
  plugin: PilotDeckLoadedPlugin,
  style: LoadedPluginCommand,
): OutputStyleContribution {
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
function collectCommandContributions(plugins: readonly PilotDeckLoadedPlugin[]): PluginCommandContribution[] {
  const selected = new Map<string, { contribution: PluginCommandContribution; priority: number }>();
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

function toSkillContribution(
  plugin: PilotDeckLoadedPlugin,
  skill: LoadedPluginCommand,
): PluginSkillContribution {
  return {
    name: skill.name,
    description: typeof skill.frontmatter.description === "string" ? skill.frontmatter.description : undefined,
    path: skill.path,
    content: skill.content,
    namespace: plugin.name,
  };
}

function sourcePriority(source: PilotDeckLoadedPlugin["source"]): number {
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

export function collectPluginPromptContributions(
  plugins: readonly PilotDeckLoadedPlugin[],
): PluginPromptContribution[] {
  const selected = new Map<string, { contribution: PluginPromptContribution; priority: number }>();
  for (const plugin of plugins) {
    const priority = sourcePriority(plugin.source);
    for (const prompt of plugin.promptContributions ?? []) {
      const rawName = prompt.name.trim();
      if (rawName.length === 0 || prompt.content.trim().length === 0) continue;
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

function sortByResolutionPriority(plugins: PilotDeckLoadedPlugin[]): PilotDeckLoadedPlugin[] {
  return [...plugins].sort((a, b) => sourcePriority(b.source) - sourcePriority(a.source));
}

/**
 * Select one deterministic definition per model-visible tool name. The
 * project/global/builtin precedence mirrors prompt and skill resolution;
 * ties use the plugin name so filesystem discovery order never changes a
 * session's tool schema.
 */
export function collectPluginToolContributions(
  plugins: readonly PilotDeckLoadedPlugin[],
): PluginToolContribution[] {
  const selected = new Map<string, { contribution: PluginToolContribution; priority: number }>();
  for (const plugin of plugins) {
    const priority = sourcePriority(plugin.source);
    for (const group of plugin.toolContributions ?? []) {
      for (const tool of group.tools) {
        const name = tool.name.trim();
        if (name.length === 0) continue;
        const contribution: PluginToolContribution = {
          namespace: plugin.name,
          tool: cloneToolDefinition(tool),
        };
        const existing = selected.get(name);
        if (
          !existing
          || priority > existing.priority
          || (priority === existing.priority && contribution.namespace.localeCompare(existing.contribution.namespace) < 0)
        ) {
          selected.set(name, { contribution, priority });
        }
      }
    }
  }
  return [...selected.values()]
    .map((entry) => entry.contribution)
    .sort((left, right) => left.tool.name.localeCompare(right.tool.name));
}

function collectPluginRouterContributions(
  plugins: readonly PilotDeckLoadedPlugin[],
): PluginRouterContribution[] {
  const selected = new Map<string, { contribution: PluginRouterContribution; priority: number }>();
  for (const plugin of plugins) {
    const priority = sourcePriority(plugin.source);
    for (const router of plugin.routerContributions ?? []) {
      const id = router.id.trim();
      if (id.length === 0) continue;
      const contribution: PluginRouterContribution = { namespace: plugin.name, contribution: router };
      const existing = selected.get(id);
      if (
        !existing
        || priority > existing.priority
        || (priority === existing.priority && contribution.namespace.localeCompare(existing.contribution.namespace) < 0)
      ) {
        selected.set(id, { contribution, priority });
      }
    }
  }
  return [...selected.values()]
    .map((entry) => entry.contribution)
    .sort((left, right) => left.contribution.id.localeCompare(right.contribution.id));
}

function cloneToolDefinition(tool: PilotDeckToolDefinition): PilotDeckToolDefinition {
  return {
    ...tool,
    ...(tool.aliases ? { aliases: [...tool.aliases] } : {}),
    ...(tool.requiredRuntimeCapabilities ? { requiredRuntimeCapabilities: [...tool.requiredRuntimeCapabilities] } : {}),
  };
}

function collectSkillContributions(plugins: readonly PilotDeckLoadedPlugin[]): PluginSkillContribution[] {
  const selected = new Map<string, { contribution: PluginSkillContribution; priority: number }>();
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
