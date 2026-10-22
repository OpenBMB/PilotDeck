import { logCaughtError } from "../../../composition/catchLogging.js";
import type { PilotDeckLoadedPlugin } from "../protocol/plugin.js";
import { RuntimeObservation } from "../../../agent/runtime/observation/RuntimeObservation.js";
import { validateModuleAssembly } from "../../../composition/moduleAssembly.js";

export type PluginRegistryState = "active" | "draining" | "disposed";

export type PluginRegistryLease = {
  readonly generation: number;
  readonly plugins: readonly PilotDeckLoadedPlugin[];
  release(): Promise<void>;
};

export type PluginRegistryReplacement = {
  readonly generation: number;
  readonly previous: PilotDeckLoadedPlugin[];
  readonly next: PilotDeckLoadedPlugin[];
  readonly removed: PilotDeckLoadedPlugin[];
  /**
   * Previous plugin instances no longer used by the active generation.
   * This includes a same-name plugin that was reloaded as a new instance.
   */
  readonly retired: PilotDeckLoadedPlugin[];
  /** Number of active leases retaining one or more retired instances. */
  readonly retiringLeaseCount: number;
  disposeRemoved(): Promise<void>;
};

export class PluginRegistry {
  private readonly plugins = new Map<string, PilotDeckLoadedPlugin>();
  private readonly retiredPlugins = new Set<PilotDeckLoadedPlugin>();
  private readonly pluginLeaseCounts = new Map<PilotDeckLoadedPlugin, number>();
  private readonly pendingDisposals = new Map<PilotDeckLoadedPlugin, Promise<void>>();
  private readonly leaseWaiters = new Set<() => void>();
  private registryState: PluginRegistryState = "active";
  private generation = 0;
  private disposalPromise?: Promise<void>;

  constructor(private readonly observation?: RuntimeObservation) {}

  private observe(id: string, action: string, phase: "started" | "confirmed" | "result_unknown", beforeRevision = this.generation): void {
    (this.observation ?? RuntimeObservation.current())?.record("lifecycle", "plugin.generation", {
      entityChange: { entity: { type: "plugin.generation", id, owner: "PluginRegistry", scope: "project" }, action, phase,
        beforeRevision, afterRevision: this.generation },
    });
  }

  get state(): PluginRegistryState {
    return this.registryState;
  }

  get currentGeneration(): number {
    return this.generation;
  }

  acquire(): PluginRegistryLease {
    this.assertActive("acquire plugins");
    const generation = this.generation;
    const plugins = this.list();
    for (const plugin of plugins) {
      this.pluginLeaseCounts.set(plugin, (this.pluginLeaseCounts.get(plugin) ?? 0) + 1);
    }

    let releasePromise: Promise<void> | undefined;
    return {
      generation,
      plugins,
      release: () => (releasePromise ??= this.release(plugins)),
    };
  }

  replaceAll(plugins: PilotDeckLoadedPlugin[]): PluginRegistryReplacement {
    this.assertActive("replace plugins");
    validateModuleAssembly(plugins.map(plugin => ({
      moduleId: `plugin:${plugin.name}`, instanceId: `${plugin.name}@${plugin.source}`, contract: "PilotDeckLoadedPlugin", contractVersion: "1",
      implementationId: plugin.name, scope: { kind: "project" as const, id: this.observation?.correlation.projectId ?? plugin.path }, instancePolicy: "parallel" as const,
      provides: [{ port: "plugin-contributions", version: "1", methods: ["snapshot", "acquire", "release"], capabilities: [] }],
      requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "PluginRegistry",
      state: [{ entity: "plugin.generation", field: "contributions", kind: "projection" as const, source: "Loaded plugin manifest and original contribution objects",
        revision: "Registry generation and exact plugin identity", persistenceOwner: "Plugin files; registry holds no durable activation history" }],
      lifecycle: { activate: "Validate loaded contribution identity before publication.", ready: "Published generation available for new leases.",
        stopAccepting: "Registry draining rejects new leases and replacement.", drain: "Retired callbacks wait for original leases.", dispose: "Await original plugin.dispose.", rollback: "Staging failure retains original published generation." },
      observation: { tracking: "runtime-record" as const, producer: "PluginRegistry", entities: ["plugin.generation"], queryScope: "Trusted host project namespace $project.",
        gaps: "Process-local generation/retirement observations; loaded plugin package version is optional and not a contract version." },
    })));
    const previous = this.list();
    const next = [...plugins];
    const nextKeys = new Set(next.map((plugin) => `${plugin.name}@${plugin.source}`));
    const removed = previous.filter((plugin) => !nextKeys.has(`${plugin.name}@${plugin.source}`));
    // Key equality is not instance equality. A disk reload can replace a
    // plugin with the same name/source while sessions still use its callbacks.
    const retired = previous.filter((plugin) => !next.includes(plugin));
    const retiringLeaseCount = retired.reduce(
      (count, plugin) => count + (this.pluginLeaseCounts.get(plugin) ?? 0),
      0,
    );
    this.plugins.clear();
    for (const plugin of next) {
      this.plugins.set(`${plugin.name}@${plugin.source}`, plugin);
    }
    this.notifyLeaseWaiters();
    for (const plugin of retired) this.retiredPlugins.add(plugin);
    const generation = ++this.generation;
    this.observe(String(generation), "publish", "confirmed", generation - 1);
    let disposeRetired: Promise<void> | undefined;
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

  list(): PilotDeckLoadedPlugin[] {
    return [...this.plugins.values()];
  }

  async dispose(): Promise<void> {
    if (this.disposalPromise) return this.disposalPromise;
    if (this.registryState === "disposed") return;
    this.registryState = "draining";
    const plugins = [...new Set([...this.retiredPlugins, ...this.list()])];
    this.plugins.clear();
    this.notifyLeaseWaiters();
    const disposeActive = this.disposeWhenUnreferenced(plugins);
    this.disposalPromise = (async () => {
      const pending = [...new Set([...this.pendingDisposals.values(), disposeActive])];
      const results = await Promise.allSettled(pending).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:107", result.reason); return results; });
      this.registryState = "disposed";
      const errors = results
        .filter((result): result is PromiseRejectedResult => result.status === "rejected")
        .map((result) => result.reason);
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, "Failed to dispose plugins.");
    })();
    return this.disposalPromise;
  }

