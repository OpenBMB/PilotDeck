import { logCaughtError } from "../composition/catchLogging.js";
import type { ProjectMemoryMaintenancePort } from "./ProjectMemoryMaintenanceController.js";
import { isRunPolicyOnlyChange } from "../pilot/config/classifyChanges.js";
import type { ReloadConfigResult, ReloadExtensionsResult, RuntimeActivationResult } from "../gateway/protocol/types.js";

export type GatewayRuntimeConfigEvent = {
  changedPaths: string[];
  changeClasses: string[];
};

export type GatewayRuntimeRefreshRouter = {
  markAllDirty(reason: string): number;
  markProjectDirty(projectKey: string, reason: string): number;
  cachedSessionCount(): number;
  snapshotSession(sessionKey: string): { messages: unknown } | undefined;
};

export type GatewayRuntimeRefreshBundleOptions = {
  configStore: {
    subscribe(listener: (event: GatewayRuntimeConfigEvent) => void): () => void;
    reload(reason?: string): Promise<unknown>;
  };
  registry: {
    reload(): Promise<{ projectKey: string; generationId: string }[] | void>;
    invalidate(projectKey?: string): void;
    extensionActivationFacts?(projectKey?: string): import("../gateway/protocol/types.js").ExtensionActivationFacts;
  };
  reloadProjectExtensions?(projectKey: string): Promise<{ projectKey: string; generationId: string }[]>;
  memoryMaintenance: ProjectMemoryMaintenancePort;
  getRouter: () => GatewayRuntimeRefreshRouter | undefined;
  projectRoot: string;
  memoryDiagnosticsEnabled: boolean;
  logMemoryDiagnostic: (input: Record<string, unknown>) => void;
  summarizeMessages: (messages: unknown) => Record<string, unknown>;
  dispatchSdkConfigChange?(payload: { changedPaths: string[]; changeClasses: string[] }): void;
  warn?: (message: string, error?: unknown) => void;
  log?: (message: string) => void;
};

type GatewayNotificationServer = {
  broadcastNotification(name: string, payload?: unknown): void;
};

/**
 * Application-owned config/reload composition for a local Gateway. ConfigStore,
 * ProjectRuntimeRegistry, and SessionRouter retain their own state; this bundle
 * only coordinates their existing callbacks and notification projection.
 */
export class GatewayRuntimeRefreshBundle {
  private readonly warn: (message: string, error?: unknown) => void;
  private readonly log: (message: string) => void;
  private unsubscribe?: () => void;
  private boundServer?: GatewayNotificationServer;
  private readonly refreshes = new WeakMap<GatewayRuntimeConfigEvent, Promise<RuntimeActivationResult>>();
  private readonly inFlight = new Set<Promise<unknown>>();
  private disposed = false;
  private disposePromise?: Promise<void>;

  constructor(private readonly options: GatewayRuntimeRefreshBundleOptions) {
    this.warn = options.warn ?? ((message, error) => console.warn(message, error));
    this.log = options.log ?? ((message) => console.log(message));
  }

