import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { appendFile, copyFile, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { cronRunEventsPath } from "./CronPaths.js";
import { withCronStoreLock } from "./CronStoreLock.js";
import { withCronTaskExecutionLock } from "./CronTaskExecutionLock.js";
import { readCronJsonlSource } from "./JsonlSource.js";
export class CronTaskStore {
    paths;
    constructor(paths) {
        this.paths = paths;
    }
    withTaskExecutionLock(taskId, operation) {
        return withCronTaskExecutionLock(this.paths.projectDir, taskId, operation);
    }
    async listTasks() {
        return (await this.readTaskFile()).tasks;
    }
    async getTask(taskId) {
        return (await this.listTasks()).find((task) => task.taskId === taskId);
    }
    async putTask(task) {
        await this.mutateTaskFile(async (file) => {
            const index = file.tasks.findIndex((entry) => entry.taskId === task.taskId);
            const nextTasks = [...file.tasks];
            if (index >= 0) {
                nextTasks[index] = task;
            }
            else {
                nextTasks.push(task);
            }
            await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(nextTasks) });
        });
    }
    async replaceTask(task) {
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
    async updateTask(taskId, update) {
        return this.mutateTaskFile(async (file) => {
            let updated;
            let matched = false;
            const tasks = file.tasks.flatMap((task) => {
                if (task.taskId !== taskId) {
                    return [task];
                }
                matched = true;
                updated = update(task);
                return updated ? [updated] : [];
            });
            if (!matched)
                return undefined;
            await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(tasks) });
            return updated;
        });
    }
    async deleteTask(taskId) {
        return this.mutateTaskFile(async (file) => {
            const tasks = file.tasks.filter((task) => task.taskId !== taskId);
            if (tasks.length === file.tasks.length) {
                return false;
            }
            await this.writeTaskFile({ schemaVersion: 1, tasks: sortTasks(tasks) });
            return true;
        });
    }
    async appendRun(record) {
        await withCronStoreLock(this.paths.rootDir, async () => {
            await readCronJsonlSource(this.paths.runHistoryFile, value => normalizeRun(value) !== undefined);
            await mkdir(dirname(this.paths.runHistoryFile), { recursive: true });
            await appendFile(this.paths.runHistoryFile, `${JSON.stringify(record)}\n`, "utf-8");
        });
    }
    async listRuns(limit = 50) {
        if (limit <= 0)
            return [];
        const records = (await readCronJsonlSource(this.paths.runHistoryFile, value => normalizeRun(value) !== undefined))
            .map(value => normalizeRun(value));
        return records.slice(-Math.max(0, limit)).reverse();
    }
    async appendRunEvent(runId, event) {
        await withCronStoreLock(this.paths.rootDir, async () => {
            const path = cronRunEventsPath(this.paths, runId);
            await readCronJsonlSource(path);
            await mkdir(dirname(path), { recursive: true });
            await appendFile(path, `${JSON.stringify({ schemaVersion: 1, runId, event })}\n`, "utf-8");
        });
    }
    async readRunEvents(runId) {
        const rows = await readCronJsonlSource(cronRunEventsPath(this.paths, runId), value => {
            if (!value || typeof value !== "object")
                return false;
            const row = value;
            return row.schemaVersion === 1 && row.runId === runId && !!row.event
                && typeof row.event === "object" && typeof row.event.type === "string" && !!row.event.type.trim()
                && (row.event.runId === undefined || row.event.runId === runId);
        }, true);
        return rows.map(value => ({ type: value.event.type }));
    }
    async readTaskFile() {
        let raw;
        try {
            raw = await readFile(this.paths.tasksFile, "utf-8");
        }
        catch (error) {
            logCaughtError("src/cron/storage/CronTaskStore.ts:117 CronTaskStore.readTaskFile", error, {}, { expected: error?.code === "ENOENT" });
            if (error.code === "ENOENT") {
                return { schemaVersion: 1, tasks: [] };
            }
            throw error;
        }
        try {
            const parsed = JSON.parse(raw);
            if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.tasks)) {
                throw new Error("Unsupported cron task file schema; recovery is required.");
            }
            const tasks = parsed.tasks.map((task) => {
                const normalized = normalizeTask(task);
                if (!normalized)
                    throw new Error("Invalid cron task record; recovery is required.");
                return normalized;
            });
            assertUniqueTaskIds(tasks);
            return {
                schemaVersion: 1,
                tasks,
            };
        }
        catch (caughtError) {
            logCaughtError("src/cron/storage/CronTaskStore.ts:133 CronTaskStore.readTaskFile", caughtError, {});
            throw caughtError;
        }
    }
    async writeTaskFile(file) {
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
            }
            catch (err) {
                logCaughtError("src/cron/storage/CronTaskStore.ts:145 CronTaskStore.writeTaskFile", err, {});
                const code = err.code;
                if (code === "EPERM" || code === "EACCES") {
                    await copyFile(tempPath, this.paths.tasksFile);
                }
                else {
                    throw err;
                }
            }
        }
        finally {
            await unlink(tempPath).catch((caughtError) => {
                logCaughtError("src/cron/storage/CronTaskStore.ts:154 CronTaskStore.writeTaskFile", caughtError, {});
            });
        }
    }
    async mutateTaskFile(mutation) {
        return withCronStoreLock(this.paths.rootDir, async () => mutation(await this.readTaskFile()));
    }
}
function assertUniqueTaskIds(tasks) {
    const seen = new Set();
    for (const task of tasks) {
        if (seen.has(task.taskId)) {
            throw new Error(`Duplicate cron taskId ${JSON.stringify(task.taskId)}; recovery is required.`);
        }
        seen.add(task.taskId);
    }
}
function sortTasks(tasks) {
    return [...tasks].sort((left, right) => (left.nextRunAt ?? "").localeCompare(right.nextRunAt ?? ""));
}
function normalizeTask(value) {
    if (!value || typeof value !== "object")
        return undefined;
    const candidate = value;
    if (candidate.schemaVersion !== 1 ||
        typeof candidate.taskId !== "string" ||
        typeof candidate.message !== "string" ||
        !candidate.schedule ||
        typeof candidate.sessionKey !== "string" ||
        typeof candidate.channelKey !== "string" ||
        typeof candidate.createdAt !== "string" ||
        typeof candidate.updatedAt !== "string") {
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
function normalizeRun(value) {
    if (!value || typeof value !== "object")
        return undefined;
    const candidate = value;
    if (candidate.schemaVersion !== 1 ||
        typeof candidate.runId !== "string" ||
        typeof candidate.taskId !== "string" ||
        typeof candidate.sessionKey !== "string" ||
        typeof candidate.startedAt !== "string") {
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
