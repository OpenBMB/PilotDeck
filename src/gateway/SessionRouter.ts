import type { AgentSession } from "../agent/index.js";
import type { CanonicalMessage } from "../model/index.js";
import type { AgentCancelSteerResult, AgentSteerResult } from "../agent/session/SteerMailbox.js";
import type { GatewaySessionInfo, ListSessionsInput, ListSessionsResult } from "./protocol/types.js";

export type GatewaySessionContext = {
  sessionKey: string;
  projectKey?: string;
  channelKey: string;
  /** Trusted execution directory, when the caller owns a movable workspace. */
  workspaceCwd?: string;
};

export type GatewaySessionFactory = (context: GatewaySessionContext, signal?: AbortSignal) => AgentSession | Promise<AgentSession>;
export type GatewaySessionRecreator = (
  context: GatewaySessionContext,
  previousSession: AgentSession,
  signal?: AbortSignal,
) => AgentSession | Promise<AgentSession>;

export type SessionRouterOptions = {
  createSession: GatewaySessionFactory;
  recreateSession?: GatewaySessionRecreator;
  listSessions?: (input: ListSessionsInput) => Promise<ListSessionsResult>;
  idleSessionTimeoutMs?: number;
  idleSweepIntervalMs?: number;
  now?: () => Date;
  /**
   * Called (fire-and-forget) when a session is evicted from the router —
   * idle sweep, explicit close, or dirty-recreate. Use this to clean up
   * per-session resources (e.g. per-session MCP runtimes / browser processes).
   */
  onSessionEvict?: (sessionKey: string) => void;
  onSessionIdleEvict?: (sessionKey: string, record: SessionEvictionSnapshot) => void;
};

type SessionRecord = {
  session: AgentSession;
  lastUsedAt: number;
  context: GatewaySessionContext;
  dirtyReason?: string;
};

export type SessionEvictionSnapshot = {
  sessionKey: string;
  lastUsedAt: number;
  context: GatewaySessionContext;
  messageCount?: number;
};

const DEFAULT_IDLE_SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const DEFAULT_IDLE_SWEEP_INTERVAL_MS = 60 * 1000;

export class SessionRouter {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly closingSessions = new Map<string, Promise<void>>();
  private readonly closingProjects = new Map<string, string | undefined>();
  private readonly projectGenerations = new Map<string, number>();
  private readonly sessionGenerations = new Map<string, symbol>();
  private readonly pausedProjects = new Set<string>();
  private readonly creatingSessions = new Map<Promise<AgentSession>, GatewaySessionContext>();
  private readonly inFlightTurns = new Map<string, string>();
  private readonly idleSessionTimeoutMs: number;
  private readonly idleSweepIntervalMs: number;
  private readonly now: () => Date;
  private readonly idleSweepTimer?: ReturnType<typeof setInterval>;
  private isShutdown = false;
  private runtimeRevision = 0;
  private readonly projectRuntimeRevisions = new Map<string, number>();

  constructor(private readonly options: SessionRouterOptions) {
    this.idleSessionTimeoutMs = options.idleSessionTimeoutMs ?? DEFAULT_IDLE_SESSION_TIMEOUT_MS;
    this.idleSweepIntervalMs = options.idleSweepIntervalMs ?? DEFAULT_IDLE_SWEEP_INTERVAL_MS;
    this.now = options.now ?? (() => new Date());
    if (this.idleSweepIntervalMs > 0) {
      this.idleSweepTimer = setInterval(() => this.sweepIdle(), this.idleSweepIntervalMs);
      this.idleSweepTimer.unref?.();
    }
  }

