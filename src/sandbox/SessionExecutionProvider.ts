import type { ExecutionWorldBundle } from "../tool/execution-world/ExecutionWorldBundle.js";
import { logCatch } from "../tool/catchLogging.js";
import type { SandboxedCommand, SandboxPolicy } from "../tool/execution-world/SandboxPort.js";
import type { PermissionMode, PermissionRuleSet } from "../permission/index.js";

export type SessionIsolationPolicy = {
  network: "deny" | "allow";
  maxMemoryBytes?: number;
  maxPids?: number;
  maxCpuSeconds?: number;
  workspaceBytes?: number;
};

/** Resolved by application composition, never accepted as a wire policy. */
export type SessionExecutionConfiguration = {
  /** Stable revision; changing filesystem policy requires a new generation. */
  revision: string;
  /** Explicit host-authorized transition from a persisted older revision. */
  replacesRevision?: string;
  isolation: SessionIsolationPolicy;
  /** Paths on the execution host, not the Gateway host. */
  filesystem?: { readOnly: readonly string[]; readWrite: readonly string[] };
  tools?: { allow?: readonly string[]; deny?: readonly string[] };
  /** Explicit guest environment; overrides command environment and provider defaults. */
  env?: Readonly<Record<string, string>>;
  /** Optional independent permission rules for trusted subagent composition. */
  permissions?: { mode?: PermissionMode; rules?: Partial<PermissionRuleSet> };
};

export type SessionExecutionConfigurationResolver = (input: {
  projectRoot: string;
  sessionKey: string;
  executionProfile?: string;
  storageScope?: string;
}) => Promise<SessionExecutionConfiguration>;

/**
 * Trusted, host-side binding. Never construct this from model/tool input.
 *
 * This is an internal PilotDeck composition value. It is not a Gateway wire
 * payload and is intentionally not part of the @pilotdeck/sdk API.
 */
export type TrustedSessionBinding = {
  instanceName?: string;
  sessionKey: string;
  sandboxKey: string;
  generation: number;
  storage: {
    workspace: string;
    home: string;
    temp: string;
    /** Session-owned roots used by extension runtimes and durable delivery. */
    pipCache?: string;
    npmCache?: string;
    control?: string;
    spill?: string;
    artifact?: string;
    browserProfile?: string;
    browserDownload?: string;
  };
  policy: SessionIsolationPolicy;
  configuration?: SessionExecutionConfiguration;
};

export type ProviderReadiness = {
  ready: boolean;
  providerId: string;
  reason?: string;
  capabilities?: Readonly<Record<string, boolean>>;
};

/** Copy scope only; a current storage copy is not a historical checkpoint restore. */
export type SessionExecutionForkCapabilities = {
  readonly storage: "current";
  readonly historicalFiles: false;
  readonly executionState: false;
  readonly copiedScopes: readonly ("workspace" | "home" | "spill" | "artifact")[];
};

export type SessionExecutionHandle = {
  readonly sandboxKey: string;
  readonly generation: number;
  readonly guestCwd: "/workspace";
  /** Host path bound to the guest workspace for direct file-tool providers. */
  readonly hostWorkspaceRoot?: string;
  /** Host session root for adapters that need private profile/cache paths. */
  readonly hostStorageRoot?: string;
  readonly toolPolicy?: SessionExecutionConfiguration["tools"];
  readonly additionalWorkingDirectories?: readonly string[];
  /** Prepares direct child processes such as stdio MCP/LSP servers. */
  readonly prepareSubprocess?: (request: {
    executable: string;
    args: readonly string[];
    cwd: string;
    env: NodeJS.ProcessEnv;
    policy?: Partial<SandboxPolicy>;
  }) => Promise<SandboxedCommand>;
  readonly world: ExecutionWorldBundle;
  stop(reason: string): Promise<void>;
  dispose(): Promise<void>;
};

/**
 * Host composition Port implemented by an execution-sandbox module.
 *
 * The Gateway owns session identity, leases and lifecycle; a provider module
 * owns the OS/process implementation. SDK callers can request tool-policy
 * restrictions, but cannot select or construct this provider.
 */
export interface SessionExecutionProvider {
  readonly id: string;
  readonly contractVersion: 1;
  probe(): Promise<ProviderReadiness>;
  createSession(binding: TrustedSessionBinding): Promise<SessionExecutionHandle>;
  /** Confirm deletion of a previous generation before reusing its private storage. */
  recoverSession?(instanceName: string): Promise<void>;
  /** Missing declaration is unknown, not historical file or running-state recovery. */
  getForkCapabilities?(source?: TrustedSessionBinding): SessionExecutionForkCapabilities | undefined;
  /** Trusted host fork transaction. Model tools cannot supply these bindings. */
  forkSession?(input: { source: TrustedSessionBinding; target: TrustedSessionBinding }): Promise<{
    commit(): Promise<void>;
    rollback(): Promise<void>;
  }>;
  /** Host-only retention/delete operation; active execution must be rejected. */
  deleteSessionStorage?(sessionKey: string): Promise<void>;
  dispose(): Promise<void>;
}

export class SessionExecutionProviderError extends Error {
  constructor(
    message: string,
    readonly code:
      | "provider_unavailable"
      | "provider_duplicate"
      | "provider_missing"
      | "session_conflict"
      | "capacity_exceeded"
      | "session_closed",
  ) {
    super(message);
    this.name = "SessionExecutionProviderError";
  }
}

/** Project-scoped provider registry. Provider selection is host configuration. */
export class SessionExecutionProviderRegistry {
  private readonly providers = new Map<string, SessionExecutionProvider>();
  private state: "active" | "draining" | "disposed" = "active";
  private disposePromise?: Promise<void>;

  register(provider: SessionExecutionProvider): void {
    this.assertActive();
    if (this.providers.has(provider.id)) {
      throw new SessionExecutionProviderError(`Execution provider already registered: ${provider.id}`, "provider_duplicate");
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): SessionExecutionProvider {
    this.assertActive();
    const provider = this.providers.get(id);
    if (!provider) throw new SessionExecutionProviderError(`Execution provider not found: ${id}`, "provider_missing");
    return provider;
  }

  list(): readonly SessionExecutionProvider[] {
    return [...this.providers.values()];
  }

  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.state = "draining";
    this.disposePromise = this.drain();
    return this.disposePromise;
  }

  private async drain(): Promise<void> {
    const results = await Promise.allSettled([...this.providers.values()].map((provider) => Promise.resolve().then(async () => {
      await provider.dispose();
      if (this.providers.get(provider.id) === provider) this.providers.delete(provider.id);
    })));
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected").map((r) => {
      logCatch("warn", "sandbox.providerRegistry.dispose", r.reason);
      return r.reason;
    });
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Failed to dispose execution providers.");
    this.state = "disposed";
  }

  private assertActive(): void {
    if (this.state !== "active") throw new SessionExecutionProviderError(`Execution provider registry is ${this.state}.`, "provider_unavailable");
  }
}