  attach(): void {
    this.assertActive();
    if (this.unsubscribe) return;
    this.unsubscribe = this.options.configStore.subscribe((event) => {
      void this.onConfigChange(event).catch((error: unknown) => {
        logCaughtError("cli/GatewayRuntimeRefreshBundle.onConfigChange", error,
          () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {},
          { warn: () => this.warn("[pilotdeck] Config runtime refresh failed:", error) });
      });
    });
  }

  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.disposed = true;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.boundServer = undefined;
    this.disposePromise = Promise.allSettled([...this.inFlight]).then(results => {
      const errors = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
      if (errors.length) throw new AggregateError(errors, "Gateway runtime refresh drain failed.");
    });
    return this.disposePromise;
  }

  bindServer(server: GatewayNotificationServer): void {
    this.assertActive();
    this.boundServer = server;
  }

  async reloadConfig(): Promise<ReloadConfigResult> {
    return this.admit(() => this.reloadConfigForReason("rpc"));
  }

  private async reloadConfigForReason(reason: string): Promise<ReloadConfigResult> {
    let changedPaths: string[] = [];
    const refreshes: Promise<RuntimeActivationResult>[] = [];
    const unsubscribe = this.options.configStore.subscribe((event) => {
      changedPaths = [...new Set([...changedPaths, ...event.changedPaths])];
      refreshes.push(this.onConfigChange(event));
    });
    try {
      await this.options.configStore.reload(reason);
    } finally {
      unsubscribe();
    }
    const outcomes = await Promise.all(refreshes);
    const restart = outcomes.find(outcome => outcome.restartRequired);
    const deferred = outcomes.find(outcome => outcome.status === "deferred");
    const activation = restart ?? deferred ?? outcomes.at(-1)
      ?? { status: "unchanged" as const, restartRequired: false };
    const extensions = this.options.registry.extensionActivationFacts?.();
    if (extensions) activation.extensions = extensions;
    return { reloaded: true, changedPaths, activation };
  }

  reloadExtensions(input?: { projectKey?: string; changedPaths?: string[] }): Promise<ReloadExtensionsResult> {
    return this.admit(() => this.refreshExtensions(input));
  }

  private async refreshExtensions(input?: { projectKey?: string; changedPaths?: string[] }): Promise<ReloadExtensionsResult> {
    const changedPaths = input?.changedPaths ?? [];
    const router = this.options.getRouter();
    let generations: { projectKey: string; generationId: string }[] | undefined;
    if (input?.projectKey) {
      this.log(
        `[pilotdeck] Extensions reload requested for project ${input.projectKey}: ` +
        `${changedPaths.join(", ") || "(manual)"}`,
      );
      if (this.options.reloadProjectExtensions) {
        generations = await this.options.reloadProjectExtensions(input.projectKey);
      } else {
        this.options.registry.invalidate(input.projectKey);
      }
      router?.markProjectDirty(input.projectKey, "extension_changed");
    } else {
      this.log(`[pilotdeck] Extensions reload requested for all runtimes: ${changedPaths.join(", ") || "(manual)"}`);
      this.options.registry.invalidate();
      router?.markAllDirty("extension_changed");
    }
    this.boundServer?.broadcastNotification("config_changed", {
      changedPaths,
      changeClasses: ["extension-changed"],
    });
    // Neither invalidation nor project publication joins session/catalog plugin leases.
    // Keep the real activation receipt, but never imply that file deletion is safe.
    const activation: RuntimeActivationResult = generations?.length
      ? { status: "published", generations, restartRequired: false }
      : { status: "deferred", restartRequired: false, deferredUntil: "next-runtime" };
    activation.extensions = this.options.registry.extensionActivationFacts?.(input?.projectKey) ?? {
      status: "unsupported", complete: false, reason: "Registry extension binding facts are unavailable.", runtimes: [], stillBoundScopes: [],
    };
    return { reloaded: true, changedPaths, reason: "result_unknown", activation };
  }

  async refreshConfigBeforeTurn(): Promise<void> {
    await this.admit(() => this.reloadConfigForReason("turn-start"));
  }

  async afterTurnCompleted(input: {
    sessionKey: string;
    projectKey?: string;
    runId?: string;
  }): Promise<void> {
    this.assertActive();
    if (this.options.memoryDiagnosticsEnabled) {
      const snapshot = this.options.getRouter()?.snapshotSession(input.sessionKey);
      this.options.logMemoryDiagnostic({
        event: "turn_completed",
        sessionCount: this.options.getRouter()?.cachedSessionCount(),
        session: {
          sessionKey: input.sessionKey,
          projectKey: input.projectKey,
          runId: input.runId,
          ...(snapshot ? this.options.summarizeMessages(snapshot.messages) : {}),
        },
      });
    }
    this.options.memoryMaintenance.schedule(input.projectKey ?? this.options.projectRoot);
  }

  private onConfigChange(event: GatewayRuntimeConfigEvent): Promise<RuntimeActivationResult> {
    const previous = this.refreshes.get(event);
    if (previous) return previous;
    if (this.disposed) return Promise.reject(new Error("Gateway runtime refresh is disposed."));
    const refresh = this.admit(() => this.refreshRuntime(event));
    this.refreshes.set(event, refresh);
    // Share only this synchronous event dispatch, never a later reuse of its object.
    queueMicrotask(() => { if (this.refreshes.get(event) === refresh) this.refreshes.delete(event); });
    return refresh;
  }

  private admit<T>(operation: () => Promise<T>): Promise<T> {
    this.assertActive();
    const task = Promise.resolve().then(operation);
    this.inFlight.add(task);
    void task.then(() => this.inFlight.delete(task), () => this.inFlight.delete(task));
    return task;
  }

  private assertActive(): void {
    if (this.disposed) throw new Error("Gateway runtime refresh is disposed.");
  }

  private async refreshRuntime(event: GatewayRuntimeConfigEvent): Promise<RuntimeActivationResult> {
    const { changeClasses, changedPaths } = event;
    if (changeClasses.length === 0) return { status: "unchanged", restartRequired: false };
    if (changeClasses.includes("restart-required")) {
      this.warn("[pilotdeck] Config change requires process restart:", changedPaths.join(", "));
      return { status: "restart-required", restartRequired: true };
    }
    if (isRunPolicyOnlyChange(changedPaths)) {
      this.log(`[pilotdeck] Config reloaded (runPolicy applies next turn): ${changedPaths.join(", ")}`);
      this.options.dispatchSdkConfigChange?.({ changedPaths, changeClasses });
      this.boundServer?.broadcastNotification("config_changed", { changedPaths, changeClasses });
      return { status: "deferred", restartRequired: false, deferredUntil: "next-turn" };
    }
    this.log(`[pilotdeck] Config reloaded, refreshing runtimes: ${changedPaths.join(", ")}`);
    const generations = await this.options.registry.reload();
    this.options.dispatchSdkConfigChange?.({ changedPaths, changeClasses });
    const router = this.options.getRouter();
    if (this.options.memoryDiagnosticsEnabled) {
      this.options.logMemoryDiagnostic({
        event: "runtime_invalidated",
        sessionCount: router?.cachedSessionCount(),
        projectKey: this.options.projectRoot,
        reason: "config_changed",
      });
    }
    router?.markAllDirty("config_changed");
    this.boundServer?.broadcastNotification("config_changed", { changedPaths, changeClasses });
    return generations?.length
      ? { status: "published", generations, restartRequired: false }
      : { status: "deferred", ...(generations ? { generations } : {}), restartRequired: false, deferredUntil: "next-runtime" };
  }
}
