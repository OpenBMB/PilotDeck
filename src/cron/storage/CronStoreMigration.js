import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { copyFile, mkdir, readFile, readdir, rename, unlink, writeFile, } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { cronRunEventsPath, resolveCronPaths } from "./CronPaths.js";
import { withCronStoreLock } from "./CronStoreLock.js";
export async function migrateCronStores(input) {
    const rootDir = resolve(input.pilotHome, "cron");
    await withCronStoreLock(rootDir, async () => {
        const snapshots = await readSnapshots(resolve(rootDir, "projects"));
        if (snapshots.length === 0)
            return;
        const blockedTaskDirs = new Set(snapshots.filter((snapshot) => !snapshot.taskFileWritable).map((snapshot) => snapshot.dir));
        for (const projectDir of blockedTaskDirs) {
            input.logger?.warn("cron migration preserved an unreadable task store", { projectDir });
        }
        const taskProjects = buildTaskProjectIndex(snapshots);
        const finalTasks = new Map();
        const finalRuns = new Map();
        const runTargets = new Map();
        for (const snapshot of snapshots) {
            for (const task of snapshot.tasks) {
                const targetDir = resolveTaskTargetDir(input.pilotHome, snapshot.dir, task, blockedTaskDirs);
                pushMapArray(finalTasks, targetDir, task);
            }
            for (const line of snapshot.invalidRunLines) {
                const bucket = getRunBucket(finalRuns, snapshot.dir);
                bucket.invalidLines.push(line);
            }
            for (const run of snapshot.runs) {
                const targetDir = resolveRunTargetDir(input.pilotHome, snapshot.dir, run, taskProjects, blockedTaskDirs);
                getRunBucket(finalRuns, targetDir).records.push(run);
                if (typeof run.runId === "string") {
                    const targets = runTargets.get(run.runId) ?? new Set();
                    targets.add(targetDir);
                    runTargets.set(run.runId, targets);
                }
            }
        }
        for (const snapshot of snapshots) {
            if (!finalTasks.has(snapshot.dir))
                finalTasks.set(snapshot.dir, []);
            if (!finalRuns.has(snapshot.dir)) {
                finalRuns.set(snapshot.dir, { records: [], invalidLines: [] });
            }
        }
        for (const [dir, tasks] of finalTasks) {
            finalTasks.set(dir, dedupeTasks(tasks, input.logger, dir));
        }
        for (const [dir, bucket] of finalRuns) {
            bucket.records = dedupeRuns(bucket.records);
        }
        await stageDestinationData(snapshots, finalTasks, finalRuns, input.logger);
        await migrateRunEvents(snapshots, runTargets, input.logger);
        await writeFinalSnapshots(snapshots, finalTasks, finalRuns);
        await writeFile(resolve(rootDir, "store-migration-v1.json"), `${JSON.stringify({ version: 1, completedAt: new Date().toISOString() }, null, 2)}\n`, "utf-8");
    });
}
async function readSnapshots(projectsDir) {
    let entries;
    try {
        entries = await readdir(projectsDir, { withFileTypes: true });
    }
    catch (error) {
        logCaughtError("src/cron/storage/CronStoreMigration.ts:112 readSnapshots", error, {}, { expected: error?.code === "ENOENT" });
        if (error.code === "ENOENT")
            return [];
        throw error;
    }
    const snapshots = [];
    for (const entry of entries) {
        if (!entry.isDirectory())
            continue;
        const dir = resolve(projectsDir, entry.name);
        snapshots.push({
            dir,
            ...(await readTasks(resolve(dir, "tasks.json"))),
            ...(await readRuns(resolve(dir, "run-history.jsonl"))),
        });
    }
    return snapshots;
}
async function readTasks(path) {
    try {
        const parsed = JSON.parse(await readFile(path, "utf-8"));
        if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.tasks)) {
            return { tasks: [], taskFileWritable: false };
        }
        return { tasks: parsed.tasks, taskFileWritable: true };
    }
    catch (error) {
        logCaughtError("src/cron/storage/CronStoreMigration.ts:138 readTasks", error, {}, { expected: error?.code === "ENOENT" });
        if (error.code === "ENOENT") {
            return { tasks: [], taskFileWritable: true };
        }
        return { tasks: [], taskFileWritable: false };
    }
}
async function readRuns(path) {
    let raw;
    try {
        raw = await readFile(path, "utf-8");
    }
    catch (error) {
        logCaughtError("src/cron/storage/CronStoreMigration.ts:150 readRuns", error, {}, { expected: error?.code === "ENOENT" });
        if (error.code === "ENOENT") {
            return { runs: [], invalidRunLines: [] };
        }
        throw error;
    }
    const runs = [];
    const invalidRunLines = [];
    for (const line of raw.split("\n")) {
        if (!line.trim())
            continue;
        try {
            const parsed = JSON.parse(line);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                runs.push(parsed);
            }
            else {
                invalidRunLines.push(line);
            }
        }
        catch (caughtError) {
            logCaughtError("src/cron/storage/CronStoreMigration.ts:167 readRuns", caughtError, {});
            invalidRunLines.push(line);
        }
    }
    return { runs, invalidRunLines };
}
function buildTaskProjectIndex(snapshots) {
    const index = new Map();
    for (const snapshot of snapshots) {
        for (const task of snapshot.tasks) {
            if (!isRecord(task) || typeof task.taskId !== "string")
                continue;
            const projectKey = normalizedProjectKey(task.projectKey);
            if (!projectKey)
                continue;
            const projects = index.get(task.taskId) ?? new Set();
            projects.add(projectKey);
            index.set(task.taskId, projects);
        }
    }
    return index;
}
function resolveTaskTargetDir(pilotHome, sourceDir, task, blockedTaskDirs) {
    if (!isRecord(task))
        return sourceDir;
    const projectKey = normalizedProjectKey(task.projectKey);
    const targetDir = projectKey
        ? resolveCronPaths({ pilotHome, projectKey }).projectDir
        : sourceDir;
    return blockedTaskDirs.has(targetDir) ? sourceDir : targetDir;
}
function resolveRunTargetDir(pilotHome, sourceDir, run, taskProjects, blockedTaskDirs) {
    const explicitProject = normalizedProjectKey(run.projectKey);
    if (explicitProject) {
        const targetDir = resolveCronPaths({ pilotHome, projectKey: explicitProject }).projectDir;
        return blockedTaskDirs.has(targetDir) ? sourceDir : targetDir;
    }
    if (typeof run.taskId !== "string")
        return sourceDir;
    const projects = taskProjects.get(run.taskId);
    if (projects?.size !== 1)
        return sourceDir;
    const targetDir = resolveCronPaths({ pilotHome, projectKey: [...projects][0] }).projectDir;
    return blockedTaskDirs.has(targetDir) ? sourceDir : targetDir;
}
async function stageDestinationData(snapshots, finalTasks, finalRuns, logger) {
    const originals = new Map(snapshots.map((snapshot) => [snapshot.dir, snapshot]));
    for (const [dir, tasks] of finalTasks) {
        const original = originals.get(dir);
        if (original && !original.taskFileWritable)
            continue;
        await writeTaskFile(dir, dedupeTasks([...(original?.tasks ?? []), ...tasks], logger, dir));
    }
    for (const [dir, bucket] of finalRuns) {
        const original = originals.get(dir);
        await writeRunFile(dir, {
            records: dedupeRuns([...(original?.runs ?? []), ...bucket.records]),
            invalidLines: [...new Set([
                    ...(original?.invalidRunLines ?? []),
                    ...bucket.invalidLines,
                ])],
        });
    }
}
async function writeFinalSnapshots(snapshots, finalTasks, finalRuns) {
    const originals = new Map(snapshots.map((snapshot) => [snapshot.dir, snapshot]));
    for (const [dir, tasks] of finalTasks) {
        const original = originals.get(dir);
        if (original && !original.taskFileWritable)
            continue;
        await writeTaskFile(dir, tasks);
    }
    for (const [dir, bucket] of finalRuns) {
        await writeRunFile(dir, bucket);
    }
}
async function writeTaskFile(dir, tasks) {
    await atomicWrite(resolve(dir, "tasks.json"), `${JSON.stringify({ schemaVersion: 1, tasks }, null, 2)}\n`);
}
async function writeRunFile(dir, bucket) {
    const lines = [
        ...bucket.records.map((record) => JSON.stringify(record)),
        ...bucket.invalidLines,
    ];
    await atomicWrite(resolve(dir, "run-history.jsonl"), lines.length ? `${lines.join("\n")}\n` : "");
}
async function migrateRunEvents(snapshots, runTargets, logger) {
    for (const snapshot of snapshots) {
        for (const run of snapshot.runs) {
            if (typeof run.runId !== "string")
                continue;
            const targets = runTargets.get(run.runId);
            if (!targets || targets.size !== 1)
                continue;
            const targetDir = [...targets][0];
            if (targetDir === snapshot.dir)
                continue;
            const sourcePath = cronRunEventsPath(pathsForDir(snapshot.dir), run.runId);
            const targetPath = cronRunEventsPath(pathsForDir(targetDir), run.runId);
            let sourceRaw;
            try {
                sourceRaw = await readFile(sourcePath, "utf-8");
            }
            catch (error) {
                logCaughtError("src/cron/storage/CronStoreMigration.ts:300 migrateRunEvents", error, {}, { expected: error?.code === "ENOENT", logger: logger });
                if (error.code === "ENOENT")
                    continue;
                throw error;
            }
            let targetRaw = "";
            try {
                targetRaw = await readFile(targetPath, "utf-8");
            }
            catch (error) {
                logCaughtError("src/cron/storage/CronStoreMigration.ts:307 migrateRunEvents", error, {}, { expected: error?.code === "ENOENT", logger: logger });
                if (error.code !== "ENOENT")
                    throw error;
            }
            const merged = mergeJsonLines(targetRaw, sourceRaw);
            await atomicWrite(targetPath, merged);
            await unlink(sourcePath).catch((error) => {
                logCaughtError("src/cron/storage/CronStoreMigration.ts:312 migrateRunEvents", error, {}, { logger: logger });
                if (error.code !== "ENOENT") {
                }
            });
        }
    }
}
function pathsForDir(projectDir) {
    return {
        pilotHome: "",
        projectKey: "",
        projectId: "",
        rootDir: resolve(projectDir, "..", ".."),
        projectDir,
        tasksFile: resolve(projectDir, "tasks.json"),
        runsDir: resolve(projectDir, "runs"),
        runHistoryFile: resolve(projectDir, "run-history.jsonl"),
    };
}
function dedupeTasks(tasks, logger, projectDir) {
    const anonymous = [];
    const byId = new Map();
    for (const task of tasks) {
        if (!isRecord(task) || typeof task.taskId !== "string") {
            anonymous.push(task);
            continue;
        }
        const current = byId.get(task.taskId);
        if (!current || compareUpdatedAt(task, current) >= 0) {
            if (current) {
                logger?.warn("cron migration resolved duplicate task", {
                    taskId: task.taskId,
                    projectDir,
                });
            }
            byId.set(task.taskId, task);
        }
    }
    return [...byId.values(), ...anonymous];
}
function dedupeRuns(runs) {
    const anonymous = [];
    const byId = new Map();
    for (const run of runs) {
        if (typeof run.runId !== "string") {
            anonymous.push(run);
            continue;
        }
        const current = byId.get(run.runId);
        if (!current || compareRun(run, current) >= 0) {
            byId.set(run.runId, run);
        }
    }
    return [...byId.values(), ...anonymous].sort((left, right) => String(left.startedAt ?? "").localeCompare(String(right.startedAt ?? "")));
}
function compareUpdatedAt(left, right) {
    const rightRecord = isRecord(right) ? right : {};
    return String(left.updatedAt ?? "").localeCompare(String(rightRecord.updatedAt ?? ""));
}
function compareRun(left, right) {
    const leftTerminal = typeof left.finishedAt === "string" ? 1 : 0;
    const rightTerminal = typeof right.finishedAt === "string" ? 1 : 0;
    if (leftTerminal !== rightTerminal)
        return leftTerminal - rightTerminal;
    return String(left.finishedAt ?? left.startedAt ?? "")
        .localeCompare(String(right.finishedAt ?? right.startedAt ?? ""));
}
function mergeJsonLines(left, right) {
    const lines = new Set(`${left}\n${right}`.split("\n").filter((line) => line.trim().length > 0));
    return lines.size ? `${[...lines].join("\n")}\n` : "";
}
async function atomicWrite(path, content) {
    await mkdir(dirname(path), { recursive: true });
    const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tempPath, content, "utf-8");
    try {
        await rename(tempPath, path);
    }
    catch (error) {
        logCaughtError("src/cron/storage/CronStoreMigration.ts:406 atomicWrite", error, {});
        const code = error.code;
        if (code === "EPERM" || code === "EACCES") {
            await copyFile(tempPath, path);
            await unlink(tempPath).catch((caughtError) => { logCaughtError("src/cron/storage/CronStoreMigration.ts:410 atomicWrite", caughtError, {}); return undefined; });
            return;
        }
        throw error;
    }
}
function normalizedProjectKey(value) {
    return typeof value === "string" && value.trim() ? resolve(value) : undefined;
}
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function pushMapArray(map, key, value) {
    const values = map.get(key) ?? [];
    values.push(value);
    map.set(key, values);
}
function getRunBucket(map, key) {
    const bucket = map.get(key) ?? { records: [], invalidLines: [] };
    map.set(key, bucket);
    return bucket;
}
