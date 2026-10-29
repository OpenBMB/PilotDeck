import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";
import { planMarkdownPath } from "./AlwaysOnPaths.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
import { assertLegacyMigrationComplete, readWithLegacyMigrationGuard } from "./LegacyWorkspaceMigration.js";
const DEFAULT_INDEX = { schemaVersion: 1, plans: [] };
const indexMutationTails = new Map();
export class DiscoveryPlanStore {
    paths;
    constructor(paths) {
        this.paths = paths;
    }
    async readIndex() {
        return readWithLegacyMigrationGuard(this.paths, () => this.readIndexUnlocked());
    }
    async readIndexUnlocked() {
        let raw;
        try {
            raw = await readFile(this.paths.planIndexFile, "utf-8");
        }
        catch (error) {
            logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:15 DiscoveryPlanStore.readIndex", error, {}, { expected: error?.code === "ENOENT" });
            if (error.code === "ENOENT") {
                return cloneIndex(DEFAULT_INDEX);
            }
            throw error;
        }
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && parsed.schemaVersion === 1 && Array.isArray(parsed.plans)) {
                if (!parsed.plans.every((record) => record && typeof record === "object"
                    && ["ready", "executing", "completed", "completed_no_report", "failed", "result_unknown", "archived"].includes(record.status))) {
                    throw new Error("Unsupported Always-On plan status; recovery is required.");
                }
                return parsed;
            }
        }
        catch (caughtError) {
            logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:26 DiscoveryPlanStore.readIndex", caughtError, {});
            throw new Error("Invalid Always-On plan index JSON; recovery is required.", { cause: caughtError });
        }
        throw new Error("Unsupported Always-On plan index schema; recovery is required.");
    }
    async writeIndex(index) {
        await withStoreWriteLock(this.paths.projectDir, async () => {
            await assertLegacyMigrationComplete(this.paths);
            await this.writeIndexUnlocked(index);
        });
    }
    async writeIndexUnlocked(index) {
        await mkdir(dirname(this.paths.planIndexFile), { recursive: true });
        await writeFile(this.paths.planIndexFile, JSON.stringify(index, null, 2), "utf-8");
    }
    async writePlanMarkdown(planId, markdown) {
        const filePath = planMarkdownPath(this.paths, planId);
        await mkdir(dirname(filePath), { recursive: true });
        await writeFile(filePath, markdown, "utf-8");
        return filePath;
    }
    async readPlanMarkdown(planId) {
        const filePath = planMarkdownPath(this.paths, planId);
        try {
            return await readFile(filePath, "utf-8");
        }
        catch (error) {
            logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:48 DiscoveryPlanStore.readPlanMarkdown", error, {}, { expected: error?.code === "ENOENT" });
            if (error.code === "ENOENT") {
                return undefined;
            }
            throw error;
        }
    }
    async upsert(record) {
        return this.mutateIndex(async (index) => {
            const existingIndex = index.plans.findIndex((entry) => entry.id === record.id);
            const stored = freezeRecord(toRelativePaths(record, this.paths));
            if (existingIndex >= 0)
                index.plans[existingIndex] = stored;
            else
                index.plans.push(stored);
            await this.writeIndexUnlocked(index);
            return stored;
        });
    }
    async updateStatus(planId, update) {
        return this.mutateIndex((index) => this.updateStatusInIndex(index, planId, update));
    }
    /** Used by WorkCycleStore while its project store lock is already held. */
    async updateStatusWithHeldStoreLock(planId, update) {
        return this.updateStatusInIndex(await this.readIndex(), planId, update);
    }
    async updateStatusInIndex(index, planId, update) {
        const target = index.plans.find((entry) => entry.id === planId);
        if (!target)
            return undefined;
        if (update.status !== undefined) {
            target.status = update.status;
            const raw = target;
            if ("executionStatus" in raw && (update.status === "completed" || update.status === "completed_no_report" || update.status === "failed")) {
                raw.executionStatus = update.status;
            }
        }
        if (update.reportFilePath !== undefined)
            target.reportFilePath = relativeIfInsideRoot(update.reportFilePath, this.paths.projectDir);
        if (update.workCycleId !== undefined) {
            target.workCycleId = update.workCycleId;
            delete target.workspace;
        }
        await this.writeIndexUnlocked(index);
        return target;
    }
    async getRecord(planId) {
        const index = await this.readIndex();
        return index.plans.find((entry) => entry.id === planId);
    }
    async mutateIndex(mutation) {
        const key = this.paths.planIndexFile;
        const previous = indexMutationTails.get(key) ?? Promise.resolve();
        const operation = previous.catch(() => undefined).then(() => withStoreWriteLock(this.paths.projectDir, async () => mutation(await this.readIndex())));
        const tail = operation.then(() => undefined, () => undefined);
        indexMutationTails.set(key, tail);
        try {
            return await operation;
        }
        finally {
            if (indexMutationTails.get(key) === tail)
                indexMutationTails.delete(key);
        }
    }
}
function cloneIndex(index) {
    return { schemaVersion: 1, plans: index.plans.map((entry) => ({ ...entry })) };
}
function toRelativePaths(record, paths) {
    return {
        ...record,
        planFilePath: relativeIfInsideRoot(record.planFilePath, paths.projectDir),
        reportFilePath: record.reportFilePath
            ? relativeIfInsideRoot(record.reportFilePath, paths.projectDir)
            : undefined,
    };
}
function relativeIfInsideRoot(filePath, root) {
    const rel = relative(root, filePath);
    if (rel.startsWith("..") || rel === "") {
        return filePath;
    }
    return rel;
}
function freezeRecord(record) {
    return { ...record };
}
