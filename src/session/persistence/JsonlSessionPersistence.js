import { logCaughtError } from "../diagnostics/catchLog.js";
import { appendFile, mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { readTranscript } from "../transcript/TranscriptReader.js";
import { encodeTranscriptEntry } from "../transcript/TranscriptFormat.js";
import { validateSessionEventLog, validateSessionEventAppend } from "../events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";
export class JsonlSessionPersistence {
    options;
    writeTail = Promise.resolve();
    tailPrepared = false;
    lockPromise;
    token = randomUUID();
    closed = false;
    closePromise;
    cursor;
    sessionId;
    constructor(options) {
        this.options = options;
    }
    acquireWriter() {
        if (this.closed)
            return Promise.reject(new Error("Session persistence is closed"));
        this.lockPromise ??= this.acquireLock();
        return this.lockPromise;
    }
    async acquireLock() {
        await mkdir(dirname(this.options.path), { recursive: true, mode: 0o700 });
        const lockPath = `${this.options.path}.writer.lock`;
        let file;
        try {
            file = await open(lockPath, "wx", 0o600);
        }
        catch (error) {
            logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:40 JsonlSessionPersistence.acquireLock", error, {});
            if (error.code !== "EEXIST")
                throw error;
            throw new Error(`Session writer ownership unavailable at ${lockPath}; active or residual lock requires explicit owner cleanup`, { cause: error });
        }
        try {
            await file.writeFile(JSON.stringify({ pid: process.pid, token: this.token }));
        }
        finally {
            await file.close();
        }
    }
    close() {
        if (this.closePromise)
            return this.closePromise;
        this.closed = true;
        this.closePromise = (async () => {
            await this.writeTail;
            if (!this.lockPromise)
                return;
            try {
                await this.lockPromise;
            }
            catch (caughtError) {
                logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:54 JsonlSessionPersistence.close", caughtError, {});
                return;
            }
            const lockPath = `${this.options.path}.writer.lock`;
            const owner = JSON.parse(await readFile(lockPath, "utf8"));
            if (owner.token !== this.token)
                throw new Error("Session writer lock ownership changed before close");
            await unlink(lockPath);
        })();
        return this.closePromise;
    }
    append(entry) {
        if (this.closed)
            return Promise.reject(new Error("Session persistence is closed"));
        let serialized;
        try {
            serialized = encodeTranscriptEntry(entry);
        }
        catch (error) {
            logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:67 JsonlSessionPersistence.append", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
            return Promise.reject(error);
        }
        entry = JSON.parse(serialized);
        const flush = entry.type === "control_boundary" &&
            entry.boundary.kind === "compact" && entry.boundary.subtype === "compact_boundary";
        const ownership = this.acquireWriter();
        void ownership.catch((caughtError) => { logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:72 JsonlSessionPersistence.append", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }); return undefined; });
        const write = this.writeTail.then(async () => {
            await ownership;
            if (!this.cursor) {
                const history = await readTranscript(this.options.path);
                if (history.diagnostics.some(item => item.severity === "error"))
                    throw new Error("Cannot append to an invalid session transcript");
                this.sessionId = history.entries[0]?.sessionId;
                if (history.entries.some(item => item.sessionId !== this.sessionId))
                    throw new Error("Session transcript identity conflict");
                this.cursor = validateSessionEventLog(history.entries);
            }
            if (this.sessionId !== undefined && this.sessionId !== entry.sessionId)
                throw new Error("Session transcript identity conflict");
            validateSessionEventAppend(entry, this.cursor.sequence, this.cursor.entryIds);
            try {
                await this.prepareTail();
                await appendFile(this.options.path, `${serialized}\n`, {
                    encoding: "utf8", mode: 0o600, flush,
                });
            }
            catch (error) {
                logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:89 JsonlSessionPersistence.append.write", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                this.cursor = undefined;
                this.tailPrepared = false;
                throw error;
            }
            this.cursor.sequence = entry.sequence;
            this.sessionId = entry.sessionId;
            if (entry.entryId) {
                this.cursor.entryIds.add(entry.entryId);
                this.cursor.lastEntryId = entry.entryId;
            }
        });
        this.writeTail = write.then(() => undefined, (caughtError) => { logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:103 JsonlSessionPersistence.append rejection continuation", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }); return undefined; });
        return write;
    }
    async load(options) {
        await this.flush();
        return readTranscript(this.options.path, options);
    }
    upgradeFormat() {
        if (this.closed)
            return Promise.reject(new Error("Session persistence is closed"));
        const ownership = this.acquireWriter();
        const upgrade = this.writeTail.then(async () => {
            await ownership;
            const history = await readTranscript(this.options.path);
            if (history.diagnostics.some(item => item.severity === "error"))
                throw new Error("Cannot upgrade an invalid session transcript");
            validateSessionEventLog(history.entries);
            validateSessionDomainLog(history.entries);
            if (history.entries.some(entry => entry.sessionId !== history.entries[0].sessionId)) {
                throw new Error("Session transcript identity conflict");
            }
            if (history.diagnostics.some(item => item.code === "transcript_missing"))
                return { status: "unchanged", fromVersion: 1, toVersion: 1 };
            const original = await readFile(this.options.path);
            const legacy = original.toString("utf8").split(/\r?\n/).filter(line => line.trim())
                .some(line => JSON.parse(line).transcriptFormatVersion !== 1);
            if (!legacy)
                return { status: "unchanged", fromVersion: 1, toVersion: 1 };
            const temporaryPath = `${this.options.path}.${randomUUID()}.upgrade.tmp`;
            const backupPath = `${this.options.path}.${randomUUID()}.format-0.backup`;
            try {
                await writeFile(backupPath, original, { mode: 0o600, flag: "wx" });
                const body = history.entries.map(entry => `${encodeTranscriptEntry(entry)}\n`).join("");
                await writeFile(temporaryPath, body, { encoding: "utf8", mode: 0o600, flag: "wx", flush: true });
                await rename(temporaryPath, this.options.path);
            }
            catch (error) {
                logCaughtError("session.persistence.upgradeFormat", error, {});
                await unlink(temporaryPath).catch(caughtError => {
                    logCaughtError("session.persistence.upgradeFormat.cleanup", caughtError, {}, { expected: caughtError.code === "ENOENT" });
                });
                throw error;
            }
            this.cursor = undefined;
            this.tailPrepared = false;
            return { status: "upgraded", fromVersion: 0, toVersion: 1, backupPath };
        });
        this.writeTail = upgrade.then(() => undefined, error => { logCaughtError("session.persistence.upgradeFormat.tail", error, {}); });
        return upgrade;
    }
    flush() {
        return this.writeTail;
    }
    async prepareTail() {
        if (this.tailPrepared)
            return;
        const file = await open(this.options.path, "a+", 0o600);
        try {
            const { size } = await file.stat();
            if (size > 0) {
                const lastByte = Buffer.alloc(1);
                await file.read(lastByte, 0, 1, size - 1);
                if (lastByte[0] !== 0x0a) {
                    // Preserve crash debris but prevent the next record joining it.
                    await file.appendFile("\n");
                }
            }
            this.tailPrepared = true;
        }
        finally {
            await file.close();
        }
    }
}