  async getOrCreate(context: GatewaySessionContext, turnRunId?: string, signal?: AbortSignal): Promise<AgentSession> {
    if (this.isShutdown) throw new Error("Session router is closed.");
    this.sweepIdle();
    const sessionGeneration = this.sessionGenerations.get(context.sessionKey) ?? Symbol(context.sessionKey);
    this.sessionGenerations.set(context.sessionKey, sessionGeneration);
    const sessionClosed = () => this.isShutdown || this.sessionGenerations.get(context.sessionKey) !== sessionGeneration;
    try {
      const runtimeRevision = this.runtimeRevision;
      const projectKey = this.sessions.get(context.sessionKey)?.context.projectKey ?? context.projectKey;
      const projectRevision = this.projectRuntimeRevisions.get(projectKey ?? '');
      const runtimeChanged = () => runtimeRevision !== this.runtimeRevision
        || projectRevision !== this.projectRuntimeRevisions.get(projectKey ?? '');
      this.assertProjectOpen(context.projectKey);
      const generation = this.projectGenerations.get(context.projectKey ?? "");
      const closing = this.closingSessions.get(context.sessionKey);
      if (closing) await closing;
      if (sessionClosed()) throw new Error("Session was closed while initializing.");
      const cached = this.sessions.get(context.sessionKey);
      if (cached) {
        if (context.workspaceCwd && context.workspaceCwd !== cached.context.workspaceCwd) {
          cached.dirtyReason = "workspace_changed";
        }
        cached.context = mergeSessionContext(cached.context, context);
        // A history/resume request must not recreate the session underneath a live
        // turn. Only the turn that reserved this slot may refresh its runtime.
        const activeRunId = this.inFlightTurns.get(context.sessionKey);
        if (cached.dirtyReason && this.options.recreateSession && (!activeRunId || activeRunId === turnRunId)) {
          await this.emitSessionEvict(context.sessionKey, cached, "dirty_recreate");
          if (sessionClosed()) throw new Error("Session was closed while recreating.");
          const recreated = await this.createTrackedSession(cached.context, () => this.options.recreateSession!(cached.context, cached.session, signal));
          if (sessionClosed() || generation !== this.projectGenerations.get(context.projectKey ?? "")) {
            await recreated.dispose?.();
            throw new Error("Session or project was closed while recreating the session.");
          }
          cached.session = recreated;
          cached.dirtyReason = runtimeChanged() ? 'runtime_changed' : undefined;
        }
        cached.lastUsedAt = this.nowMs();
        return cached.session;
      }

      const session = await this.createTrackedSession(context, () => this.options.createSession(context, signal));
      if (sessionClosed() || generation !== this.projectGenerations.get(context.projectKey ?? "")) {
        await session.dispose?.();
        throw new Error("Session or project was closed while creating the session.");
      }
      this.sessions.set(context.sessionKey, {
        session,
        lastUsedAt: this.nowMs(),
        context,
        ...(runtimeChanged() ? { dirtyReason: 'runtime_changed' } : {}),
      });
      return session;
    } finally {
      if (!this.sessions.has(context.sessionKey)
        && ![...this.creatingSessions.values()].some(pending => pending.sessionKey === context.sessionKey)
        && this.sessionGenerations.get(context.sessionKey) === sessionGeneration) {
        this.sessionGenerations.delete(context.sessionKey);
      }
    }
  }

  private assertProjectOpen(projectKey?: string): void {
    if (projectKey && this.pausedProjects.has(projectKey)) throw new Error("Project is being deleted.");
  }

  private async createTrackedSession(context: GatewaySessionContext, create: () => AgentSession | Promise<AgentSession>): Promise<AgentSession> {
    this.assertProjectOpen(context.projectKey);
    const pending = Promise.resolve(create());
    this.creatingSessions.set(pending, context);
    try {
      const session = await pending;
      if (context.projectKey && this.pausedProjects.has(context.projectKey)) {
        await session.dispose?.();
        throw new Error("Project is being deleted.");
      }
      return session;
    } finally { this.creatingSessions.delete(pending); }
  }

