import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, closeSync, createReadStream, createWriteStream, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, } from "node:fs";
import { lstat, mkdir, readlink, readdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isDeepStrictEqual } from "node:util";
import { logCatch } from "../telemetry/catchLog.js";
export function resolveInvocationStorageConfig(env = process.env) {
    const root = env.PILOTDECK_STORAGE_ROOT?.trim();
    if (!root)
        return undefined;
    return {
        root: resolve(root),
        snapshotRoot: env.PILOTDECK_SNAPSHOT_ROOT?.trim() || resolve(root),
        database: {
            url: env.PILOTDECK_DATABASE_URL?.trim() || undefined,
            schema: env.PILOTDECK_DATABASE_SCHEMA?.trim() || undefined,
            table: env.PILOTDECK_DATABASE_TABLE?.trim() || undefined,
        },
        storageConfigVersion: env.PILOTDECK_STORAGE_CONFIG_VERSION?.trim() || "env",
        objectPrefix: env.PILOTDECK_OBJECT_PREFIX?.trim() || undefined,
    };
}
export class JsonlInvocationLogSink {
    config;
    writeTail = Promise.resolve();
    constructor(config) {
        this.config = config;
    }
    stage(record) {
        const stable = JSON.parse(JSON.stringify(record));
        const path = this.pathFor(stable);
        withInvocationJournalLock(path, () => {
            if (readInvocationTerminals(path).has(stable.requestLogId)) {
                throw invocationSinkError("INVOCATION_ALREADY_TERMINAL", "A terminal invocation cannot be staged again.");
            }
            const stagedPath = invocationPendingPath(path, stable.requestLogId);
            const pending = readInvocationJson(stagedPath);
            if (pending !== undefined) {
                assertInvocationEqual(pending, stable);
                return;
            }
            this.writePending(path, stable);
        });
    }
    writePending(path, record) {
        const pendingDir = join(dirname(path), ".pending");
        mkdirSync(pendingDir, { recursive: true });
        const stagedPath = join(pendingDir, `${safePart(record.requestLogId)}.json`);
        const temporaryPath = `${stagedPath}.tmp-${randomUUID()}`;
        let fileDescriptor;
        try {
            fileDescriptor = openSync(temporaryPath, "wx");
            writeFileSync(fileDescriptor, JSON.stringify(record), "utf8");
            fsyncSync(fileDescriptor);
            const completedDescriptor = fileDescriptor;
            fileDescriptor = undefined;
            closeSync(completedDescriptor);
            renameSync(temporaryPath, stagedPath);
            if (process.platform !== "win32") {
                const directoryDescriptor = openSync(pendingDir, "r");
                try {
                    fsyncSync(directoryDescriptor);
                }
                finally {
                    closeSync(directoryDescriptor);
                }
            }
        }
        catch (error) {
            logCatch("error", "invocation_storage.stage", error);
            if (fileDescriptor !== undefined)
                closeSync(fileDescriptor);
            try {
                unlinkSync(temporaryPath);
            }
            catch (error) {
                logCatch("debug", "invocation_storage.stage.cleanup", error);
                // The temporary file may not have been created or may already be renamed.
            }
            throw error;
        }
    }
    async append(record) {
        const stable = JSON.parse(JSON.stringify(record));
        return this.enqueue(async () => {
            const path = this.pathFor(stable);
            withInvocationJournalLock(path, () => {
                const terminal = readInvocationTerminals(path).get(stable.requestLogId);
                const pendingPath = invocationPendingPath(path, stable.requestLogId);
                const pending = readInvocationJson(pendingPath);
                if (terminal !== undefined)
                    assertInvocationEqual(terminal, stable);
                if (pending !== undefined)
                    assertInvocationEqual(invocationRequestFields(pending), invocationRequestFields(stable));
                if (terminal === undefined)
                    appendFileSync(path, `${JSON.stringify(stable)}\n`, "utf8");
                try {
                    unlinkSync(pendingPath);
                }
                catch (error) {
                    logCatch("warn", "invocation_storage.append.pending_cleanup", error);
                    if (error.code !== "ENOENT")
                        throw error;
                }
            });
        });
    }
    enqueue(operation) {
        const next = this.writeTail.then(operation);
        this.writeTail = next.catch((error) => {
            logCatch("debug", "invocation_storage.write_tail", error);
            return undefined;
        });
        return next;
    }
    pathFor(record) {
        return invocationLogPath(this.config, record.workspaceId, record.sessionId);
    }
}
function invocationPendingPath(path, requestLogId) {
    return join(dirname(path), ".pending", `${safePart(requestLogId)}.json`);
}
function invocationSinkError(code, message) {
    return Object.assign(new Error(message), { code });
}
function assertInvocationEqual(left, right) {
    if (!isDeepStrictEqual(left, right)) {
        throw invocationSinkError("INVOCATION_CONFLICT", "Invocation identity already has different persisted content.");
    }
}
function readInvocationJson(path) {
    let raw;
    try {
        raw = readFileSync(path, "utf8");
    }
    catch (error) {
        logCatch("debug", "invocation_storage.read_json", error);
        if (error.code === "ENOENT")
            return undefined;
        throw error;
    }
    return parseInvocationJson(raw);
}
function parseInvocationJson(raw) {
    let value;
    try {
        value = JSON.parse(raw);
    }
    catch (error) {
        logCatch("error", "invocation_storage.parse_json", error);
        throw invocationSinkError("INVOCATION_JOURNAL_INVALID", "Invocation journal contains invalid JSON.");
    }
    if (!value || typeof value !== "object" || Array.isArray(value)
        || !("requestLogId" in value) || typeof value.requestLogId !== "string" || !value.requestLogId) {
        throw invocationSinkError("INVOCATION_JOURNAL_INVALID", "Invocation journal contains an invalid identity.");
    }
    return value;
}
function readInvocationTerminals(path) {
    let raw;
    try {
        raw = readFileSync(path, "utf8");
    }
    catch (error) {
        logCatch("debug", "invocation_storage.read_terminals", error);
        if (error.code === "ENOENT")
            return new Map();
        throw error;
    }
    if (raw && !raw.endsWith("\n")) {
        throw invocationSinkError("INVOCATION_JOURNAL_INVALID", "Invocation journal has an unconfirmed tail.");
    }
    const records = new Map();
    for (const line of raw.split("\n").slice(0, -1)) {
        const record = parseInvocationJson(line);
        const id = record.requestLogId;
        const previous = records.get(id);
        if (previous !== undefined)
            assertInvocationEqual(previous, record);
        records.set(id, record);
    }
    return records;
}
function invocationRequestFields(record) {
    const fields = { ...record };
    for (const key of ["responseBody", "responseBytes", "httpStatus", "outcome", "responseComplete", "completedAt", "retryReason"]) {
        delete fields[key];
    }
    return fields;
}
function withInvocationJournalLock(path, action) {
    mkdirSync(dirname(path), { recursive: true });
    const lockPath = `${path}.lock`;
    let descriptor;
    try {
        descriptor = openSync(lockPath, "wx");
    }
    catch (error) {
        logCatch("warn", "invocation_storage.lock.acquire", error);
        if (error.code === "EEXIST") {
            throw invocationSinkError("INVOCATION_JOURNAL_BUSY", "Invocation journal is busy; its owner must release the lock.");
        }
        throw error;
    }
    const failures = [];
    try {
        action();
    }
    catch (error) {
        logCatch("error", "invocation_storage.lock.action", error);
        failures.push(error);
    }
    try {
        closeSync(descriptor);
    }
    catch (error) {
        logCatch("error", "invocation_storage.lock.close", error);
        failures.push(error);
    }
    try {
        unlinkSync(lockPath);
    }
    catch (error) {
        logCatch("error", "invocation_storage.lock.cleanup", error);
        failures.push(error);
    }
    if (failures.length === 1)
        throw failures[0];
    if (failures.length > 1)
        throw new AggregateError(failures, "Invocation journal operation and lock cleanup failed.");
}
export function invocationLogPath(config, workspaceId, sessionId) {
    return join(config.root, "workspaces", safePart(workspaceId), "sessions", safePart(sessionId), "llm", "invocations.jsonl");
}
export class ContentAddressedWorkspaceSnapshotRecorder {
    config;
    completed = new Map();
    inFlight = new Map();
    constructor(config) {
        this.config = config;
    }
    capturePreUser(input) {
        return this.capture(input, "pre_user", "captured");
    }
    capturePostAgent(input) {
        return this.capture(input, "post_agent", input.failureKind === "interrupted" ? "aborted" : "failed");
    }
    async capture(input, phase, roundStatus) {
        const key = `${input.workspaceId}\0${input.sessionId}\0${input.turnId}\0${phase}`;
        const prior = this.completed.get(key);
        if (prior)
            return prior;
        const active = this.inFlight.get(key);
        if (active)
            return active;
        const operation = this.captureOnce(input, phase, roundStatus);
        this.inFlight.set(key, operation);
        try {
            return await operation;
        }
        finally {
            this.inFlight.delete(key);
        }
    }
    async captureOnce(input, phase, roundStatus) {
        const key = `${input.workspaceId}\0${input.sessionId}\0${input.turnId}\0${phase}`;
        const snapshotId = randomUUID();
        const snapshotRoot = resolve(this.config.snapshotRoot ?? this.config.root);
        const partition = join(snapshotRoot, "workspaces", safePart(input.workspaceId), "sessions", safePart(input.sessionId), "snapshots", snapshotId);
        const temp = join(partition, ".tmp");
        const manifestPath = join(partition, "manifest.json");
        const abnormal = phase === "post_agent";
        try {
            await mkdir(join(snapshotRoot, "objects", "md5"), { recursive: true });
            await mkdir(temp, { recursive: true });
            if (input.workspaceStable === false) {
                throw new Error("Workspace did not finish unwinding before snapshot capture");
            }
            const entries = await this.scanWorkspace(resolve(input.workspaceDir), snapshotRoot);
            const manifest = {
                snapshotId,
                workspaceId: input.workspaceId,
                sessionId: input.sessionId,
                turnId: input.turnId,
                runId: input.runId,
                roundNumber: input.roundNumber,
                phase,
                abnormal,
                roundStatus,
                failureKind: input.failureKind,
                failureReason: input.failureReason,
                storageConfigVersion: this.config.storageConfigVersion,
                entries,
                createdAt: new Date().toISOString(),
            };
            const temporaryManifest = join(temp, "manifest.json");
            await writeFile(temporaryManifest, JSON.stringify(manifest, null, 2), "utf8");
            await rename(temporaryManifest, manifestPath);
            await writeFile(join(partition, "_COMMITTED"), "", "utf8");
            await rm(temp, { recursive: true, force: true });
            const result = {
                snapshotId,
                phase,
                state: "committed",
                abnormal,
                roundStatus,
                failureKind: input.failureKind,
                failureReason: input.failureReason,
                manifestPath,
            };
            this.completed.set(key, result);
            return result;
        }
        catch (error) {
            logCatch("warn", "invocation_storage.snapshot.commit", error);
            const message = error instanceof Error ? error.message : String(error);
            await unlink(manifestPath).catch((cleanupError) => {
                logCatch("debug", "invocation_storage.snapshot.commit.manifest_cleanup", cleanupError);
                return undefined;
            });
            await unlink(join(partition, "_COMMITTED")).catch((cleanupError) => {
                logCatch("debug", "invocation_storage.snapshot.commit.marker_cleanup", cleanupError);
                return undefined;
            });
            const failureMarkerPath = await this.writeFailureMarker(partition, {
                snapshotId,
                workspaceId: input.workspaceId,
                sessionId: input.sessionId,
                turnId: input.turnId,
                runId: input.runId,
                phase,
                abnormal,
                roundStatus,
                failureKind: input.failureKind,
                failureReason: input.failureReason,
                state: "failed",
                error: message,
                createdAt: new Date().toISOString(),
            });
            const result = {
                snapshotId,
                phase,
                state: "failed",
                abnormal,
                roundStatus,
                failureKind: input.failureKind,
                failureReason: input.failureReason,
                failureMarkerPath,
                error: message,
            };
            this.completed.set(key, result);
            return result;
        }
    }
    async writeFailureMarker(partition, marker) {
        const markerPath = join(partition, "_FAILED.json");
        const temporary = join(partition, `.failed-${randomUUID()}.tmp`);
        try {
            await mkdir(partition, { recursive: true });
            await writeFile(temporary, JSON.stringify(marker, null, 2), "utf8");
            await rename(temporary, markerPath);
            return markerPath;
        }
        catch (error) {
            logCatch("warn", "invocation_storage.snapshot.failure_marker", error);
            await unlink(temporary).catch((cleanupError) => {
                logCatch("debug", "invocation_storage.snapshot.failure_marker.cleanup", cleanupError);
                return undefined;
            });
            return undefined;
        }
    }
    async scanWorkspace(workspaceDir, snapshotRoot) {
        const entries = [];
        const visit = async (directory) => {
            for (const name of await readdir(directory)) {
                const absolute = join(directory, name);
                const relativePath = relative(workspaceDir, absolute).split(sep).join("/");
                const info = await lstat(absolute);
                if (info.isSymbolicLink()) {
                    const target = await readlink(absolute);
                    entries.push({ path: relativePath, entryType: "symlink", size: 0, linkTarget: target });
                    continue;
                }
                if (info.isDirectory()) {
                    await visit(absolute);
                    continue;
                }
                if (!info.isFile())
                    continue;
                const stored = await storeContentAddressedFile(absolute, snapshotRoot);
                entries.push({
                    path: relativePath,
                    entryType: "file",
                    size: stored.size,
                    md5: stored.digest,
                    objectKey: stored.objectKey,
                });
            }
        };
        await visit(workspaceDir);
        return entries;
    }
}
async function storeContentAddressedFile(sourcePath, snapshotRoot) {
    const objectRoot = join(snapshotRoot, "objects", "md5");
    await mkdir(objectRoot, { recursive: true });
    const temporary = join(objectRoot, `.tmp-${randomUUID()}`);
    const hash = createHash("md5");
    let size = 0;
    const hashingStream = new Transform({
        transform(chunk, _encoding, callback) {
            hash.update(chunk);
            size += chunk.length;
            callback(null, chunk);
        },
    });
    try {
        await pipeline(createReadStream(sourcePath), hashingStream, createWriteStream(temporary, { flags: "wx" }));
        const digest = hash.digest("hex");
        const objectKey = `objects/md5/${digest.slice(0, 2)}/${digest.slice(2, 4)}/${digest}`;
        const objectPath = join(snapshotRoot, objectKey);
        await mkdir(dirname(objectPath), { recursive: true });
        try {
            const existing = await lstat(objectPath);
            if (!existing.isFile() || existing.size !== size || await md5File(objectPath) !== digest) {
                throw new Error(`Snapshot object verification failed: ${objectKey}`);
            }
            await unlink(temporary);
        }
        catch (error) {
            if (isMissingFileError(error)) {
                logCatch("debug", "invocation_storage.snapshot.object.missing_fallback", error);
                try {
                    await rename(temporary, objectPath);
                }
                catch (renameError) {
                    logCatch("debug", "invocation_storage.snapshot.object.rename", renameError);
                    try {
                        const raced = await lstat(objectPath);
                        if (!raced.isFile() || raced.size !== size || await md5File(objectPath) !== digest) {
                            throw renameError;
                        }
                        await unlink(temporary);
                    }
                    catch (verificationError) {
                        logCatch("warn", "invocation_storage.snapshot.object.verify_race", verificationError);
                        throw isMissingFileError(verificationError) ? renameError : verificationError;
                    }
                }
            }
            else {
                logCatch("warn", "invocation_storage.snapshot.object.existing", error);
                throw error;
            }
        }
        return { digest, size, objectKey };
    }
    catch (error) {
        logCatch("error", "invocation_storage.snapshot.object", error);
        await unlink(temporary).catch((cleanupError) => {
            logCatch("warn", "invocation_storage.snapshot.object.cleanup", cleanupError);
            return undefined;
        });
        throw error;
    }
}
async function md5File(path) {
    const hash = createHash("md5");
    for await (const chunk of createReadStream(path))
        hash.update(chunk);
    return hash.digest("hex");
}
function isMissingFileError(error) {
    return typeof error === "object" && error !== null && "code" in error
        && error.code === "ENOENT";
}
function safePart(value) {
    const raw = value.trim();
    if (!raw || raw.includes("\0") || raw.split(/[\\/]/).some((segment) => segment === "." || segment === "..")) {
        throw new Error("Invalid storage identity");
    }
    const part = raw.replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/^-+|-+$/g, "");
    if (!part || part === "." || part === "..")
        throw new Error("Invalid storage identity");
    return part;
}
