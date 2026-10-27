import { logCaughtError } from "../../composition/catchLogging.js";
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
export class RunRegistryError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "RunRegistryError";
    }
}
const FILE_LOCK_TIMEOUT_MS = 30_000;
const FILE_LOCK_STALE_MS = 60_000;
function validCompletion(event) {
    if (Object.prototype.hasOwnProperty.call(event, "resultType")
        && !["success", "error", "aborted", "max_turns"].includes(event.resultType))
        return false;
    if (!Object.prototype.hasOwnProperty.call(event, "errors"))
        return true;
    return Array.isArray(event.errors) && event.errors.every(error => error !== null && typeof error === "object"
        && typeof error.code === "string" && typeof error.message === "string"
        && (error.userHint === undefined || typeof error.userHint === "string"));
}
/**
 * Durable registry backed by an atomically replaced snapshot.
 *
 * The lock and reload on every mutation are intentional: a Gateway restart or
 * a deployment handoff can briefly involve two processes sharing the same
 * persistent volume. In-memory serialization alone would let their snapshots
 * overwrite one another.
 */
export class FileRunRegistry {
    path;
    records = new Map();
    eventMap = new Map();
    ready;
    mutationChain = Promise.resolve();
    lockPath;
    constructor(path) {
        this.path = path;
        this.lockPath = `${path}.lock`;
        // Recovery is part of the registry readiness contract. Callers must not
        // observe an accepted/running record before startup has fenced it as
        // interrupted after a Gateway restart.
        this.ready = this.initialize();
    }
    key(input) {
        return `${input.projectKey ?? ""}\0${input.sessionKey}\0${input.runId}`;
    }
    ownerIsAlive(ownerPid) {
        if (!Number.isInteger(ownerPid) || ownerPid === undefined || ownerPid <= 0)
            return false;
        try {
            process.kill(ownerPid, 0);
            return true;
        }
        catch (error) {
            logCaughtError("gateway/run/RunRegistry.FileRunRegistry.ownerIsAlive:78", error, () => error?.code === "ENOENT" || error?.code === "ESRCH" ? "debug" : "warn", {});
            return error.code !== "ESRCH";
        }
    }
    async snapshotExists() {
        try {
            await stat(this.path);
            return true;
        }
        catch (error) {
            logCaughtError("gateway/run/RunRegistry.FileRunRegistry.snapshotExists:87", error, () => error?.code === "ENOENT" || error?.code === "ESRCH" ? "debug" : "warn", {});
            if (error.code === "ENOENT")
                return false;
            throw error;
        }
    }
    async refreshFromDisk() {
        try {
            const snapshot = JSON.parse(await readFile(this.path, "utf8"));
            if (snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.records) || !snapshot.events) {
                throw new Error("invalid run registry snapshot");
            }
            this.records.clear();
            this.eventMap.clear();
            for (const record of snapshot.records)
                this.records.set(this.key(record), record);
            for (const [key, events] of Object.entries(snapshot.events))
                this.eventMap.set(key, events);
        }
        catch (error) {
            logCaughtError("gateway/run/RunRegistry.FileRunRegistry.refreshFromDisk:103", error, () => error?.code === "ENOENT" || error?.code === "EEXIST" ? "debug" : "warn", {});
            if (error.code !== "ENOENT")
                throw error;
            this.records.clear();
            this.eventMap.clear();
        }
    }
    async acquireFileLock() {
        await mkdir(dirname(this.path), { recursive: true });
        const deadline = Date.now() + FILE_LOCK_TIMEOUT_MS;
        while (true) {
            try {
                const handle = await open(this.lockPath, "wx");
                await handle.writeFile(JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }), "utf8");
                return handle;
            }
            catch (error) {
                logCaughtError("gateway/run/RunRegistry.FileRunRegistry.acquireFileLock:118", error, () => error?.code === "EEXIST" ? "debug" : "warn", {});
                if (error.code !== "EEXIST")
                    throw error;
                try {
                    const lockStat = await stat(this.lockPath);
                    if (Date.now() - lockStat.mtimeMs > FILE_LOCK_STALE_MS) {
                        const lockContents = await readFile(this.lockPath, "utf8").catch((caughtError) => { logCaughtError("gateway/run/RunRegistry.FileRunRegistry.acquireFileLock.lockContents:123", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return ""; });
                        const ownerPid = Number.parseInt(/"pid"\s*:\s*(\d+)/u.exec(lockContents)?.[1] ?? "", 10);
                        let ownerAlive = false;
                        if (Number.isInteger(ownerPid) && ownerPid > 0) {
                            try {
                                process.kill(ownerPid, 0);
                                ownerAlive = true;
                            }
                            catch (probeError) {
                                logCaughtError("gateway/run/RunRegistry.FileRunRegistry.acquireFileLock:130", probeError, () => probeError?.code === "ENOENT" || probeError?.code === "ESRCH" ? "debug" : "warn", {});
                                ownerAlive = probeError.code !== "ESRCH";
                            }
                        }
                        if (!ownerAlive) {
                            await unlink(this.lockPath).catch((caughtError) => { logCaughtError("gateway/run/RunRegistry.FileRunRegistry.acquireFileLock:135", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
                            continue;
                        }
                    }
                }
                catch (statError) {
                    logCaughtError("gateway/run/RunRegistry.FileRunRegistry.acquireFileLock:139", statError, () => statError?.code === "ENOENT" || statError?.code === "ESRCH" ? "debug" : "warn", {});
                    if (statError.code !== "ENOENT")
                        throw statError;
                }
                if (Date.now() >= deadline)
                    throw new Error(`Timed out acquiring run registry lock: ${this.lockPath}`);
                await new Promise((resolve) => setTimeout(resolve, 5));
            }
        }
    }
    async withFileLock(operation) {
        const handle = await this.acquireFileLock();
        try {
            return await operation();
        }
        finally {
            await handle.close().catch((caughtError) => { logCaughtError("gateway/run/RunRegistry.FileRunRegistry.withFileLock:153", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
            await unlink(this.lockPath).catch((caughtError) => { logCaughtError("gateway/run/RunRegistry.FileRunRegistry.withFileLock:154", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
        }
    }
    async initialize() {
        // A fresh Gateway has no registry file yet. Avoid creating its parent
        // directory during fire-and-forget startup recovery; test and deployment
        // teardown may remove an unused temporary home immediately after boot.
        if (!(await this.snapshotExists()))
            return;
        try {
            await this.withFileLock(async () => {
                await this.refreshFromDisk();
                let changed = false;
                for (const record of this.records.values()) {
                    if (record.state !== "accepted" && record.state !== "running")
                        continue;
                    if (this.ownerIsAlive(record.ownerPid))
                        continue;
                    record.state = "interrupted";
                    record.revision += 1;
                    record.updatedAt = new Date().toISOString();
                    changed = true;
                }
                if (changed)
                    await this.persist();
            });
        }
        catch (error) {
            logCaughtError("gateway/run/RunRegistry.FileRunRegistry.initialize:177", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            const code = error.code;
            if (code === "ENOENT" || code === "EINVAL")
                return;
            throw error;
        }
    }
    async persist() {
        const snapshot = {
            schemaVersion: 1,
            records: [...this.records.values()],
            events: Object.fromEntries(this.eventMap.entries()),
        };
        await mkdir(dirname(this.path), { recursive: true });
        const temporary = `${this.path}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
        await writeFile(temporary, JSON.stringify(snapshot), "utf8");
        await rename(temporary, this.path);
    }
    async mutate(operation) {
        const previous = this.mutationChain;
        let release;
        this.mutationChain = new Promise((resolve) => { release = resolve; });
        await previous;
        try {
            return await this.withFileLock(async () => {
                await this.refreshFromDisk();
                return operation();
            });
        }
        finally {
            release();
        }
    }
    async accept(input) {
        await this.ready;
        return this.mutate(async () => {
            const key = this.key(input);
            const existing = this.records.get(key);
            if (existing) {
                if (existing.requestMaterial !== input.requestMaterial)
                    throw new RunRegistryError("conflict", `Run ${input.runId} already exists with different request material.`);
                return { record: structuredClone(existing), duplicate: true };
            }
            const now = new Date().toISOString();
            const record = {
                ...input,
                ownerPid: process.pid,
                state: "accepted",
                revision: 1,
                lastSeq: 0,
                acceptedAt: now,
                updatedAt: now,
            };
            this.records.set(key, record);
            await this.persist();
            return { record: structuredClone(record), duplicate: false };
        });
    }
    async append(input) {
        await this.ready;
        await this.mutate(async () => {
            const key = this.key(input);
            const record = this.records.get(key);
            if (!record)
                throw new RunRegistryError("not_found", `Run ${input.runId} is not registered.`);
            const confirmedFailure = record.state === "failed" && record.result?.type === "turn_completed"
                && record.result.resultType !== undefined && validCompletion(record.result);
            if (record.state === "completed" || record.state === "aborted" || record.state === "interrupted" || confirmedFailure) {
                throw new RunRegistryError("terminal", `Run ${input.runId} is already terminal (${record.state}).`);
            }
            const actualKey = this.key(record);
            const events = this.eventMap.get(actualKey) ?? [];
            const next = { seq: record.lastSeq + 1, event: structuredClone(input.event) };
            events.push(next);
            this.eventMap.set(actualKey, events);
            record.lastSeq = next.seq;
            record.revision += 1;
            record.updatedAt = new Date().toISOString();
            if (input.event.type === "turn_completed") {
                const resultType = input.event.resultType;
                if (!validCompletion(input.event) || (input.event.runId !== undefined && input.event.runId !== input.runId)) {
                    record.state = "interrupted";
                }
                else if (resultType === "aborted" || (resultType === undefined && input.event.finishReason === "aborted_streaming")) {
                    record.state = "aborted";
                }
                else if (resultType === "error" || resultType === "max_turns") {
                    record.state = "failed";
                }
                else {
                    record.state = "completed";
                }
                record.result = structuredClone(input.event);
            }
            else if (input.event.type === "error") {
                record.state = input.event.code === "result_unknown" ? "interrupted" : "failed";
                record.result = structuredClone(input.event);
            }
            else if (record.state === "accepted") {
                record.state = "running";
            }
            await this.persist();
        });
    }
    async get(input) {
        await this.ready;
        await this.mutationChain;
        await this.refreshFromDisk();
        const record = this.records.get(this.key(input));
        return record ? structuredClone(record) : undefined;
    }
    async events(input) {
        await this.ready;
        await this.mutationChain;
        await this.refreshFromDisk();
        const key = this.key(input);
        if (!this.records.has(key))
            return [];
        const afterSeq = input.afterSeq ?? 0;
        const limit = input.limit ?? 500;
        return structuredClone((this.eventMap.get(key) ?? []).filter((entry) => entry.seq > afterSeq).slice(0, limit));
    }
    async markOrphansInterrupted() {
        await this.ready;
        if (!(await this.snapshotExists()))
            return;
        try {
            await this.mutate(async () => {
                let changed = false;
                for (const record of this.records.values()) {
                    if (record.state === "accepted" || record.state === "running") {
                        if (this.ownerIsAlive(record.ownerPid))
                            continue;
                        record.state = "interrupted";
                        record.revision += 1;
                        record.updatedAt = new Date().toISOString();
                        changed = true;
                    }
                }
                if (changed)
                    await this.persist();
            });
        }
        catch (error) {
            logCaughtError("gateway/run/RunRegistry.FileRunRegistry.markOrphansInterrupted:302", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            // Startup recovery is observational. If a temporary home disappears
            // during Gateway teardown, there is no live registry left to recover.
            const code = error.code;
            if (code === "ENOENT" || code === "EINVAL")
                return;
            throw error;
        }
    }
}
