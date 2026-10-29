import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { DiscoveryPlanStore } from "./DiscoveryPlanStore.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
import { assertLegacyMigrationComplete, publishLegacyWorkspaceMigration, readLegacyWorkspaceMigration, readOptionalMigrationFile, readWithLegacyMigrationGuard, writeLegacyWorkspaceMigration, } from "./LegacyWorkspaceMigration.js";
const DEFAULT_INDEX = { schemaVersion: 1, cycles: [] };
const cycleIndexMutationTails = new Map();
export class WorkCycleStore {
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
            raw = await readFile(this.paths.cycleIndexFile, "utf-8");
        }
        catch (error) {
            logCaughtError("src/always-on/storage/WorkCycleStore.ts:24 WorkCycleStore.readIndex", error, {}, { expected: error?.code === "ENOENT" });
            if (error.code === "ENOENT") {
                return cloneIndex(DEFAULT_INDEX);
            }
            throw error;
        }
        try {
            const parsed = JSON.parse(raw);
            if (parsed &&
                typeof parsed === "object" &&
                parsed.schemaVersion === 1 &&
                Array.isArray(parsed.cycles)) {
                if (!parsed.cycles.every((record) => record && typeof record === "object"
                    && ["active", "applying", "applied", "archived", "result_unknown"].includes(record.status))) {
                    throw new Error("Unsupported Always-On cycle status; recovery is required.");
                }
                return parsed;
            }
        }
        catch (caughtError) {
            logCaughtError("src/always-on/storage/WorkCycleStore.ts:40 WorkCycleStore.readIndex", caughtError, {});
            throw new Error("Invalid Always-On cycle index JSON; recovery is required.", { cause: caughtError });
        }
        throw new Error("Unsupported Always-On cycle index schema; recovery is required.");
    }
    async writeIndex(index) {
        await withStoreWriteLock(this.paths.projectDir, async () => {
            await assertLegacyMigrationComplete(this.paths);
            await this.writeIndexUnlocked(index);
        });
    }
    async writeIndexUnlocked(index) {
        await mkdir(dirname(this.paths.cycleIndexFile), { recursive: true });
        await writeFile(this.paths.cycleIndexFile, JSON.stringify(index, null, 2), "utf-8");
    }
    async getRecord(cycleId) {
        const index = await this.readIndex();
        return index.cycles.find((c) => c.id === cycleId);
    }
    async getActiveCycle() {
        const index = await this.readIndex();
        return index.cycles.find((c) => c.status === "active");
    }
    async create(handle, runId, cycleId, now) {
        return this.mutateIndex(async (index) => {
            const record = {
                id: cycleId,
                projectKey: handle.projectKey,
                status: "active",
                workspace: {
                    strategy: handle.strategy,
                    cwd: handle.cwd,
                    metadata: { ...handle.metadata },
                },
                planIds: [],
                createdAt: now.toISOString(),
                createdByRunId: runId,
            };
            index.cycles.push(record);
            await this.writeIndexUnlocked(index);
            return record;
        });
    }
    async addPlan(cycleId, planId) {
        await this.mutateIndex(async (index) => {
            const cycle = index.cycles.find((c) => c.id === cycleId);
            if (!cycle || cycle.planIds.includes(planId))
                return;
            cycle.planIds.push(planId);
            await this.writeIndexUnlocked(index);
        });
    }
    /**
     * Publish legacy linkage behind a recoverable migration record retaining
     * original bytes. Other native readers refuse an unfinished publication.
     */
    async migrateFromLegacy() {
        return withStoreWriteLock(this.paths.projectDir, async () => {
            const pending = await readLegacyWorkspaceMigration(this.paths);
            if (pending?.status === "prepared") {
                await publishLegacyWorkspaceMigration(this.paths, pending);
                return (await this.readIndexUnlocked()).cycles.find(cycle => cycle.id === pending.cycleId);
            }
            const existing = await this.readIndexUnlocked();
            let raw;
            try {
                raw = await readFile(this.paths.stateFile, "utf-8");
            }
            catch (caughtError) {
                const missing = caughtError?.code === "ENOENT";
                logCaughtError("src/always-on/storage/WorkCycleStore.ts:113 WorkCycleStore.migrateFromLegacy", caughtError, {}, { expected: missing });
                if (missing)
                    return undefined;
                throw caughtError;
            }
            let state;
            try {
                state = JSON.parse(raw);
            }
            catch (caughtError) {
                logCaughtError("src/always-on/storage/WorkCycleStore.ts:121 WorkCycleStore.migrateFromLegacy", caughtError, {});
                throw new Error("Invalid Always-On state JSON; recovery is required.", { cause: caughtError });
            }
            if (state?.schemaVersion !== 1) {
                throw new Error("Unsupported Always-On state schema; recovery is required.");
            }
            // Validate both inputs before committing a cycle or replacing legacy linkage.
            const planStore = new DiscoveryPlanStore(this.paths);
            const planIndex = await planStore.readIndex();
            if (pending?.status === "committed") {
                if (state.currentWorkspace) {
                    throw new Error("Legacy linkage appeared after committed Always-On migration; recovery is required.");
                }
                return undefined;
            }
            const ws = state?.currentWorkspace;
            let record = ws
                ? existing.cycles.find(cycle => cycle.createdByRunId === ws.runId && cycle.workspace.cwd === ws.cwd)
                : existing.cycles.find(cycle => cycle.id === state.activeWorkCycleId);
            if (!record && (!ws || !existsSync(ws.cwd) || existing.cycles.length > 0))
                return undefined;
            const workspaceCwd = record ? record.workspace.cwd : ws.cwd;
            const planIds = planIndex.plans.filter(plan => plan.workspace?.cwd === workspaceCwd).map(plan => plan.id);
            if (!ws && planIds.length === 0)
                return undefined;
            if (!record) {
                record = {
                    id: randomUUID(),
                    projectKey: this.paths.projectKey,
                    status: "active",
                    workspace: {
                        strategy: ws.strategy,
                        cwd: ws.cwd,
                        metadata: { ...ws.metadata },
                    },
                    planIds,
                    createdAt: new Date().toISOString(),
                    createdByRunId: ws.runId,
                };
                existing.cycles.push(record);
            }
            else {
                const originalPlanIds = record.planIds;
                if (planIds.some(id => !originalPlanIds.includes(id))) {
                    record.planIds = [...new Set([...originalPlanIds, ...planIds])];
                }
            }
            const beforeState = raw;
            const beforePlans = await readOptionalMigrationFile(this.paths.planIndexFile);
            const beforeCycles = await readOptionalMigrationFile(this.paths.cycleIndexFile);
            if (ws) {
                state.activeWorkCycleId = record.id;
                delete state.currentWorkspace;
            }
            for (const plan of planIndex.plans) {
                if (planIds.includes(plan.id)) {
                    plan.workCycleId = record.id;
                    delete plan.workspace;
                }
            }
            const migration = {
                schemaVersion: 1, status: "prepared", cycleId: record.id,
                files: {
                    state: { before: beforeState, after: JSON.stringify(state, null, 2) },
                    plans: { before: beforePlans, after: beforePlans === null ? null : JSON.stringify(planIndex, null, 2) },
                    cycles: { before: beforeCycles, after: JSON.stringify(existing, null, 2) },
                },
            };
            await writeLegacyWorkspaceMigration(this.paths, migration);
            await publishLegacyWorkspaceMigration(this.paths, migration);
            return record;
        });
    }
    async updateStatus(cycleId, status, now, options) {
        return this.mutateIndex(async (index) => {
            const cycle = index.cycles.find((c) => c.id === cycleId);
            if (!cycle)
                return undefined;
            if (options?.expectedStatus !== undefined && cycle.status !== options.expectedStatus) {
                return undefined;
            }
            if (options && "expectedExecutionToken" in options && cycle.executionToken !== options.expectedExecutionToken) {
                return undefined;
            }
            cycle.status = status;
            if (options?.executionToken !== undefined)
                cycle.executionToken = options.executionToken;
            if (status === "applied")
                cycle.appliedAt = now.toISOString();
            if (status === "archived")
                cycle.archivedAt = now.toISOString();
            await this.writeIndexUnlocked(index);
            return cycle;
        });
    }
    async mutateIndex(mutation) {
        const key = this.paths.cycleIndexFile;
        const previous = cycleIndexMutationTails.get(key) ?? Promise.resolve();
        const operation = previous.catch(() => undefined).then(() => withStoreWriteLock(this.paths.projectDir, async () => mutation(await this.readIndex())));
        const tail = operation.then(() => undefined, () => undefined);
        cycleIndexMutationTails.set(key, tail);
        try {
            return await operation;
        }
        finally {
            if (cycleIndexMutationTails.get(key) === tail)
                cycleIndexMutationTails.delete(key);
        }
    }
}
function cloneIndex(index) {
    return {
        schemaVersion: 1,
        cycles: index.cycles.map((c) => ({ ...c, planIds: [...c.planIds] })),
    };
}
