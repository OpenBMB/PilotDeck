import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { resolveCronTimezone } from "../CronTimezone.js";
import { computeNextRunAt, cronDayFieldsUseOr, CRON_SCHEDULE_COMPUTATION_VERSION } from "./CronSchedule.js";
const DEFAULT_IDLE_POLL_MS = 60_000;
const MIN_TIMER_MS = 250;
export class CronScheduler {
    deps;
    timer;
    running = false;
    stopped = false;
    starting;
    stopPromise;
    pendingTicks = new Set();
    constructor(deps) {
        this.deps = deps;
    }
    start() {
        if (!this.deps.config.enabled || this.stopped) {
            return Promise.resolve();
        }
        if (this.starting)
            return this.starting;
        if (this.running) {
            return Promise.resolve();
        }
        this.running = true;
        const starting = Promise.resolve().then(async () => {
            try {
                await this.recalculateAllNextRuns();
                this.scheduleNextTick();
            }
            catch (error) {
                this.running = false;
                throw error;
            }
        });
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
        this.stopPromise = (async () => {
            await this.starting?.catch((caughtError) => { logCaughtError("CronScheduler.stop startup", caughtError, {}, { logger: this.deps.logger }); });
            await Promise.allSettled([...this.pendingTicks]);
        })();
        return this.stopPromise;
    }
    poke() {
        if (this.stopped || !this.running || !this.deps.config.enabled) {
            return;
        }
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        this.scheduleNextTick(0);
    }
    /** Public for tests; runs a single scheduler tick. */
    runTickOnce() {
        if (this.stopped)
            return Promise.resolve();
        const ticking = Promise.resolve().then(() => this.tick());
        this.pendingTicks.add(ticking);
        void ticking.then(() => this.pendingTicks.delete(ticking), () => this.pendingTicks.delete(ticking));
        return ticking;
    }
    scheduleNextTick(delayMs) {
        if (this.stopped || !this.running || !this.deps.config.enabled)
            return;
        const waitMs = Math.max(MIN_TIMER_MS, delayMs ?? this.computeDelayMs());
        this.timer = setTimeout(() => {
            this.timer = undefined;
            const ticking = this.runTickOnce().catch((error) => {
                logCaughtError("src/cron/runtime/CronScheduler.ts:76 CronScheduler.scheduleNextTick", error, {}, { logger: this.deps.logger });
            });
            void ticking.then(() => {
                this.scheduleNextTick();
            });
        }, waitMs);
    }
    computeDelayMs() {
        return DEFAULT_IDLE_POLL_MS;
    }
    async tick() {
        if (this.stopped)
            return;
        const now = this.deps.now();
        const tasks = await this.deps.store.listTasks();
        const dueTasks = tasks.filter((task) => isDue(task, now));
        for (const task of dueTasks) {
            if (this.stopped)
                return;
            if (this.deps.activeRunCount() >= this.deps.config.maxConcurrentRuns) {
                await this.delayTask(task, now);
                continue;
            }
            const runId = this.deps.uuid();
            void this.deps.fire.runTask(task, runId).catch((error) => {
                logCaughtError("src/cron/runtime/CronScheduler.ts:102 CronScheduler.tick", error, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });
            });
        }
    }
    async recalculateAllNextRuns() {
        const now = this.deps.now();
        const tasks = await this.deps.store.listTasks();
        let failed = false;
        let firstError;
        await Promise.allSettled(tasks.map(async (task) => {
            if (task.status !== "scheduled")
                return;
            if (task.schedule.type === "once") {
                if (task.nextRunAt) {
                    return;
                }
                const nextRunAt = computeNextRunAt(task.schedule, now)?.toISOString();
                if (!nextRunAt) {
                    await this.deps.store.updateTask(task.taskId, (current) => matchesTaskSnapshot(current, task) ? undefined : current);
                    return;
                }
                await this.deps.store.updateTask(task.taskId, (current) => {
                    if (!matchesTaskSnapshot(current, task))
                        return current;
                    return {
                        ...current,
                        nextRunAt,
                        revision: (current.revision ?? 0) + 1,
                        updatedAt: now.toISOString(),
                    };
                });
                return;
            }
            if (task.scheduleComputationVersion === CRON_SCHEDULE_COMPUTATION_VERSION && task.nextRunAt) {
                return;
            }
            const timezone = resolveCronTimezone(task.schedule.timezone, task.timezone, this.deps.config.timezone);
            const schedule = { ...task.schedule, timezone };
            const cachedRunAt = task.nextRunAt ? Date.parse(task.nextRunAt) : NaN;
            const hasV2CachedRun = task.scheduleComputationVersion === 2 && Number.isFinite(cachedRunAt);
            // Only restricted day fields change from AND to OR. Reuse unaffected
            // caches instead of searching up to a year's worth of calendar minutes.
            const reuseCachedRun = hasV2CachedRun
                && (cachedRunAt <= now.getTime() || !cronDayFieldsUseOr(schedule.expression));
            const computedRunAt = reuseCachedRun ? undefined : computeNextRunAt(schedule, now, timezone);
            // OR can bring a run forward, never push a pending v2 run back. A future
            // cache may be an overdue run deferred by the concurrency limit.
            const nextRunAt = hasV2CachedRun && (!computedRunAt || cachedRunAt <= computedRunAt.getTime())
                ? task.nextRunAt
                : computedRunAt?.toISOString();
            await this.deps.store.updateTask(task.taskId, (current) => {
                if (!matchesTaskSnapshot(current, task))
                    return current;
                return {
                    ...current,
                    schedule,
                    timezone,
                    status: "scheduled",
                    nextRunAt,
                    revision: (current.revision ?? 0) + 1,
                    scheduleComputationVersion: CRON_SCHEDULE_COMPUTATION_VERSION,
                    updatedAt: now.toISOString(),
                };
            });
        }).map(pending => pending.catch(error => {
            if (!failed) {
                failed = true;
                firstError = error;
            }
            throw error;
        })));
        if (failed)
            throw firstError;
    }
    async delayTask(task, now) {
        const nextRunAt = new Date(now.getTime() + DEFAULT_IDLE_POLL_MS).toISOString();
        await this.deps.store.updateTask(task.taskId, (current) => {
            if (!matchesTaskSnapshot(current, task) || current.status !== "scheduled")
                return current;
            return {
                ...current,
                nextRunAt,
                revision: (current.revision ?? 0) + 1,
                updatedAt: now.toISOString(),
            };
        });
    }
}
function isDue(task, now) {
    if (task.status !== "scheduled") {
        return false;
    }
    if (!task.nextRunAt) {
        return false;
    }
    const dueAt = new Date(task.nextRunAt);
    return !Number.isNaN(dueAt.getTime()) && dueAt.getTime() <= now.getTime();
}
function matchesTaskSnapshot(current, snapshot) {
    return current.status === snapshot.status
        && (current.revision ?? 0) === (snapshot.revision ?? 0)
        && current.nextRunAt === snapshot.nextRunAt
        && current.lastRunId === snapshot.lastRunId;
}
