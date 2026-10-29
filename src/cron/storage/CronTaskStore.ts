import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { appendFile, copyFile, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { GatewayEvent } from "../../gateway/index.js";
import type { CronRunRecord, CronTask } from "../protocol/types.js";
import { cronRunEventsPath, type CronPaths } from "./CronPaths.js";
import { withCronStoreLock } from "./CronStoreLock.js";
import { withCronTaskExecutionLock } from "./CronTaskExecutionLock.js";
import { readCronJsonlSource } from "./JsonlSource.js";

type CronTaskFile = {
  schemaVersion: 1;
  tasks: CronTask[];
};

export class CronTaskStore {
  constructor(private readonly paths: CronPaths) {}

  withTaskExecutionLock<T>(taskId: string, operation: () => Promise<T>): Promise<T | undefined> {
    return withCronTaskExecutionLock(this.paths.projectDir, taskId, operation);
  }

  async listTasks(): Promise<CronTask[]> {
    return (await this.readTaskFile()).tasks;
  }

  async getTask(taskId: string): Promise<CronTask | undefined> {
    return (await this.listTasks()).find((task) => task.taskId === taskId);
  }

  async putTask(task: CronTask): Promise<void> {
    await this.mutateTaskFile(async (file) => {
      const index = file.tasks.findIndex((entry) => entry.taskId === task.taskId);
      const nextTasks = [...file.tasks];
      if (index >= 0) {
        nextTasks[index] = task;
      } else {
        nextTasks.push(task);
      }
      await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(nextTasks) });
    });
  }

  async replaceTask(task: CronTask): Promise<boolean> {
    return this.mutateTaskFile(async (file) => {
      const index = file.tasks.findIndex((entry) => entry.taskId === task.taskId);
      if (index < 0) {
        return false;
      }
      const nextTasks = [...file.tasks];
      nextTasks[index] = task;
      await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(nextTasks) });
      return true;
    });
  }

  async updateTask(taskId: string, update: (task: CronTask) => CronTask | undefined): Promise<CronTask | undefined> {
    return this.mutateTaskFile(async (file) => {
      let updated: CronTask | undefined;
      let matched = false;
      const tasks = file.tasks.flatMap((task) => {
        if (task.taskId !== taskId) {
          return [task];
        }
        matched = true;
        updated = update(task);
        return updated ? [updated] : [];
      });
      if (!matched) return undefined;
      await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(tasks) });
      return updated;
    });
  }

  async deleteTask(taskId: string): Promise<boolean> {
    return this.mutateTaskFile(async (file) => {
      const tasks = file.tasks.filter((task) => task.taskId !== taskId);
      if (tasks.length === file.tasks.length) {
        return false;
      }
      await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(tasks) });
      return true;
    });
  }

  async appendRun(record: CronRunRecord): Promise<void> {
    await withCronStoreLock(this.paths.rootDir, async () => {
      await readCronJsonlSource(this.paths.runHistoryFile, value => normalizeRun(value) !== undefined);
      await mkdir(dirname(this.paths.runHistoryFile), { recursive: true });
      await appendFile(this.paths.runHistoryFile, `${JSON.stringify(record)}\n`, "utf-8");
    });
  }

  async listRuns(limit = 50): Promise<CronRunRecord[]> {
    if (limit <= 0) return [];
    const records = (await readCronJsonlSource(this.paths.runHistoryFile, value => normalizeRun(value) !== undefined))
      .map(value => normalizeRun(value)!);
    return records.slice(-Math.max(0, limit)).reverse();
  }

  async appendRunEvent(runId: string, event: GatewayEvent): Promise<void> {
    await withCronStoreLock(this.paths.rootDir, async () => {
      const path = cronRunEventsPath(this.paths, runId);
      await readCronJsonlSource(path);
      await mkdir(dirname(path), { recursive: true });
      await appendFile(path, `${JSON.stringify({ schemaVersion: 1, runId, event })}\n`, "utf-8");
    });
  }

  async readRunEvents(runId: string): Promise<readonly { type: string }[]> {
    const rows = await readCronJsonlSource(cronRunEventsPath(this.paths, runId), value => {
      if (!value || typeof value !== "object") return false;
      const row = value as { schemaVersion?: unknown; runId?: unknown; event?: { type?: unknown; runId?: unknown } };
      return row.schemaVersion === 1 && row.runId === runId && !!row.event
        && typeof row.event === "object" && typeof row.event.type === "string" && !!row.event.type.trim()
        && (row.event.runId === undefined || row.event.runId === runId);
    }, true);
    return rows.map(value => ({ type: (value as { event: { type: string } }).event.type }));
  }

  private async readTaskFile(): Promise<CronTaskFile> {
    let raw: string;
    try {
      raw = await readFile(this.paths.tasksFile, "utf-8");
    } catch (error) {
      logCaughtError("src/cron/storage/CronTaskStore.ts:117 CronTaskStore.readTaskFile", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT" });
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { schemaVersion: 1, tasks: [] };
      }
      throw error;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<CronTaskFile>;
      if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.tasks)) {
        throw new Error("Unsupported cron task file schema; recovery is required.");
      }
      const tasks = parsed.tasks.map((task) => {
        const normalized = normalizeTask(task);
        if (!normalized) throw new Error("Invalid cron task record; recovery is required.");
        return normalized;
      });
      assertUniqueTaskIds(tasks);
      return {
        schemaVersion: 1,
        tasks,
      };
    } catch (caughtError) {
      logCaughtError("src/cron/storage/CronTaskStore.ts:133 CronTaskStore.readTaskFile", caughtError, {  });
      throw caughtError;
    }
  }

  private async writeTaskFile(file: CronTaskFile): Promise<void> {
    if (file.tasks.some(task => !normalizeTask(task))) {
      throw new Error("Invalid cron task record; recovery is required.");
    }
    assertUniqueTaskIds(file.tasks);
    await mkdir(dirname(this.paths.tasksFile), { recursive: true });
    const tempPath = `${this.paths.tasksFile}.${process.pid}.${Date.now()}.${randomUUID()}.tmp`;
    try {
      await writeFile(tempPath, JSON.stringify(file, null, 2), "utf-8");
      try {
        await rename(tempPath, this.paths.tasksFile);
      } catch (err: unknown) {
        logCaughtError("src/cron/storage/CronTaskStore.ts:145 CronTaskStore.writeTaskFile", err, {  });
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "EPERM" || code === "EACCES") {
          await copyFile(tempPath, this.paths.tasksFile);
        } else {
          throw err;
        }
      }
    } finally {
      await unlink(tempPath).catch((caughtError: unknown) => {
        logCaughtError("src/cron/storage/CronTaskStore.ts:154 CronTaskStore.writeTaskFile", caughtError, {  });});
    }
  }

  private async mutateTaskFile<T>(mutation: (file: CronTaskFile) => Promise<T>): Promise<T> {
    return withCronStoreLock(this.paths.rootDir, async () => mutation(await this.readTaskFile()));
  }
}

