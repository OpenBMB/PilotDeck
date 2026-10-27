import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { existsSync } from "node:fs";
import { DEFAULT_IGNORE_GLOBS, DEFAULT_MAX_PLANS_PER_CYCLE } from "../config/parseAlwaysOnConfig.js";
import { AlwaysOnError } from "../protocol/errors.js";
import { acquireDiscoveryLock, releaseDiscoveryLock, } from "./DiscoveryFire.js";
import { evaluateAlwaysOnDiscoveryGates } from "./DiscoveryGates.js";
import { SignalWatcher } from "./SignalWatcher.js";
export class DiscoveryScheduler {
    deps;
    timer;
    watcher;
    running = false;
    stopped = false;
    starting;
    stopPromise;
    pendingTicks = new Set();
    pendingSignals = new Set();
    constructor(deps) {
        this.deps = deps;
    }
    start() {
        if (this.stopped)
            return Promise.resolve();
        if (this.starting)
            return this.starting;
        if (this.running)
            return Promise.resolve();
        this.running = true;
        const starting = (async () => {
            try {
                await this.maybeRestoreDormancy();
                this.scheduleNextTick();
            }
            catch (error) {
                this.running = false;
                this.disposeWatcher();
                throw error;
            }
        })();
        this.starting = starting;
        void starting.then(() => { this.starting = undefined; }, () => { this.starting = undefined; });
        return starting;
    }
    stop() {
        if (this.stopPromise)
            return this.stopPromise;
        this.stopped = true;
        this.running = false;
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        this.watcher?.stop();
        this.watcher = undefined;
        this.stopPromise = (async () => {
            await this.starting?.catch((caughtError) => { logCaughtError("DiscoveryScheduler.stop startup", caughtError, { projectKey: this.deps.projectKey }, { logger: this.deps.logger }); });
            await Promise.all([...this.pendingTicks].map(tick => tick.catch((caughtError) => { logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:65 DiscoveryScheduler.stop", caughtError, { projectKey: this.deps.projectKey }, { logger: this.deps.logger }); })));
            await Promise.all([...this.pendingSignals]);
            this.disposeWatcher();
        })();
        return this.stopPromise;
    }
    /** Public for tests; runs a single tick synchronously. */
    runTickOnce() {
        if (this.stopped)
            return Promise.resolve({ outcome: "blocked", reason: "project_disabled" });
        const tick = Promise.resolve().then(() => this.tick());
        this.pendingTicks.add(tick);
        void tick.then(() => this.pendingTicks.delete(tick), () => this.pendingTicks.delete(tick));
        return tick;
    }
    scheduleNextTick() {
        if (this.stopped)
            return;
        const intervalMs = Math.max(1_000, this.deps.config.trigger.tickIntervalMinutes * 60_000);
        this.timer = setTimeout(() => {
            this.timer = undefined;
            const tick = this.runTickOnce().catch((error) => {
                logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:80 DiscoveryScheduler.scheduleNextTick", error, { projectKey: this.deps.projectKey }, { logger: this.deps.logger });
            });
            void tick.then(() => {
                this.scheduleNextTick();
            });
        }, intervalMs);
    }
    async tick() {
        if (this.stopped)
            return { outcome: "blocked", reason: "project_disabled" };
        const now = this.deps.now();
        const state = await this.deps.stateStore.read(now);
        if (this.stopped)
            return { outcome: "blocked", reason: "project_disabled" };
        const fresh = this.deps.leases.listFresh({
            projectKey: this.deps.projectKey,
            staleSeconds: this.deps.config.trigger.heartbeatStaleSeconds,
            now,
        });
        const lockHeld = existsSync(this.deps.paths.discoveryLockFile);
        const evaluation = evaluateAlwaysOnDiscoveryGates({
            projectKey: this.deps.projectKey,
            config: this.deps.config,
            state,
            leases: fresh,
            now,
            projectExists: existsSync(this.deps.projectKey),
            lockHeld,
            sessionInFlight: this.deps.isSessionInFlight(),
        });
        if (!evaluation.ok) {
            this.deps.logger.info("always-on gate blocked", { reason: evaluation.reason });
            if (evaluation.reason === "dormant_no_signal") {
                this.ensureDormancyWatcher();
            }
            return { outcome: "blocked", reason: evaluation.reason };
        }
        if (state.activeWorkCycleId) {
            const activeCycle = await this.deps.cycleStore.getRecord(state.activeWorkCycleId);
            if (this.stopped)
                return { outcome: "blocked", reason: "project_disabled" };
            if (activeCycle &&
                activeCycle.status === "active" &&
                activeCycle.planIds.length >= DEFAULT_MAX_PLANS_PER_CYCLE) {
                this.deps.logger.info("always-on gate blocked", { reason: "cycle_full" });
                return { outcome: "blocked", reason: "cycle_full" };
            }
        }
        const runId = this.deps.uuid();
        let startedAt = this.deps.now();
        const acquired = await acquireDiscoveryLock(this.deps.paths, {
            pid: process.pid,
            runId,
            startedAt: startedAt.toISOString(),
        });
        if (!acquired) {
            this.deps.logger.info("always-on lock_busy", { runId });
            return { outcome: "blocked", reason: "lock_busy" };
        }
        try {
            if (this.stopped)
                return { outcome: "blocked", reason: "project_disabled" };
            // Another tick may have committed after the pre-lock state snapshot.
            startedAt = this.deps.now();
            const lockedState = await this.deps.stateStore.read(startedAt);
            if (this.stopped)
                return { outcome: "blocked", reason: "project_disabled" };
            // Busy is sampled at admission; later user activity does not revoke this accepted tick.
            const lockedEvaluation = evaluateAlwaysOnDiscoveryGates({
                projectKey: this.deps.projectKey,
                config: this.deps.config,
                state: lockedState,
                leases: this.deps.leases.listFresh({
                    projectKey: this.deps.projectKey,
                    staleSeconds: this.deps.config.trigger.heartbeatStaleSeconds,
                    now: startedAt,
                }),
                now: startedAt,
                projectExists: existsSync(this.deps.projectKey),
                lockHeld: false,
                sessionInFlight: this.deps.isSessionInFlight(),
            });
            if (!lockedEvaluation.ok) {
                this.deps.logger.info("always-on gate blocked", { reason: lockedEvaluation.reason });
                if (lockedEvaluation.reason === "dormant_no_signal")
                    this.ensureDormancyWatcher();
                return { outcome: "blocked", reason: lockedEvaluation.reason };
            }
            if (lockedState.activeWorkCycleId) {
                const activeCycle = await this.deps.cycleStore.getRecord(lockedState.activeWorkCycleId);
                if (this.stopped)
                    return { outcome: "blocked", reason: "project_disabled" };
                if (activeCycle?.status === "active" && activeCycle.planIds.length >= DEFAULT_MAX_PLANS_PER_CYCLE) {
                    this.deps.logger.info("always-on gate blocked", { reason: "cycle_full" });
                    return { outcome: "blocked", reason: "cycle_full" };
                }
            }
            await this.deps.stateStore.markFireStarted(runId, startedAt);
            await this.deps.stateStore.clearDormant(startedAt);
            if (this.stopped)
                return { outcome: "blocked", reason: "project_disabled" };
            this.disposeWatcher();
            const result = await this.deps.fire.run({ runId, startedAt });
            this.deps.logger.info("always-on fire complete", {
                runId,
                outcome: result.outcome,
            });
            if (result.outcome === "no_plan") {
                this.ensureDormancyWatcher();
            }
            return { outcome: "fired" };
        }
        catch (error) {
            logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:158 DiscoveryScheduler.tick", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger });
            const code = error instanceof AlwaysOnError ? error.code : "internal";
            throw new AlwaysOnError(code === "internal" ? "internal" : code, error instanceof Error ? error.message : String(error));
        }
        finally {
            await releaseDiscoveryLock(this.deps.paths);
        }
    }
    ensureDormancyWatcher() {
        if (this.stopped || this.watcher)
            return;
        this.watcher = new SignalWatcher({
            projectRoot: this.deps.projectKey,
            ignoreGlobs: DEFAULT_IGNORE_GLOBS,
            debounceMs: 2000,
            baselineAt: this.deps.now(),
            now: this.deps.now,
            onSignal: () => {
                const signal = this.handleSignal().catch((error) => {
                    logCaughtError("DiscoveryScheduler signal state update", error, { projectKey: this.deps.projectKey }, { logger: this.deps.logger });
                });
                this.pendingSignals.add(signal);
                void signal.then(() => this.pendingSignals.delete(signal));
            },
            onError: (error) => {
                logCaughtError("DiscoveryScheduler signal watcher error", error, { projectKey: this.deps.projectKey }, { logger: this.deps.logger });
                this.disposeWatcher();
            },
        });
        this.watcher.start();
    }
    async handleSignal() {
        if (this.stopped)
            return;
        await this.deps.stateStore.clearDormant(this.deps.now());
        this.disposeWatcher();
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        this.scheduleNextTick();
    }
    disposeWatcher() {
        this.watcher?.stop();
        this.watcher = undefined;
    }
    async maybeRestoreDormancy() {
        const state = await this.deps.stateStore.read(this.deps.now());
        if (state.dormant) {
            this.ensureDormancyWatcher();
        }
    }
}
