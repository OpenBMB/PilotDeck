import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
export const BACKGROUND_TASK_SNAPSHOT_VERSION = 1;
export class BackgroundTaskSnapshotRecoveryError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = "BackgroundTaskSnapshotRecoveryError";
    }
}
/**
 * Node provider for a compact project-level snapshot. Loading is synchronous
 * because project runtime composition is synchronous; writes are serialized
 * and atomically replaced so a restart observes either the previous complete
 * snapshot or the next complete snapshot.
 */
export class JsonFileBackgroundTaskSnapshotStore {
    filePath;
    entries = new Map();
    writeTail = Promise.resolve();
    latestWrite = this.writeTail;
    constructor(options) {
        this.filePath = resolve(options.filePath);
        for (const entry of loadSnapshotFile(this.filePath)?.tasks ?? []) {
            this.entries.set(entry.task.taskId, entry);
        }
    }
    load() {
        return [...this.entries.values()].map(cloneSnapshot);
    }
    /** Read the physically published file without waiting for admitted writes. */
    readPublished() {
        return loadSnapshotFile(this.filePath);
    }
    write(snapshot) {
        const stable = validateSnapshot(cloneSnapshot(snapshot));
        this.entries.set(stable.task.taskId, stable);
        const write = this.writeTail.then(() => this.writeCurrent());
        this.latestWrite = write;
        // A failed write must reject its caller, but later attempts still need a
        // chance to persist a newly settled task.
        this.writeTail = write.catch((caughtError) => { logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:72 JsonFileBackgroundTaskSnapshotStore.write", caughtError, {}); return undefined; });
        return write;
    }
    async flush() {
        // Queue recovery must not turn the latest publication refusal into success.
        await this.latestWrite;
    }
    async writeCurrent() {
        const payload = JSON.stringify({
            version: BACKGROUND_TASK_SNAPSHOT_VERSION,
            snapshotId: randomUUID(),
            tasks: [...this.entries.values()],
        });
        const temporaryPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
        await mkdir(dirname(this.filePath), { recursive: true });
        await writeFile(temporaryPath, payload, "utf8");
        await rename(temporaryPath, this.filePath);
    }
}
function loadSnapshotFile(filePath) {
    let text;
    try {
        text = readFileSync(filePath, "utf8");
    }
    catch (error) {
        logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:96 loadSnapshotFile", error, {}, { expected: isMissingFile(error) });
        if (isMissingFile(error))
            return undefined;
        throw new BackgroundTaskSnapshotRecoveryError(`Could not read background task snapshot ${filePath}.`, { cause: error });
    }
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (error) {
        logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:107 loadSnapshotFile", error, {});
        throw new BackgroundTaskSnapshotRecoveryError(`Background task snapshot ${filePath} is not valid JSON; recovery is required.`, { cause: error });
    }
    if (!isRecord(value) || value.version !== BACKGROUND_TASK_SNAPSHOT_VERSION || !Array.isArray(value.tasks)) {
        throw new BackgroundTaskSnapshotRecoveryError(`Background task snapshot ${filePath} has an unsupported schema; recovery is required.`);
    }
    if (value.snapshotId !== undefined && (typeof value.snapshotId !== "string" || !value.snapshotId.trim())) {
        throw new BackgroundTaskSnapshotRecoveryError(`Background task snapshot ${filePath} has an invalid snapshotId; recovery is required.`);
    }
    const seen = new Set();
    const tasks = value.tasks.map((entry, index) => {
        let snapshot;
        try {
            snapshot = validateSnapshot(entry);
        }
        catch (error) {
            logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:124 loadSnapshotFile", error, {});
            throw new BackgroundTaskSnapshotRecoveryError(`Background task snapshot ${filePath} has an invalid task at index ${index}; recovery is required.`, { cause: error });
        }
        if (seen.has(snapshot.task.taskId)) {
            throw new BackgroundTaskSnapshotRecoveryError(`Background task snapshot ${filePath} repeats taskId ${JSON.stringify(snapshot.task.taskId)}; recovery is required.`);
        }
        seen.add(snapshot.task.taskId);
        return snapshot;
    });
    return {
        version: BACKGROUND_TASK_SNAPSHOT_VERSION,
        ...(value.snapshotId === undefined ? {} : { snapshotId: value.snapshotId }),
        tasks,
    };
}
function validateSnapshot(value) {
    if (!isRecord(value) || !isRecord(value.task) || !isRecord(value.output)) {
        throw new TypeError("Background task snapshot must contain task and output objects.");
    }
    const task = value.task;
    const output = value.output;
    assertNonEmptyString(task.taskId, "task.taskId");
    if (task.type !== "local_bash")
        throw new TypeError("task.type must be local_bash.");
    if (task.kind !== "bash" && task.kind !== "monitor")
        throw new TypeError("task.kind is invalid.");
    assertNonEmptyString(task.command, "task.command");
    assertNonEmptyString(task.cwd, "task.cwd");
    if (!isTaskStatus(task.status))
        throw new TypeError("task.status is invalid.");
    assertBoolean(task.completionStatusSentInAttachment, "task.completionStatusSentInAttachment");
    assertNonNegativeSafeInteger(task.lastReportedTotalLines, "task.lastReportedTotalLines");
    assertBoolean(task.isBackgrounded, "task.isBackgrounded");
    assertBoolean(task.interrupted, "task.interrupted");
    assertIsoDate(task.startedAt, "task.startedAt");
    if (task.endedAt !== undefined)
        assertIsoDate(task.endedAt, "task.endedAt");
    if (task.agentId !== undefined)
        assertString(task.agentId, "task.agentId");
    if (task.sessionId !== undefined)
        assertString(task.sessionId, "task.sessionId");
    if (task.pid !== undefined)
        assertNonNegativeSafeInteger(task.pid, "task.pid");
    if (task.exitCode !== undefined && task.exitCode !== null)
        assertSafeInteger(task.exitCode, "task.exitCode");
    assertNonNegativeSafeInteger(task.outputBytes, "task.outputBytes");
    assertNonNegativeSafeInteger(output.totalBytes, "output.totalBytes");
    assertBoolean(output.persisted, "output.persisted");
    if (output.confirmedBytes !== undefined) {
        assertNonNegativeSafeInteger(output.confirmedBytes, "output.confirmedBytes");
        if (output.confirmedBytes > output.totalBytes || (!output.persisted && output.confirmedBytes > 0)) {
            throw new TypeError("output.confirmedBytes must fit the configured output byte range.");
        }
    }
    if (task.outputBytes !== output.totalBytes) {
        throw new TypeError("task.outputBytes must equal output.totalBytes.");
    }
    if (output.totalBytes > 0 && !output.persisted) {
        throw new TypeError("non-empty task output must have durable output storage.");
    }
    return value;
}
function cloneSnapshot(snapshot) {
    return structuredClone(snapshot);
}
function isTaskStatus(value) {
    return value === "pending"
        || value === "running"
        || value === "completed"
        || value === "failed"
        || value === "cancelled"
        || value === "unknown";
}
function assertString(value, name) {
    if (typeof value !== "string")
        throw new TypeError(`${name} must be a string.`);
}
function assertNonEmptyString(value, name) {
    assertString(value, name);
    if (!value)
        throw new TypeError(`${name} must be non-empty.`);
}
function assertBoolean(value, name) {
    if (typeof value !== "boolean")
        throw new TypeError(`${name} must be a boolean.`);
}
function assertSafeInteger(value, name) {
    if (!Number.isSafeInteger(value))
        throw new TypeError(`${name} must be a safe integer.`);
}
function assertNonNegativeSafeInteger(value, name) {
    assertSafeInteger(value, name);
    if (value < 0)
        throw new TypeError(`${name} must be non-negative.`);
}
function assertIsoDate(value, name) {
    assertNonEmptyString(value, name);
    if (Number.isNaN(Date.parse(value)))
        throw new TypeError(`${name} must be an ISO date string.`);
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isMissingFile(error) {
    return typeof error === "object"
        && error !== null
        && "code" in error
        && error.code === "ENOENT";
}