  /** Pause creation and drain only this project's runtime writers; no history scan. */
  async closeProject(projectKey: string): Promise<string[]> {
    this.pausedProjects.add(projectKey);
    this.projectGenerations.set(projectKey, (this.projectGenerations.get(projectKey) ?? 0) + 1);
    const keys = [...this.sessions].filter(([, record]) => record.context.projectKey === projectKey).map(([key]) => key);
    const creating = [...this.creatingSessions].filter(([, context]) => context.projectKey === projectKey).map(([pending]) => pending);
    const draining = [...this.closingSessions].filter(([key]) => this.closingProjects.get(key) === projectKey).map(([, pending]) => pending);
    await Promise.all([
      ...keys.map(key => this.close(key)),
      ...draining,
      ...creating.map(async pending => { const session = await pending.catch(() => null); await session?.dispose?.(); }),
    ]);
    return keys;
  }

  resumeProject(projectKey: string): void { this.pausedProjects.delete(projectKey); }

  beginTurn(sessionKey: string, runId: string): boolean {
    if (this.isShutdown) return false;
    this.sweepIdle();
    if (this.inFlightTurns.has(sessionKey)) {
      return false;
    }
    this.inFlightTurns.set(sessionKey, runId);
    return true;
  }

  hasActiveTurn(sessionKey: string): boolean {
    return this.inFlightTurns.has(sessionKey);
  }

  activeTurnRunId(sessionKey: string): string | undefined {
    return this.inFlightTurns.get(sessionKey);
  }

  endTurn(sessionKey: string, runId?: string): void {
    const record = this.sessions.get(sessionKey);
    const inFlightRunId = this.inFlightTurns.get(sessionKey);
    if (!runId || inFlightRunId === runId) {
      this.inFlightTurns.delete(sessionKey);
    }
    if (record) {
      record.lastUsedAt = this.nowMs();
    }
  }

  async abort(sessionKey: string, reason?: string): Promise<void> {
    const record = this.sessions.get(sessionKey);
    record?.session.abort(reason);
    if (record) {
      record.lastUsedAt = this.nowMs();
    }
  }

  steer(
    sessionKey: string,
    input: { turnId: string; itemId: string; message: CanonicalMessage; interactiveRequest?: string; allowedReadFiles?: string[] },
  ): AgentSteerResult {
    const record = this.sessions.get(sessionKey);
    if (!record) return { accepted: false, reason: "no_active_turn" };
    record.lastUsedAt = this.nowMs();
    return record.session.steer(input);
  }

  cancelSteer(
    sessionKey: string,
    input: { turnId: string; itemId: string },
  ): AgentCancelSteerResult {
    const record = this.sessions.get(sessionKey);
    if (!record) return { cancelled: false, reason: "no_active_turn" };
    record.lastUsedAt = this.nowMs();
    return record.session.cancelSteer(input);
  }

  async close(sessionKey: string): Promise<void> {
    this.sessionGenerations.delete(sessionKey);
    const record = this.sessions.get(sessionKey);
    if (record && this.sessions.delete(sessionKey)) {
      await this.emitSessionEvict(sessionKey, record, "closed");
    } else {
      // An idle eviction or another close may already be draining this writer.
      await this.closingSessions.get(sessionKey);
    }
  }

  markAllDirty(reason = "runtime_changed"): number {
    this.runtimeRevision++;
    let count = 0;
    for (const record of this.sessions.values()) {
      record.dirtyReason = reason;
      count += 1;
    }
    return count;
  }

  markProjectDirty(projectKey: string, reason = "runtime_changed"): number {
    this.projectRuntimeRevisions.set(projectKey, (this.projectRuntimeRevisions.get(projectKey) ?? 0) + 1);
    let count = 0;
    for (const record of this.sessions.values()) {
      if (record.context.projectKey !== projectKey) {
        continue;
      }
      record.dirtyReason = reason;
      count += 1;
    }
    return count;
  }