function assertUniqueTaskIds(tasks: readonly CronTask[]): void {
  const seen = new Set<string>();
  for (const task of tasks) {
    if (seen.has(task.taskId)) {
      throw new Error(`Duplicate cron taskId ${JSON.stringify(task.taskId)}; recovery is required.`);
    }
    seen.add(task.taskId);
  }
}

function sortTasks(tasks: CronTask[]): CronTask[] {
  return [...tasks].sort((left, right) => (left.nextRunAt ?? "").localeCompare(right.nextRunAt ?? ""));
}

function normalizeTask(value: unknown): CronTask | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Partial<CronTask>;
  if (
    candidate.schemaVersion !== 1 ||
    typeof candidate.taskId !== "string" ||
    typeof candidate.message !== "string" ||
    !candidate.schedule ||
    typeof candidate.sessionKey !== "string" ||
    typeof candidate.channelKey !== "string" ||
    typeof candidate.createdAt !== "string" ||
    typeof candidate.updatedAt !== "string"
  ) {
    return undefined;
  }
  if (candidate.status !== "scheduled" && candidate.status !== "running" && candidate.status !== "result_unknown") {
    return undefined;
  }
  if (candidate.schedule.type !== "once" && candidate.schedule.type !== "cron") {
    return undefined;
  }
  if (candidate.schedule.type === "once" && typeof candidate.schedule.runAt !== "string") {
    return undefined;
  }
  if (candidate.schedule.type === "cron" && typeof candidate.schedule.expression !== "string") {
    return undefined;
  }
  if (candidate.revision !== undefined
    && (!Number.isSafeInteger(candidate.revision) || candidate.revision < 0)) {
    return undefined;
  }
  return {
    schemaVersion: 1,
    taskId: candidate.taskId,
    message: candidate.message,
    schedule: candidate.schedule,
    status: candidate.status,
    sessionKey: candidate.sessionKey,
    channelKey: candidate.channelKey,
    projectKey: typeof candidate.projectKey === "string" ? candidate.projectKey : undefined,
    mode: candidate.mode,
    timezone: typeof candidate.timezone === "string" ? candidate.timezone : undefined,
    createdAt: candidate.createdAt,
    updatedAt: candidate.updatedAt,
    nextRunAt: typeof candidate.nextRunAt === "string" ? candidate.nextRunAt : undefined,
    lastRunId: typeof candidate.lastRunId === "string" ? candidate.lastRunId : undefined,
    revision: candidate.revision ?? 0,
    scheduleComputationVersion: candidate.scheduleComputationVersion === 2 || candidate.scheduleComputationVersion === 3
      ? candidate.scheduleComputationVersion
      : undefined,
    originSessionKey: typeof candidate.originSessionKey === "string" ? candidate.originSessionKey : undefined,
    originChannelKey: typeof candidate.originChannelKey === "string" ? candidate.originChannelKey : undefined,
  };
}

function normalizeRun(value: unknown): CronRunRecord | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Partial<CronRunRecord>;
  if (
    candidate.schemaVersion !== 1 ||
    typeof candidate.runId !== "string" ||
    typeof candidate.taskId !== "string" ||
    typeof candidate.sessionKey !== "string" ||
    typeof candidate.startedAt !== "string"
  ) {
    return undefined;
  }
  return {
    schemaVersion: 1,
    runId: candidate.runId,
    taskId: candidate.taskId,
    sessionKey: candidate.sessionKey,
    projectKey: typeof candidate.projectKey === "string" ? candidate.projectKey : undefined,
    startedAt: candidate.startedAt,
    finishedAt: typeof candidate.finishedAt === "string" ? candidate.finishedAt : undefined,
    outcome: candidate.outcome,
    error: candidate.error,
  };
}
