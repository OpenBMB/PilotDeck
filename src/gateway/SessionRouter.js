import { logCaughtError } from "../composition/catchLogging.js";
import { AgentFactoryProvider, AgentRegistry, } from "../agent/index.js";
const DEFAULT_IDLE_SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const DEFAULT_IDLE_SWEEP_INTERVAL_MS = 60 * 1000;
export class SessionRouter {
    options;
    sessions = new Map();
    closingSessions = new Map();
    closingProjects = new Map();
    pausedProjects = new Set();
    creatingSessions = new Map();
    agents;
    agentFactory;
    inFlightTurns = new Map();
    /** Gateway admission reservation for a session-owned non-turn operation. */
    inFlightMaintenance = new Set();
    pendingEvictions = new Set();
    /** Agent publication that started before stop-new and must drain on shutdown. */
    pendingSessionCreations = new Set();
    idleSessionTimeoutMs;
    idleSweepIntervalMs;
    now;
    idleSweepTimer;
    isShutdown = false;
    shutdownPromise;
    constructor(options) {
        this.options = options;
        this.agents = options.agents ?? new AgentRegistry({ name: "gateway-agents" });
        this.agentFactory = new AgentFactoryProvider({ registry: this.agents });
        this.idleSessionTimeoutMs = options.idleSessionTimeoutMs ?? DEFAULT_IDLE_SESSION_TIMEOUT_MS;
        this.idleSweepIntervalMs = options.idleSweepIntervalMs ?? DEFAULT_IDLE_SWEEP_INTERVAL_MS;
        this.now = options.now ?? (() => new Date());
        if (this.idleSweepIntervalMs > 0) {
            this.idleSweepTimer = setInterval(() => this.sweepIdle(), this.idleSweepIntervalMs);
            this.idleSweepTimer.unref?.();
        }
    }
    async getOrCreate(context) {
        if (this.isShutdown) {
            throw new Error("Session router is shut down.");
        }
        this.assertProjectOpen(context.projectKey);
        const operation = this.getOrCreateActive(context);
        const tracked = operation.then(() => undefined, (caughtError) => { logCaughtError("gateway/SessionRouter.SessionRouter.getOrCreate.tracked:118", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey })); return undefined; });
        this.pendingSessionCreations.add(tracked);
        this.creatingSessions.set(tracked, context);
        try {
            return await operation;
        }
        finally {
            this.pendingSessionCreations.delete(tracked);
            this.creatingSessions.delete(tracked);
        }
    }
    async getOrCreateActive(context) {
        this.sweepIdle();
        const closing = this.closingSessions.get(context.sessionKey);
        if (closing)
            await closing;
        this.assertProjectOpen(context.projectKey);
        const cached = this.sessions.get(context.sessionKey);
        if (cached) {
            // Tool filters shape the registry constructed for an AgentSession.
            // Recreate only when an explicit Gateway/SDK filter changes; callers
            // without filters retain the exact native cached-session behavior.
            if (hasToolFilterChanged(cached.context, context)) {
                cached.dirtyReason = "tool_filter_changed";
            }
            cached.context = mergeSessionContext(cached.context, context);
            if (cached.dirtyReason && this.options.recreateSession) {
                const previousSession = cached.handle.session;
                const previousRecord = {
                    ...cached,
                    context: { ...cached.context },
                };
                let replacement;
                try {
                    replacement = await this.agentFactory.replace(context.sessionKey, () => this.options.recreateSession(cached.context, previousSession, () => cached.handle.dispose("session_runtime_reload")), {
                        setup: this.options.setupSession
                            ? (handle) => this.options.setupSession(cached.context, handle, previousSession)
                            : undefined,
                    });
                }
                catch (error) {
                    logCaughtError("gateway/SessionRouter.SessionRouter.getOrCreateActive:163", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
                    if (cached.handle.state !== "active") {
                        this.sessions.delete(context.sessionKey);
                        try {
                            await this.agentFactory.remove(context.sessionKey, "session_reload_failed");
                        }
                        catch (cleanupError) {
                            logCaughtError("gateway/SessionRouter.SessionRouter.getOrCreateActive:167", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
                            throw new AggregateError([error, cleanupError], "Failed to recreate and remove the closed session.", { cause: error });
                        }
                    }
                    throw error;
                }
                if (this.isShutdown) {
                    await replacement.handle.dispose("session_router_shutdown");
                    await replacement.previousDisposed;
                    throw new Error("Session router shut down during session recreation.");
                }
                cached.handle = replacement.handle;
                cached.dirtyReason = undefined;
                this.emitSessionEvict(context.sessionKey, previousRecord, "dirty_recreate");
                await replacement.previousDisposed;
            }
            cached.lastUsedAt = this.nowMs();
            return cached.handle;
        }
        const handle = await this.agentFactory.create(context.sessionKey, () => this.options.createSession(context), {
            setup: this.options.setupSession
                ? (createdHandle) => this.options.setupSession(context, createdHandle)
                : undefined,
        });
        if (this.isShutdown) {
            await handle.dispose("session_router_shutdown");
            throw new Error("Session router shut down during session creation.");
        }
        if (context.projectKey && this.pausedProjects.has(context.projectKey)) {
            await this.agentFactory.remove(context.sessionKey, "project_closed_during_creation");
            throw new Error("Project is being deleted; the created session was discarded.");
        }
        this.sessions.set(context.sessionKey, {
            handle,
            lastUsedAt: this.nowMs(),
            context,
        });
        return handle;
    }
    assertProjectOpen(projectKey) {
        if (projectKey && this.pausedProjects.has(projectKey))
            throw new Error("Project is being deleted.");
    }
    /** Pause creation and drain only this project's runtime writers; no history scan. */
    async closeProject(projectKey) {
        this.pausedProjects.add(projectKey);
        const creating = [...this.creatingSessions].filter(([, context]) => context.projectKey === projectKey).map(([pending]) => pending);
        const draining = [...this.closingSessions].filter(([key]) => this.closingProjects.get(key) === projectKey).map(([, pending]) => pending);
        await Promise.allSettled([...creating, ...draining]).then((results) => { for (const result of results)
            if (result.status === "rejected")
                logCaughtError("gateway/SessionRouter.ts.settle:222", result.reason); return results; });
        const keys = [...this.sessions].filter(([, record]) => record.context.projectKey === projectKey).map(([key]) => key);
        await Promise.all([
            ...keys.map(key => this.close(key)),
        ]);
        return keys;
    }
    resumeProject(projectKey) { this.pausedProjects.delete(projectKey); }
    beginTurn(sessionKey, runId) {
        if (this.isShutdown)
            return false;
        this.sweepIdle();
        if (this.inFlightTurns.has(sessionKey) || this.inFlightMaintenance.has(sessionKey)) {
            return false;
        }
        this.inFlightTurns.set(sessionKey, runId);
        return true;
    }
    hasActiveTurn(sessionKey) {
        return this.inFlightTurns.has(sessionKey);
    }
    /** True when a live AgentSession currently owns this key in Gateway memory. */
    hasSession(sessionKey) {
        this.sweepIdle();
        return this.sessions.has(sessionKey);
    }
    activeTurnRunId(sessionKey) {
        return this.inFlightTurns.get(sessionKey);
    }
    endTurn(sessionKey, runId) {
        const record = this.sessions.get(sessionKey);
        const inFlightRunId = this.inFlightTurns.get(sessionKey);
        if (!runId || inFlightRunId === runId) {
            this.inFlightTurns.delete(sessionKey);
        }
        if (record) {
            record.lastUsedAt = this.nowMs();
        }
    }
    async abort(sessionKey, reason) {
        const record = this.sessions.get(sessionKey);
        record?.handle.abort(reason);
        if (record) {
            record.lastUsedAt = this.nowMs();
        }
    }
    async seedReadState(context, input) {
        this.sweepIdle();
        if (this.inFlightTurns.has(context.sessionKey) || this.inFlightMaintenance.has(context.sessionKey)) {
            throw new Error("Cannot seed file read state while a turn or session control is active.");
        }
        this.inFlightMaintenance.add(context.sessionKey);
        try {
            const handle = await this.getOrCreate(context);
            if (this.inFlightTurns.has(context.sessionKey)) {
                throw new Error("Cannot seed file read state while a turn is active.");
            }
            return await handle.session.seedReadState(input.path, input.mtime);
        }
        finally {
            this.inFlightMaintenance.delete(context.sessionKey);
        }
    }
    /**
     * Route an idle-only maintenance command to the single live session owner.
     * This deliberately does not allocate a new session: `/compact` operates on
     * existing durable history and must not manufacture an empty transcript.
     */
    async compact(sessionKey, options = {}) {
        if (this.isShutdown) {
            throw new Error("Session router is shut down.");
        }
        if (this.inFlightTurns.has(sessionKey) || this.inFlightMaintenance.has(sessionKey)) {
            throw new Error("Session has an active turn.");
        }
        const record = this.sessions.get(sessionKey);
        if (!record) {
            throw new Error("Session is not available for manual compaction.");
        }
        record.lastUsedAt = this.nowMs();
        this.inFlightMaintenance.add(sessionKey);
        try {
            return await record.handle.compact(options);
        }
        finally {
            this.inFlightMaintenance.delete(sessionKey);
            const current = this.sessions.get(sessionKey);
            if (current === record)
                current.lastUsedAt = this.nowMs();
        }
    }
    async steer(sessionKey, input) {
        const record = this.sessions.get(sessionKey);
        if (!record)
            return { accepted: false, reason: "no_active_turn" };
        record.lastUsedAt = this.nowMs();
        return record.handle.steer(input);
    }
    async cancelSteer(sessionKey, input) {
        const record = this.sessions.get(sessionKey);
        if (!record)
            return { cancelled: false, reason: "no_active_turn" };
        record.lastUsedAt = this.nowMs();
        return record.handle.cancelSteer(input);
    }
    async close(sessionKey) {
        const record = this.sessions.get(sessionKey);
        if (record && this.sessions.delete(sessionKey)) {
            try {
                await this.beginEviction(sessionKey, record, "closed");
            }
            finally {
                this.inFlightTurns.delete(sessionKey);
            }
        }
        else {
            await this.closingSessions.get(sessionKey);
        }
    }
    markAllDirty(reason = "runtime_changed") {
        let count = 0;
        for (const record of this.sessions.values()) {
            record.dirtyReason = reason;
            count += 1;
        }
        return count;
    }
    markProjectDirty(projectKey, reason = "runtime_changed") {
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
    markSessionDirty(sessionKey, reason = "runtime_changed") {
        const record = this.sessions.get(sessionKey);
        if (!record)
            return false;
        record.dirtyReason = reason;
        return true;
    }
    async list(input = {}) {
        if (this.options.listSessions) {
            return this.options.listSessions(input);
        }
        return {
            sessions: [...this.sessions.entries()].map(([sessionKey, record]) => {
                const snapshot = record.handle.snapshot();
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
    sessionCount() {
        this.sweepIdle();
        return this.sessions.size;
    }
    cachedSessionCount() {
        return this.sessions.size;
    }
    snapshotSession(sessionKey) {
        return this.sessions.get(sessionKey)?.handle.snapshot();
    }
    /**
     * Route a status append to the exact live AgentSession writer. The caller
     * can use the `not_live` result to select a cold-history fallback, but must
     * not create a second writer while this session remains published.
     */
    async recordAgentStatusMessage(sessionKey, turnId, status) {
        // A removed session still owns its writer until exact Handle disposal ends.
        const closing = this.closingSessions.get(sessionKey);
        if (closing)
            await closing;
        const record = this.sessions.get(sessionKey);
        if (!record)
            return { owner: "not_live", recorded: false };
        record.lastUsedAt = this.nowMs();
        return {
            owner: "live",
            recorded: await record.handle.session.recordAgentStatusMessage(turnId, status),
        };
    }
    shutdown() {
        if (this.shutdownPromise)
            return this.shutdownPromise;
        this.isShutdown = true;
        if (this.idleSweepTimer) {
            clearInterval(this.idleSweepTimer);
        }
        const records = [...this.sessions];
        this.sessions.clear();
        this.inFlightTurns.clear();
        this.inFlightMaintenance.clear();
        this.shutdownPromise = this.finishShutdown(records);
        return this.shutdownPromise;
    }
    async finishShutdown(records) {
        // No new getOrCreate() may start after isShutdown. Wait for every
        // publication that began before stop-new so a late factory result cannot
        // publish a live agent after agentFactory.dispose().
        await Promise.allSettled([...this.pendingSessionCreations]).then((results) => { for (const result of results)
            if (result.status === "rejected")
                logCaughtError("gateway/SessionRouter.ts.settle:454", result.reason); return results; });
        const evictions = records.map(([sessionKey, record]) => this.beginEviction(sessionKey, record, "shutdown"));
        const providerResults = await Promise.allSettled([
            ...new Set([...this.pendingEvictions, ...evictions]),
            this.agentFactory.dispose(),
        ]).then((results) => { for (const result of results)
            if (result.status === "rejected")
                logCaughtError("gateway/SessionRouter.ts.settle:458", result.reason); return results; });
        const registryResults = await Promise.allSettled([this.agents.dispose()]).then((results) => { for (const result of results)
            if (result.status === "rejected")
                logCaughtError("gateway/SessionRouter.ts.settle:462", result.reason); return results; });
        const errors = [...providerResults, ...registryResults]
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        if (errors.length > 0) {
            throw new AggregateError(errors, "Failed to shut down all agent sessions.");
        }
    }
    /**
     * Returns true when at least one *user* turn (not always-on / cron) is
     * in flight for the given project.  Used by the Always-On scheduler to
     * implement the `agent_busy` gate.
     */
    hasActiveUserTurn(projectKey) {
        for (const [sessionKey] of this.inFlightTurns) {
            if (sessionKey.startsWith("always-on/"))
                continue;
            if (sessionKey.startsWith("cron:"))
                continue;
            const record = this.sessions.get(sessionKey);
            if (record?.context.projectKey === projectKey)
                return true;
        }
        return false;
    }
    sweepIdle() {
        if (this.isShutdown)
            return;
        const now = this.nowMs();
        for (const [sessionKey, record] of this.sessions) {
            if (this.inFlightTurns.has(sessionKey) || this.inFlightMaintenance.has(sessionKey)) {
                continue;
            }
            if (now - record.lastUsedAt > this.idleSessionTimeoutMs) {
                this.sessions.delete(sessionKey);
                void this.beginEviction(sessionKey, record, "idle").catch((error) => {
                    logCaughtError("gateway/SessionRouter.SessionRouter.sweepIdle:492", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
                });
            }
        }
    }
    beginEviction(sessionKey, record, reason) {
        const eviction = (async () => {
            try {
                await this.agentFactory.remove(sessionKey, `session_${reason}`);
            }
            finally {
                this.emitSessionEvict(sessionKey, record, reason);
            }
        })();
        this.closingSessions.set(sessionKey, eviction);
        this.closingProjects.set(sessionKey, record.context.projectKey);
        this.pendingEvictions.add(eviction);
        void eviction.then(() => this.finishEviction(sessionKey, eviction), (caughtError) => {
            logCaughtError("gateway/SessionRouter.SessionRouter.beginEviction:517", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
            // Failed release cannot authorize another writer or execution owner.
            this.pendingEvictions.delete(eviction);
        });
        return eviction;
    }
    finishEviction(sessionKey, eviction) {
        this.pendingEvictions.delete(eviction);
        if (this.closingSessions.get(sessionKey) === eviction) {
            this.closingSessions.delete(sessionKey);
            this.closingProjects.delete(sessionKey);
        }
    }
    emitSessionEvict(sessionKey, record, reason) {
        this.options.onSessionEvict?.(sessionKey, reason);
        if (reason === "idle") {
            this.options.onSessionIdleEvict?.(sessionKey, snapshotEvictedSession(sessionKey, record));
        }
    }
    nowMs() {
        return this.now().getTime();
    }
}
function snapshotEvictedSession(sessionKey, record) {
    let messageCount;
    try {
        messageCount = record.handle.snapshot().messages.length;
    }
    catch (caughtError) {
        logCaughtError("gateway/SessionRouter.snapshotEvictedSession:549", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
        messageCount = undefined;
    }
    return {
        sessionKey,
        lastUsedAt: record.lastUsedAt,
        context: { ...record.context },
        ...(messageCount !== undefined ? { messageCount } : {}),
    };
}
function mergeSessionContext(current, next) {
    return {
        sessionKey: next.sessionKey,
        channelKey: next.channelKey || current.channelKey,
        projectKey: current.projectKey ?? next.projectKey,
        allowedTools: next.allowedTools ?? current.allowedTools,
        disallowedTools: next.disallowedTools ?? current.disallowedTools,
    };
}
function hasToolFilterChanged(current, next) {
    // `undefined` means that this turn does not update the session's tool
    // filter. The Gateway wire format deliberately has no implicit "clear"
    // operation, so an ordinary native turn cannot undo an SDK-set filter.
    return (next.allowedTools !== undefined
        && !sameOptionalStringArray(current.allowedTools, next.allowedTools))
        || (next.disallowedTools !== undefined
            && !sameOptionalStringArray(current.disallowedTools, next.disallowedTools));
}
function sameOptionalStringArray(left, right) {
    if (left === undefined || right === undefined)
        return left === right;
    if (left.length !== right.length)
        return false;
    return left.every((value, index) => value === right[index]);
}
function sessionBusyError(message) {
    return Object.assign(new Error(message), { code: "SESSION_BUSY" });
}
