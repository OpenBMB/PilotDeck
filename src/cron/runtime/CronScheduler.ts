import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import type { CronConfig } from "../config/parseCronConfig.js";
import type { CronTask } from "../protocol/types.js";
import type { CronTaskStorePort } from "./CronProjectStorageProvider.js";
import { resolveCronTimezone } from "../CronTimezone.js";
import { computeNextRunAt, cronDayFieldsUseOr, CRON_SCHEDULE_COMPUTATION_VERSION } from "./CronSchedule.js";
import type { CronFire } from "./CronFire.js";

const DEFAULT_IDLE_POLL_MS = 60_000;
const MIN_TIMER_MS = 250;

export type CronSchedulerDependencies = {
  config: CronConfig;
  store: CronTaskStorePort;
  fire: CronFire;
  uuid: () => string;
  now: () => Date;
  activeRunCount: () => number;
  logger?: {
    warn: (message: string, data?: Record<string, unknown>) => void;
  };
};

export class CronScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private stopped = false;
  private starting: Promise<void> | undefined;
  private stopPromise: Promise<void> | undefined;
  private readonly pendingTicks = new Set<Promise<void>>();

  constructor(private readonly deps: CronSchedulerDependencies) {}

  start(): Promise<void> {
    if (!this.deps.config.enabled || this.stopped) {
      return Promise.resolve();
    }
    if (this.starting) return this.starting;
    if (this.running) {
      return Promise.resolve();
    }
    this.running = true;
    const starting = Promise.resolve().then(async () => {
      try {
        await this.recalculateAllNextRuns();
        this.scheduleNextTick();
      } catch (error) {
        this.running = false;
        throw error;
      }
    });
    this.starting = starting;
    void starting.then(() => { this.starting = undefined; }, () => { this.starting = undefined; });
    return starting;
  }

  stop(): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.stopped = true;
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.stopPromise = (async () => {
      await this.starting?.catch((caughtError: unknown) => { logCaughtError("CronScheduler.stop startup", caughtError, {}, { logger: this.deps.logger }); });
      await Promise.allSettled([...this.pendingTicks]);
    })();
    return this.stopPromise;
  }

  poke(): void {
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
  runTickOnce(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    const ticking = Promise.resolve().then(() => this.tick());
    this.pendingTicks.add(ticking);
    void ticking.then(() => this.pendingTicks.delete(ticking), () => this.pendingTicks.delete(ticking));
    return ticking;
  }

  private scheduleNextTick(delayMs?: number): void {
    if (this.stopped || !this.running || !this.deps.config.enabled) return;
    const waitMs = Math.max(MIN_TIMER_MS, delayMs ?? this.computeDelayMs());
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const ticking = this.runTickOnce().catch((error: unknown) => {
        logCaughtError("src/cron/runtime/CronScheduler.ts:76 CronScheduler.scheduleNextTick", error, {  }, { logger: this.deps.logger });

      }) as Promise<void>;
      void ticking.then(() => {
        this.scheduleNextTick();
      });
    }, waitMs);
  }

  private computeDelayMs(): number {
    return DEFAULT_IDLE_POLL_MS;
  }

  private async tick(): Promise<void> {
    if (this.stopped) return;
    const now = this.deps.now();
    const tasks = await this.deps.store.listTasks();
    const dueTasks = tasks.filter((task) => isDue(task, now));
    for (const task of dueTasks) {
      if (this.stopped) return;
      if (this.deps.activeRunCount() >= this.deps.config.maxConcurrentRuns) {
        await this.delayTask(task, now);
        continue;
      }
      const runId = this.deps.uuid();
      void this.deps.fire.runTask(task, runId).catch((error: unknown) => {
        logCaughtError("src/cron/runtime/CronScheduler.ts:102 CronScheduler.tick", error, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger });

      });
    }
  }

  private async recalculateAllNextRuns(): Promise<void> {
    const now = this.deps.now();
    const tasks = await this.deps.store.listTasks();
    let failed = false;
    let firstError: unknown;
    await Promise.allSettled(
      tasks.map(async (task) => {
        if (task.status !== "scheduled") return;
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
            if (!matchesTaskSnapshot(current, task)) return current;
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
        const timezone = resolveCronTimezone(
          task.schedule.timezone,
          task.timezone,
          this.deps.config.timezone,
        );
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
          if (!matchesTaskSnapshot(current, task)) return current;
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
      })),
    );
    if (failed) throw firstError;
  }

  private async delayTask(task: CronTask, now: Date): Promise<void> {
    const nextRunAt = new Date(now.getTime() + DEFAULT_IDLE_POLL_MS).toISOString();
    await this.deps.store.updateTask(task.taskId, (current) => {
      if (!matchesTaskSnapshot(current, task) || current.status !== "scheduled") return current;
      return {
        ...current,
        nextRunAt,
        revision: (current.revision ?? 0) + 1,
        updatedAt: now.toISOString(),
      };
    });
  }
}

function isDue(task: CronTask, now: Date): boolean {
  if (task.status !== "scheduled") {
    return false;
  }
  if (!task.nextRunAt) {
    return false;
  }
  const dueAt = new Date(task.nextRunAt);
  return !Number.isNaN(dueAt.getTime()) && dueAt.getTime() <= now.getTime();
}

function matchesTaskSnapshot(current: CronTask, snapshot: CronTask): boolean {
  return current.status === snapshot.status
    && (current.revision ?? 0) === (snapshot.revision ?? 0)
    && current.nextRunAt === snapshot.nextRunAt
    && current.lastRunId === snapshot.lastRunId;
}