  private async release(plugins: readonly PilotDeckLoadedPlugin[]): Promise<void> {
    for (const plugin of plugins) {
      const current = this.pluginLeaseCounts.get(plugin) ?? 0;
      if (current <= 1) {
        this.pluginLeaseCounts.delete(plugin);
      } else {
        this.pluginLeaseCounts.set(plugin, current - 1);
      }
    }
    this.notifyLeaseWaiters();
    const pending = plugins
      .map((plugin) => this.pendingDisposals.get(plugin))
      .filter((value): value is Promise<void> => value !== undefined);
    const results = await Promise.allSettled(pending).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:131", result.reason); return results; });
    const errors = results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason);
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Failed to dispose released plugins.");
  }

  private disposeWhenUnreferenced(plugins: readonly PilotDeckLoadedPlugin[]): Promise<void> {
    const disposals = plugins.map((plugin) => this.disposePluginWhenUnreferenced(plugin));
    return settlePluginDisposals(disposals, "Failed to dispose retired plugins.");
  }

  private disposePluginWhenUnreferenced(plugin: PilotDeckLoadedPlugin): Promise<void> {
    const pending = this.pendingDisposals.get(plugin);
    if (pending) return pending;

    const disposal = (async () => {
      while (this.isPluginReferenced(plugin)) {
        await this.waitForLeaseChange();
      }
      const id = `${plugin.name}@${plugin.source}`;
      this.observe(id, "retire", "started");
      try { await plugin.dispose?.(); this.observe(id, "retire", "confirmed"); }
      catch (error) { this.observe(id, "retire", "result_unknown"); throw error; }
    })();
    this.pendingDisposals.set(plugin, disposal);
    // A caller may intentionally defer retirement disposal until a session
    // releases its snapshot. Keep the rejection owned by the returned handle.
    void disposal.catch((caughtError: unknown) => { logCaughtError("extension/plugins/runtime/PluginRegistry.PluginRegistry.disposePluginWhenUnreferenced:156", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
    void disposal.finally(() => {
      this.pendingDisposals.delete(plugin);
      this.retiredPlugins.delete(plugin);
    }).catch((caughtError: unknown) => { logCaughtError("extension/plugins/runtime/PluginRegistry.PluginRegistry.disposePluginWhenUnreferenced:157", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
    return disposal;
  }

  private isPluginReferenced(plugin: PilotDeckLoadedPlugin): boolean {
    const activePlugin = this.plugins.get(`${plugin.name}@${plugin.source}`);
    return activePlugin === plugin || (this.pluginLeaseCounts.get(plugin) ?? 0) > 0;
  }

  private waitForLeaseChange(): Promise<void> {
    return new Promise((resolve) => this.leaseWaiters.add(resolve));
  }

  private notifyLeaseWaiters(): void {
    for (const resolve of this.leaseWaiters) resolve();
    this.leaseWaiters.clear();
  }

  private assertActive(action: string): void {
    if (this.registryState !== "active") {
      throw new Error(`Cannot ${action}; plugin registry is ${this.registryState}.`);
    }
  }
}

async function settlePluginDisposals(
  disposals: readonly Promise<void>[],
  message: string,
): Promise<void> {
  const results = await Promise.allSettled(disposals).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("extension/plugins/runtime/PluginRegistry.ts.settle:190", result.reason); return results; });
  const errors = results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => result.reason);
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, message);
}
