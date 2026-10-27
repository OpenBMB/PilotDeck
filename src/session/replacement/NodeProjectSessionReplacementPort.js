import { logCaughtError } from "../diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, openSync, closeSync, } from "node:fs";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { sanitizeSessionIdForPath } from "../storage/ProjectSessionStorage.js";
import { JsonlSessionPersistence } from "../persistence/JsonlSessionPersistence.js";
import { validateSessionEventLog } from "../events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";
import { sameModelInvocationAccounting, validateModelInvocationSettlementEntry } from "../events/ModelInvocationSettlement.js";
import { decodeTranscriptEntry } from "../transcript/TranscriptFormat.js";
export class NodeProjectSessionReplacementError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "NodeProjectSessionReplacementError";
    }
}
function replacementPaths(sessionKey, projectKey, pilotHome, transactionId, resolvedChatDir) {
    const chatDir = resolvedChatDir ? resolve(resolvedChatDir) : getPilotProjectChatDir(projectKey, pilotHome);
    const safeId = sanitizeSessionIdForPath(sessionKey);
    const transcriptPath = resolve(chatDir, `${safeId}.jsonl`);
    return {
        transcriptPath,
        safeId,
        ...(transactionId
            ? {
                backupPath: resolve(chatDir, `.${safeId}.${transactionId}.replace.bak`),
                journalPath: resolve(chatDir, `.${safeId}.${transactionId}.replace.json`),
            }
            : {}),
    };
}
function validateTransactionId(transactionId) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(transactionId)) {
        throw new NodeProjectSessionReplacementError("replace_invalid_transaction", "The replacement transaction is invalid.");
    }
}
function isTransactionId(transactionId) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(transactionId);
}
function readReplacementJournalSync(journalPath, transactionId) {
    try {
        const parsed = JSON.parse(readFileSync(journalPath, "utf8"));
        if ((parsed.version !== 1 && parsed.version !== 2)
            || parsed.transactionId !== transactionId
            || typeof parsed.sessionKey !== "string"
            || !parsed.sessionKey.trim()
            || typeof parsed.replacementTurnId !== "string"
            || !parsed.replacementTurnId.trim()
            || typeof parsed.preparedAt !== "string" || !Number.isFinite(Date.parse(parsed.preparedAt))
            || (parsed.projectRoot !== undefined && (typeof parsed.projectRoot !== "string" || !parsed.projectRoot.trim()))) {
            throw new Error(`Invalid replacement journal at ${journalPath}`);
        }
        if (parsed.version === 2
            && (typeof parsed.owner !== "object"
                || parsed.owner === null
                || typeof parsed.owner.instanceId !== "string"
                || !parsed.owner.instanceId.trim()
                || !Number.isSafeInteger(parsed.owner.pid)
                || parsed.owner.pid <= 0)) {
            throw new Error(`Invalid replacement journal owner at ${journalPath}`);
        }
        return parsed;
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:122 readReplacementJournalSync", error, {}, { expected: error?.code === "ENOENT" });
        if (error.code === "ENOENT")
            return undefined;
        throw error;
    }
}
function acceptedTurnIds(body, sessionId) {
    const turnIds = new Set();
    const entries = body.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
    const durableIdentity = sessionId ?? entries[0]?.sessionId;
    if (entries.some(entry => !entry || typeof entry.sessionId !== "string" || entry.sessionId !== durableIdentity)) {
        throw new Error("Replacement transcript identity conflict");
    }
    validateSessionEventLog(entries);
    validateSessionDomainLog(entries);
    for (const entry of entries) {
        if (entry.type === "accepted_input" && typeof entry.turnId === "string") {
            turnIds.add(entry.turnId);
        }
    }
    return turnIds;
}
function validateSettlementRetention(originalEntries, replacementEntries, sessionId) {
    const original = originalEntries.filter(entry => entry.type === "model_invocation_settled");
    const replacement = replacementEntries.filter(entry => entry.type === "model_invocation_settled");
    for (const entry of original) {
        validateModelInvocationSettlementEntry(entry);
        const matches = replacement.filter(candidate => candidate.type === "model_invocation_settled"
            && candidate.sessionId === entry.sessionId
            && candidate.turnId === entry.turnId
            && candidate.runId === entry.runId
            && candidate.operationId === entry.operationId
            && candidate.invocationId === entry.invocationId);
        if (!matches.length || matches.some(candidate => !sameModelInvocationAccounting(candidate.accounting, entry.accounting))) {
            throw new NodeProjectSessionReplacementError("replace_settlement_lost", `Replacement for ${sessionId} does not retain model settlement ${entry.invocationId}.`);
        }
    }
}
function readAcceptedTurnIdsSync(transcriptPath, sessionId) {
    try {
        return acceptedTurnIds(readFileSync(transcriptPath, "utf8"), sessionId);
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:148 readAcceptedTurnIdsSync", error, { sessionId: sessionId }, { expected: error?.code === "ENOENT" });
        if (error.code === "ENOENT")
            return new Set();
        throw error;
    }
}
function artifactMtimeMs(path) {
    try {
        return statSync(path).mtimeMs;
    }
    catch (caughtError) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:171 artifactMtimeMs", caughtError, {});
        return undefined;
    }
}
function replacementArtifactState(artifact) {
    const journal = readReplacementJournalSync(artifact.journalPath, artifact.transactionId);
    if (journal && sanitizeSessionIdForPath(journal.sessionKey) !== artifact.safeId) {
        throw new Error("Replacement journal path identity conflict");
    }
    const preparedAt = journal ? Date.parse(journal.preparedAt) : Number.NaN;
    const backupMtime = artifactMtimeMs(artifact.backupPath);
    const journalMtime = artifactMtimeMs(artifact.journalPath);
    return {
        artifact,
        journal,
        order: Math.max(Number.isFinite(preparedAt) ? preparedAt : 0, backupMtime ?? 0, journalMtime ?? 0),
        hasBackup: backupMtime !== undefined,
    };
}
function isProcessAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:200 isProcessAlive", error, {}, { expected: ["ESRCH", "EPERM"].includes(error?.code ?? "") });
        return (typeof error === "object"
            && error !== null
            && "code" in error
            && error.code === "EPERM");
    }
}
/** Recover Node JSONL replacement journals before a local Gateway starts. */
export function recoverNodeProjectSessionReplacements(pilotHome, options = {}) {
    const result = {
        committed: 0,
        rolledBack: 0,
        cleaned: 0,
        skipped: 0,
        failures: [],
        outcomes: [],
        reasons: [],
    };
    const processIsAlive = options.isProcessAlive ?? isProcessAlive;
    const groups = new Map();
    const chatDirs = options.chatDirs
        ? [...new Set(options.chatDirs.map((path) => resolve(path)))]
        : discoverProjectChatDirs(pilotHome);
    for (const chatDir of chatDirs) {
        let names;
        try {
            names = readdirSync(chatDir);
        }
        catch (caughtError) {
            logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:231 recoverNodeProjectSessionReplacements", caughtError, {});
            continue;
        }
        for (const name of names) {
            const match = /^\.(.+)\.([0-9a-f-]{36})\.replace\.(?:bak|json)$/i.exec(name);
            if (!match || !isTransactionId(match[2]))
                continue;
            const [, safeId, transactionId] = match;
            const key = resolve(chatDir, safeId);
            const group = groups.get(key) ?? {
                transcriptPath: resolve(chatDir, `${safeId}.jsonl`),
                artifacts: [],
            };
            if (!group.artifacts.some((artifact) => artifact.transactionId === transactionId)) {
                group.artifacts.push({
                    safeId,
                    transactionId,
                    backupPath: resolve(chatDir, `.${safeId}.${transactionId}.replace.bak`),
                    journalPath: resolve(chatDir, `.${safeId}.${transactionId}.replace.json`),
                });
            }
            groups.set(key, group);
        }
    }
    for (const group of groups.values()) {
        let release;
        let outcome;
        try {
            const states = group.artifacts
                .map(replacementArtifactState)
                .sort((left, right) => right.order - left.order);
            const latest = states[0];
            if (!latest)
                continue;
            if (group.artifacts.length > 1)
                result.reasons.push("superseded_replacement_artifacts_have_no_individual_outcome");
            const journal = latest.journal;
            if (journal?.projectRoot
                && resolve(getPilotProjectChatDir(journal.projectRoot, pilotHome)) === dirname(group.transcriptPath)) {
                outcome = { projectRoot: journal.projectRoot, sessionId: journal.sessionKey,
                    transactionId: journal.transactionId, action: "recover", status: "result_unknown" };
            }
            else {
                result.reasons.push(journal ? "replacement_journal_project_scope_unavailable" : "replacement_journal_identity_unavailable");
            }
            const owner = latest.journal?.owner;
            if (owner && processIsAlive(owner.pid)) {
                result.skipped += 1;
                result.reasons.push("replacement_owner_still_active");
                outcome = undefined;
                continue;
            }
            release = acquireRecoveryWriter(group.transcriptPath);
            const currentAcceptedTurnIds = readAcceptedTurnIdsSync(group.transcriptPath, latest.journal?.sessionKey);
            let committed;
            if (latest.journal) {
                committed = currentAcceptedTurnIds.has(latest.journal.replacementTurnId);
            }
            else {
                const originalBody = readFileSync(latest.artifact.backupPath, "utf8");
                const originalTurnIds = acceptedTurnIds(originalBody);
                const originalIdentity = originalBody.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))[0]?.sessionId;
                const validatedCurrent = readAcceptedTurnIdsSync(group.transcriptPath, originalIdentity);
                committed = [...validatedCurrent].some((turnId) => !originalTurnIds.has(turnId));
            }
            if (outcome)
                outcome.action = committed ? "commit" : "rollback";
            if (committed) {
                for (const artifact of group.artifacts) {
                    rmSync(artifact.backupPath, { force: true });
                    rmSync(artifact.journalPath, { force: true });
                }
                result.committed += 1;
                result.cleaned += group.artifacts.length;
                if (outcome)
                    outcome.status = "confirmed";
                continue;
            }
            if (!latest.hasBackup) {
                throw new Error(`Newest replacement transaction ${latest.artifact.transactionId} has no backup to restore.`);
            }
            const originalBody = readFileSync(latest.artifact.backupPath, "utf8");
            acceptedTurnIds(originalBody, latest.journal?.sessionKey);
            const temporaryPath = resolve(dirname(group.transcriptPath), `.${latest.artifact.safeId}.${randomUUID()}.recovery.tmp`);
            try {
                writeFileSync(temporaryPath, originalBody, { encoding: "utf8", mode: 0o600 });
                renameSync(temporaryPath, group.transcriptPath);
            }
            finally {
                rmSync(temporaryPath, { force: true });
            }
            for (const artifact of group.artifacts) {
                rmSync(artifact.backupPath, { force: true });
                rmSync(artifact.journalPath, { force: true });
            }
            result.rolledBack += 1;
            result.cleaned += group.artifacts.length;
            if (outcome)
                outcome.status = "confirmed";
        }
        catch (error) {
            logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:314 recoverNodeProjectSessionReplacements", error, {});
            result.failures.push({
                transcriptPath: group.transcriptPath,
                message: error instanceof Error ? error.message : String(error),
            });
            if (outcome)
                outcome.status = "result_unknown";
            else
                result.reasons.push("replacement_recovery_identity_unavailable");
        }
        finally {
            try {
                release?.();
            }
            catch (error) {
                logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:320 recoverNodeProjectSessionReplacements", error, {});
                result.failures.push({ transcriptPath: group.transcriptPath, message: String(error) });
                if (outcome)
                    outcome.status = "result_unknown";
            }
            if (outcome)
                result.outcomes.push(outcome);
        }
    }
    return result;
}
function acquireRecoveryWriter(transcriptPath) {
    const lockPath = `${transcriptPath}.writer.lock`;
    const token = randomUUID();
    const fd = openSync(lockPath, "wx", 0o600);
    try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, token }));
    }
    finally {
        closeSync(fd);
    }
    return () => {
        const owner = JSON.parse(readFileSync(lockPath, "utf8"));
        if (owner.token !== token)
            throw new Error("Replacement recovery writer ownership changed");
        rmSync(lockPath);
    };
}
function discoverProjectChatDirs(pilotHome) {
    const projectsDir = resolve(pilotHome, "projects");
    try {
        return readdirSync(projectsDir, { withFileTypes: true, encoding: "utf8" })
            .filter((entry) => entry.isDirectory())
            .map((entry) => resolve(projectsDir, entry.name, "chats"));
    }
    catch (caughtError) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:348 discoverProjectChatDirs", caughtError, {});
        return [];
    }
}
async function prepareNodeProjectSessionReplacement(input) {
    validateTransactionId(input.transactionId);
    const { transcriptPath, safeId, backupPath, journalPath } = replacementPaths(input.sessionId, input.projectRoot, input.pilotHome, input.transactionId, input.chatDir);
    if (!backupPath || !journalPath)
        throw new Error("Replacement transaction paths were not created.");
    if (!Number.isFinite(Date.parse(input.preparedAt)))
        throw new Error("Replacement preparedAt is invalid");
    const originalBody = await readFile(transcriptPath, "utf8");
    acceptedTurnIds(originalBody, input.sessionId);
    const originalEntries = originalBody.split(/\r?\n/).filter(line => line.trim()).map(line => {
        const entry = decodeTranscriptEntry(JSON.parse(line));
        if (!entry)
            throw new Error("Replacement source contains an invalid transcript entry");
        return entry;
    });
    if (JSON.stringify(originalEntries) !== JSON.stringify(input.originalEntries)) {
        throw new Error("Replacement source no longer matches the original entries");
    }
    const body = input.replacementEntries.map((entry) => `${JSON.stringify(entry)}\n`).join("");
    acceptedTurnIds(body, input.sessionId);
    validateSettlementRetention(originalEntries, input.replacementEntries, input.sessionId);
    const temporaryPath = resolve(dirname(transcriptPath), `.${safeId}.${randomUUID()}.replace.tmp`);
    let journalCreated = false;
    let backupCreated = false;
    try {
        const journal = {
            version: input.owner ? 2 : 1,
            transactionId: input.transactionId,
            sessionKey: input.sessionId,
            replacementTurnId: input.replacementTurnId,
            preparedAt: input.preparedAt,
            projectRoot: input.projectRoot,
            ...(input.owner ? { owner: input.owner } : {}),
        };
        await writeFile(journalPath, `${JSON.stringify(journal)}\n`, {
            encoding: "utf8",
            mode: 0o600,
            flag: "wx",
        });
        journalCreated = true;
        await writeFile(backupPath, originalBody, { encoding: "utf8", mode: 0o600, flag: "wx" });
        backupCreated = true;
        await writeFile(temporaryPath, body, { encoding: "utf8", mode: 0o600 });
        await rename(temporaryPath, transcriptPath);
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:396 prepareNodeProjectSessionReplacement", error, { sessionId: input.sessionId });
        await rm(temporaryPath, { force: true }).catch((caughtError) => { logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:397 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }); return undefined; });
        if (backupCreated)
            await rm(backupPath, { force: true }).catch((caughtError) => { logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:398 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }); return undefined; });
        if (journalCreated)
            await rm(journalPath, { force: true }).catch((caughtError) => { logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:399 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }); return undefined; });
        throw error;
    }
}
async function finalizeNodeProjectSessionReplacement(input) {
    validateTransactionId(input.transactionId);
    const { transcriptPath, safeId, backupPath, journalPath } = replacementPaths(input.sessionId, input.projectRoot, input.pilotHome, input.transactionId, input.chatDir);
    if (!backupPath || !journalPath)
        throw new Error("Replacement transaction paths were not created.");
    const journal = readReplacementJournalSync(journalPath, input.transactionId);
    if (!journal || journal.sessionKey !== input.sessionId)
        throw new Error("Replacement journal missing or identity conflict");
    if (input.action === "commit") {
        if (!readAcceptedTurnIdsSync(transcriptPath, input.sessionId).has(journal.replacementTurnId)) {
            throw new Error("Replacement commit lacks durable accepted input");
        }
        await rm(backupPath, { force: true });
        await rm(journalPath, { force: true });
        return;
    }
    let originalBody;
    try {
        originalBody = await readFile(backupPath, "utf8");
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:432 finalizeNodeProjectSessionReplacement", error, { sessionId: input.sessionId });
        throw new NodeProjectSessionReplacementError("replace_transaction_missing", `The replacement transaction could not be restored: ${error instanceof Error ? error.message : String(error)}`);
    }
    const temporaryPath = resolve(dirname(transcriptPath), `.${safeId}.${randomUUID()}.rollback.tmp`);
    acceptedTurnIds(originalBody, input.sessionId);
    try {
        await writeFile(temporaryPath, originalBody, { encoding: "utf8", mode: 0o600 });
        await rename(temporaryPath, transcriptPath);
        await rm(backupPath, { force: true });
        await rm(journalPath, { force: true });
    }
    catch (error) {
        logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:445 finalizeNodeProjectSessionReplacement", error, { sessionId: input.sessionId });
        await rm(temporaryPath, { force: true }).catch((caughtError) => { logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:446 finalizeNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }); return undefined; });
        throw error;
    }
}
/** Native JSONL prepared-replacement provider. */
export const nodeProjectSessionReplacementPort = Object.freeze({
    prepare: input => withReplacementWriter(input, () => prepareNodeProjectSessionReplacement(input)),
    finalize: input => withReplacementWriter(input, () => finalizeNodeProjectSessionReplacement(input)),
    recover(input) {
        const result = recoverNodeProjectSessionReplacements(input.pilotHome);
        return {
            ...result,
            failures: result.failures.map((failure) => ({ scope: failure.transcriptPath, message: failure.message })),
        };
    },
});
async function withReplacementWriter(input, work) {
    const { transcriptPath } = replacementPaths(input.sessionId, input.projectRoot, input.pilotHome, undefined, input.chatDir);
    const owner = new JsonlSessionPersistence({ path: transcriptPath });
    try {
        await owner.acquireWriter();
        await work();
    }
    finally {
        await owner.close();
    }
}