  async list(input: ListSessionsInput = {}): Promise<ListSessionsResult> {
    if (this.options.listSessions) {
      return this.options.listSessions(input);
    }

    return {
      sessions: [...this.sessions.entries()].map(([sessionKey, record]): GatewaySessionInfo => {
        const snapshot = record.session.snapshot();
        return {
          sessionId: snapshot.sessionId,
          sessionKey,
          summary: snapshot.messages
            .flatMap((message) => message.content)
            .find((block) => block.type === "text")
            ?.text ?? sessionKey,
          lastModified: record.lastUsedAt,
        };
      }),
    };
  }

  sessionCount(): number {
    this.sweepIdle();
    return this.sessions.size;
  }

  cachedSessionCount(): number {
    return this.sessions.size;
  }

  snapshotSession(sessionKey: string): ReturnType<AgentSession["snapshot"]> | undefined {
    return this.sessions.get(sessionKey)?.session.snapshot();
  }

  shutdown(): void {
    if (this.isShutdown) return;
    this.isShutdown = true;
    if (this.idleSweepTimer) {
      clearInterval(this.idleSweepTimer);
    }
    for (const [sessionKey, record] of this.sessions) {
      void this.emitSessionEvict(sessionKey, record, "shutdown").catch(() => undefined);
    }
    this.sessions.clear();
    this.sessionGenerations.clear();
    this.inFlightTurns.clear();
  }

  /**
   * Returns true when at least one *user* turn (not always-on / cron) is
   * in flight for the given project.  Used by the Always-On scheduler to
   * implement the `agent_busy` gate.
   */
  hasActiveUserTurn(projectKey: string): boolean {
    for (const [sessionKey] of this.inFlightTurns) {
      if (sessionKey.startsWith("always-on/")) continue;
      if (sessionKey.startsWith("cron:")) continue;
      const record = this.sessions.get(sessionKey);
      if (record?.context.projectKey === projectKey) return true;
    }
    return false;
  }

  private sweepIdle(): void {
    if (this.isShutdown) return;
    const now = this.nowMs();
    for (const [sessionKey, record] of this.sessions) {
      if (this.inFlightTurns.has(sessionKey)) {
        continue;
      }
      if (now - record.lastUsedAt > this.idleSessionTimeoutMs) {
        this.sessions.delete(sessionKey);
        this.sessionGenerations.delete(sessionKey);
        void this.emitSessionEvict(sessionKey, record, "idle").catch(() => undefined);
      }
    }
  }

  private emitSessionEvict(
    sessionKey: string,
    record: SessionRecord,
    reason: "idle" | "closed" | "dirty_recreate" | "shutdown",
  ): Promise<void> {
    const disposed = (record.session.dispose?.() ?? Promise.resolve()).finally(() => {
      if (this.closingSessions.get(sessionKey) === disposed) {
        this.closingSessions.delete(sessionKey);
        this.closingProjects.delete(sessionKey);
      }
    });
    this.closingSessions.set(sessionKey, disposed);
    this.closingProjects.set(sessionKey, record.context.projectKey);
    this.options.onSessionEvict?.(sessionKey);
    if (reason === "idle") {
      this.options.onSessionIdleEvict?.(sessionKey, snapshotEvictedSession(sessionKey, record));
    }
    return disposed;
  }

  private nowMs(): number {
    return this.now().getTime();
  }
}

function snapshotEvictedSession(sessionKey: string, record: SessionRecord): SessionEvictionSnapshot {
  let messageCount: number | undefined;
  try {
    messageCount = record.session.snapshot().messages.length;
  } catch {
    messageCount = undefined;
  }
  return {
    sessionKey,
    lastUsedAt: record.lastUsedAt,
    context: { ...record.context },
    ...(messageCount !== undefined ? { messageCount } : {}),
  };
}

function mergeSessionContext(
  current: GatewaySessionContext,
  next: GatewaySessionContext,
): GatewaySessionContext {
  return {
    sessionKey: next.sessionKey,
    channelKey: next.channelKey || current.channelKey,
    projectKey: current.projectKey ?? next.projectKey,
    workspaceCwd: next.workspaceCwd ?? current.workspaceCwd,
  };
}
