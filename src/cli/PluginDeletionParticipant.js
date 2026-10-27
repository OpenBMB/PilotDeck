import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
/** The original Web owner is host-user scoped, independently of PILOT_HOME. */
export function resolvePluginDeletionParticipantDatabase() {
    return resolve(homedir(), ".pilotdeck", "plugin-runtime-owner.sqlite");
}
const identities = createRequire(import.meta.url)("../../ui/server/utils/processIdentity.cjs");
function live(owner) {
    if (owner.state !== "active" || !owner.identity
        || !identities.sameProcess(owner.identity, identities.getProcessIdentity(owner.identity.pid))) {
        throw new Error("Original Web plugin owner is unavailable.");
    }
}
function update(databasePath, operation) {
    const database = new DatabaseSync(databasePath);
    try {
        database.exec("PRAGMA busy_timeout=0; BEGIN IMMEDIATE");
        const row = database.prepare("SELECT value FROM owner WHERE id=1").get();
        if (!row)
            throw new Error("Original Web participant is absent.");
        const owner = JSON.parse(String(row.value));
        live(owner);
        const result = operation(owner);
        database.prepare("UPDATE owner SET value=? WHERE id=1").run(JSON.stringify(owner));
        database.exec("COMMIT");
        return result;
    }
    finally {
        database.close();
    }
}
function matches(record, binding) {
    return record.operationId === binding.operationId && record.pluginName === binding.pluginName
        && record.pluginPath === binding.pluginPath && record.managedRoot === binding.managedRoot;
}
/** W8 calls under its original AsyncLocalStorage operation; private token never crosses RPC. */
export function recordPluginDeletionParticipantStage(databasePath, ownerToken, binding, stage) {
    update(databasePath, owner => {
        if (owner.token !== ownerToken)
            throw new Error("Original Web plugin owner is unavailable.");
        const previous = owner.deletion;
        if (previous && !matches(previous, binding) && previous.stage !== "released") {
            throw new Error("Another original plugin operation is unreconciled.");
        }
        if (stage === "prepared") {
            if (previous && matches(previous, binding)) {
                if (previous.stage !== "prepared" || previous.version !== 1)
                    throw new Error("Participant preparation conflicts.");
                return;
            }
            if (!/^[a-zA-Z0-9_-]{1,128}$/.test(binding.operationId)
                || !/^[a-zA-Z0-9_-]+$/.test(binding.pluginName)
                || realpathSync(binding.managedRoot) !== binding.managedRoot
                || dirname(binding.pluginPath) !== binding.managedRoot
                || realpathSync(binding.pluginPath) !== binding.pluginPath)
                throw new Error("Managed root enrollment differs.");
            const target = lstatSync(binding.pluginPath, { bigint: true });
            const root = lstatSync(binding.managedRoot, { bigint: true });
            if (!target.isDirectory() || target.isSymbolicLink() || !root.isDirectory()
                || JSON.parse(readFileSync(resolve(binding.pluginPath, "manifest.json"), "utf8")).name !== binding.pluginName) {
                throw new Error("Managed plugin enrollment is invalid.");
            }
            owner.deletion = { operationId: binding.operationId, pluginName: binding.pluginName,
                pluginPath: binding.pluginPath, managedRoot: binding.managedRoot,
                version: 1, device: String(target.dev), inode: String(target.ino),
                rootDevice: String(root.dev), rootInode: String(root.ino), stage };
            return;
        }
        if (!previous || previous.version !== 1 || !matches(previous, binding))
            throw new Error("Participant was never enrolled.");
        if (previous.stage === stage)
            return;
        const next = { prepared: ["stopped"], stopped: ["mutating", "cancelled"],
            mutating: ["deleted"], gateway_released: ["released"] };
        // Gateway alone writes gateway_released after reconciliation and durable fence release.
        if (!next[previous.stage]?.includes(stage))
            throw new Error("Participant stage conflicts with its original completion.");
        previous.stage = stage;
        if (stage === "stopped")
            previous.subprocessStopped = true;
        if (stage === "deleted" || stage === "cancelled")
            previous.outcome = stage;
    });
}
/** Compatibility adapter for the original W6 caller; uses ONLY owner.deletion. */
export function recordPluginDeletionParticipant(databasePath, record) {
    if (record.version !== 1)
        throw new Error("Participant version is unsupported.");
    if (record.phase === "prepared") {
        const target = lstatSync(record.pluginPath, { bigint: true });
        if (String(target.dev) !== record.device || String(target.ino) !== record.inode)
            throw new Error("Participant target identity differs.");
        return recordPluginDeletionParticipantStage(databasePath, record.ownerToken, record, "prepared");
    }
    if (!record.outcome || record.subprocessStopped !== true)
        throw new Error("Original subprocess completion is unconfirmed.");
    recordPluginDeletionParticipantStage(databasePath, record.ownerToken, record, "stopped");
    if (record.outcome === "deleted")
        recordPluginDeletionParticipantStage(databasePath, record.ownerToken, record, "mutating");
    recordPluginDeletionParticipantStage(databasePath, record.ownerToken, record, record.outcome);
}
export function readPluginDeletionParticipant(databasePath, operationId) {
    const database = new DatabaseSync(databasePath, { readOnly: true });
    try {
        const row = database.prepare("SELECT value FROM owner WHERE id=1").get();
        if (!row)
            throw new Error("Original Web participant is absent.");
        const owner = JSON.parse(String(row.value));
        live(owner);
        const record = owner.deletion;
        if (!record || record.version !== 1 || record.operationId !== operationId)
            throw new Error("Original participant is not enrolled.");
        if (!["prepared", "deleted", "cancelled"].includes(record.stage))
            throw new Error("Original participant completion is not observable.");
        return { ...record, ownerToken: owner.token, phase: record.stage === "prepared" ? "prepared" : "completed" };
    }
    finally {
        database.close();
    }
}
export function acknowledgePluginDeletionRelease(databasePath, prepared) {
    update(databasePath, owner => {
        const record = owner.deletion;
        if (owner.token !== prepared.ownerToken || !record || !matches(record, prepared)
            || !["deleted", "cancelled"].includes(record.stage))
            throw new Error("Original participant release conflicts.");
        record.stage = "gateway_released";
    });
}
