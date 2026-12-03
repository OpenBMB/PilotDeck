import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type {
  SessionExecutionConfigurationResolver, SessionExecutionHandle, SessionExecutionProvider,
  SessionIsolationPolicy,
} from "./SessionExecutionProvider.js";
import { resolveSessionIsolationPolicy } from "./SessionExecutionConfiguration.js";
import type { SessionExecutionIdentityStore } from "./SessionExecutionIdentityStore.js";

export type SessionExecutionOptions = {
  provider: SessionExecutionProvider;
  resolveConfiguration: SessionExecutionConfigurationResolver;
  /** Logical path namespace for remote private session storage. */
  storageRoot: string;
  isolationPolicy?: SessionIsolationPolicy;
  /** Trusted host tools explicitly allowed to execute outside the guest. */
  hostTools?: readonly string[];
  identityStore?: SessionExecutionIdentityStore;
  /** Omitted keeps the parent's execution world and permissions. */
  subagents?: {
    resolveConfiguration: (input: {
      projectRoot: string; sessionKey: string; parentSessionKey: string;
      subagentId: string; subagentType: string;
    }) => ReturnType<SessionExecutionConfigurationResolver>;
  };
};

export type SessionExecutionInput = {
  projectRoot: string; sessionKey: string;
  subagent?: { parentSessionKey: string; subagentId: string; subagentType: string };
};

/** Serializes generations without coupling remote storage to Gateway disk paths. */
export class SessionExecutionManager {
  private closed = false;
  private readonly active = new Map<string, Promise<SessionExecutionHandle>>();
  private readonly closing = new Map<string, Promise<void>>();
  private readonly identities = new Map<string, { sandboxKey: string; generation: number; projectRoot: string; revision: string }>();
  private readonly leases = new Map<string, () => Promise<void>>();

  constructor(readonly options: SessionExecutionOptions) {}

  async readIdentity(sessionKey: string) {
    const lease = await this.options.identityStore?.acquire(sessionKey);
    try { return await lease?.read(); }
    finally { await lease?.release(); }
  }

  async acquire(input: SessionExecutionInput): Promise<SessionExecutionHandle> {
    await this.closing.get(input.sessionKey);
    if (this.closed) throw new Error("Session execution manager is closed");
    if (this.active.has(input.sessionKey)) throw new Error("Session execution is already leased");
    const pending = this.create(input);
    this.active.set(input.sessionKey, pending);
    try { return await pending; }
    catch (error) {
      this.active.delete(input.sessionKey);
      await this.leases.get(input.sessionKey)?.();
      this.leases.delete(input.sessionKey);
      throw error;
    }
  }

  private async create(input: SessionExecutionInput): Promise<SessionExecutionHandle> {
    const configuration = structuredClone(await (input.subagent
      ? this.options.subagents!.resolveConfiguration({ projectRoot: input.projectRoot, sessionKey: input.sessionKey, ...input.subagent })
      : this.options.resolveConfiguration(input)));
    const lease = await this.options.identityStore?.acquire(input.sessionKey);
    if (lease) this.leases.set(input.sessionKey, lease.release);
    const persisted = await lease?.read();
    if (persisted && (persisted.providerId !== this.options.provider.id || persisted.storageRoot !== this.options.storageRoot)) {
      throw new Error("Session execution provider or storage root cannot change");
    }
    const previous = persisted ?? this.identities.get(input.sessionKey);
    if (previous?.projectRoot !== undefined && previous.projectRoot !== input.projectRoot) {
      throw new Error("Session execution project cannot change");
    }
    if (!configuration.revision?.trim() || (previous && previous.revision !== configuration.revision
      && configuration.replacesRevision !== previous.revision)) throw new Error("Unauthorized execution configuration revision");
    const identity = { sandboxKey: previous?.sandboxKey ?? randomUUID(),
      generation: (previous?.generation ?? 0) + 1, projectRoot: input.projectRoot, revision: configuration.revision };
    const root = join(this.options.storageRoot, identity.sandboxKey);
    const readiness = await this.options.provider.probe();
    if (!readiness.ready) throw new Error(`Execution provider unavailable: ${readiness.reason}`);
    if (persisted) {
      if (!this.options.provider.recoverSession) throw new Error("Execution provider cannot recover persisted sessions");
      await this.options.provider.recoverSession(persisted.instanceName);
    }
    const instanceName = `pd-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    await lease?.write({ ...identity, sessionKey: input.sessionKey, instanceName,
      providerId: this.options.provider.id, storageRoot: this.options.storageRoot });
    const handle = await this.options.provider.createSession({
      ...identity, sessionKey: input.sessionKey, instanceName,
      storage: { workspace: join(root, "workspace"), home: join(root, "home"), temp: join(root, "tmp") },
      configuration, policy: resolveSessionIsolationPolicy(this.options.isolationPolicy, configuration),
    });
    this.identities.set(input.sessionKey, identity);
    this.configurations.set(input.sessionKey, configuration);
    return handle;
  }

  private readonly configurations = new Map<string, Awaited<ReturnType<SessionExecutionConfigurationResolver>>>();
  configuration(sessionKey: string) { return structuredClone(this.configurations.get(sessionKey)); }

  release(sessionKey: string): Promise<void> {
    const pending = this.active.get(sessionKey);
    if (!pending) return this.closing.get(sessionKey) ?? Promise.resolve();
    this.active.delete(sessionKey);
    const closing = pending.then(async handle => {
      await handle.dispose();
      await this.leases.get(sessionKey)?.();
      this.leases.delete(sessionKey);
      this.configurations.delete(sessionKey);
    });
    this.closing.set(sessionKey, closing);
    void closing.then(() => {
      if (this.closing.get(sessionKey) === closing) this.closing.delete(sessionKey);
    }, () => {});
    return closing;
  }

  async dispose(): Promise<void> {
    this.closed = true;
    const results = await Promise.allSettled([
      ...[...this.active.keys()].map(key => this.release(key)), ...this.closing.values(),
    ]);
    await this.options.provider.dispose();
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map(r => r.reason), "Session execution cleanup failed");
  }
}
