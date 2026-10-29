import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
import { assertLegacyMigrationComplete, readWithLegacyMigrationGuard } from "./LegacyWorkspaceMigration.js";
const stateMutationTails = new Map();
export function getDayKey(date) {
    return date.toISOString().slice(0, 10);
}
export function defaultDiscoveryState(now) {
    return {
        schemaVersion: 1,
        todayKey: getDayKey(now),
        todayRunCount: 0,
        consecutiveFailures: 0,
    };
}
export class DiscoveryStateStore {
    paths;
    constructor(paths) {
        this.paths = paths;
    }
    async read(now) {
        return readWithLegacyMigrationGuard(this.paths, () => this.readUnlocked(now));
    }
    async readUnlocked(now) {
        let raw;
        try {
            raw = await readFile(this.paths.stateFile, "utf-8");
        }
        catch (error) {
            logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:31 DiscoveryStateStore.read", error, {}, { expected: error?.code === "ENOENT" });
            if (error.code === "ENOENT") {
                return defaultDiscoveryState(now);
            }
            throw error;
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch (caughtError) {
            logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:40 DiscoveryStateStore.read", caughtError, {});
            throw new Error("Invalid Always-On state JSON; recovery is required.", { cause: caughtError });
        }
        return resetDailyBudgetIfNeeded(normalizeState(parsed, now), now);
    }
    async write(state) {
        await withStoreWriteLock(this.paths.projectDir, async () => {
            await assertLegacyMigrationComplete(this.paths);
            await this.writeUnlocked(state);
        });
    }
    async markFireStarted(runId, now) {
        return this.mutateState(now, (current) => ({
            ...current,
            lastFireStartedAt: now.toISOString(),
            lastRunId: runId,
            todayKey: getDayKey(now),
            todayRunCount: current.todayRunCount + 1,
        }));
    }
    async markFireCompleted(input) {
        return this.mutateState(input.now, (current) => ({
            ...current,
            lastFireCompletedAt: input.now.toISOString(),
            lastFireOutcome: input.outcome,
            lastRunId: input.runId,
            lastPlanId: input.planId,
            consecutiveFailures: input.outcome === "failed" ? current.consecutiveFailures + 1 : 0,
        }));
    }
    async setActiveWorkCycleId(cycleId, now) {
        return this.mutateState(now, (current) => {
            const next = {
                ...current,
                activeWorkCycleId: cycleId,
            };
            delete next.currentWorkspace;
            return next;
        });
    }
    async clearActiveWorkCycleId(now, expectedCycleId) {
        return this.mutateState(now, (current) => {
            if (!current.activeWorkCycleId || (expectedCycleId !== undefined && current.activeWorkCycleId !== expectedCycleId)) {
                return current;
            }
            const next = { ...current };
            delete next.activeWorkCycleId;
            return next;
        });
    }
    async setDormant(now) {
        return this.mutateState(now, (current) => ({
            ...current,
            dormant: {
                since: now.toISOString(),
                lastBaselineAt: now.toISOString(),
            },
        }));
    }
    async clearDormant(now) {
        return this.mutateState(now, (current) => {
            if (!current.dormant) {
                return current;
            }
            const next = { ...current };
            delete next.dormant;
            return next;
        });
    }
    async mutateState(now, mutation) {
        const key = resolve(this.paths.stateFile);
        const previous = stateMutationTails.get(key) ?? Promise.resolve();
        const operation = previous.catch(() => undefined).then(() => withStoreWriteLock(this.paths.projectDir, async () => {
            const current = await this.read(now);
            const next = mutation(current);
            if (next !== current)
                await this.writeUnlocked(next);
            return next;
        }));
        const tail = operation.then(() => undefined, () => undefined);
        stateMutationTails.set(key, tail);
        try {
            return await operation;
        }
        finally {
            if (stateMutationTails.get(key) === tail)
                stateMutationTails.delete(key);
        }
    }
    async writeUnlocked(state) {
        await mkdir(dirname(this.paths.stateFile), { recursive: true });
        await writeFile(this.paths.stateFile, JSON.stringify(state, null, 2), "utf-8");
    }
}
function normalizeState(value, now) {
    if (!value || typeof value !== "object") {
        throw new Error("Invalid Always-On state schema; recovery is required.");
    }
    const candidate = value;
    if (candidate.schemaVersion !== 1) {
        throw new Error("Unsupported Always-On state schema; recovery is required.");
    }
    return {
        schemaVersion: 1,
        lastFireStartedAt: typeof candidate.lastFireStartedAt === "string" ? candidate.lastFireStartedAt : undefined,
        lastFireCompletedAt: typeof candidate.lastFireCompletedAt === "string" ? candidate.lastFireCompletedAt : undefined,
        lastFireOutcome: normalizeOutcome(candidate.lastFireOutcome),
        lastPlanId: typeof candidate.lastPlanId === "string" ? candidate.lastPlanId : undefined,
        lastRunId: typeof candidate.lastRunId === "string" ? candidate.lastRunId : undefined,
        todayKey: typeof candidate.todayKey === "string" ? candidate.todayKey : getDayKey(now),
        todayRunCount: typeof candidate.todayRunCount === "number" && candidate.todayRunCount >= 0
            ? candidate.todayRunCount
            : 0,
        consecutiveFailures: typeof candidate.consecutiveFailures === "number" && candidate.consecutiveFailures >= 0
            ? candidate.consecutiveFailures
            : 0,
        dormant: normalizeDormant(candidate.dormant),
        activeWorkCycleId: typeof candidate.activeWorkCycleId === "string" ? candidate.activeWorkCycleId : undefined,
        currentWorkspace: normalizeCurrentWorkspace(candidate.currentWorkspace),
    };
}
function normalizeCurrentWorkspace(value) {
    if (!value || typeof value !== "object")
        return undefined;
    const candidate = value;
    const runId = typeof candidate.runId === "string" ? candidate.runId : undefined;
    const cwd = typeof candidate.cwd === "string" ? candidate.cwd : undefined;
    const strategy = normalizeWorkspaceStrategy(candidate.strategy);
    if (!runId || !cwd || !strategy)
        return undefined;
    const rawMeta = candidate.metadata;
    const metadata = {};
    if (rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
        for (const [key, val] of Object.entries(rawMeta)) {
            if (typeof val === "string")
                metadata[key] = val;
        }
    }
    return { runId, cwd, strategy, metadata };
}
function normalizeWorkspaceStrategy(value) {
    if (value === "git-worktree" || value === "snapshot-copy")
        return value;
    return undefined;
}
function normalizeOutcome(value) {
    if (value === "executed" ||
        value === "no_plan" ||
        value === "failed" ||
        value === "result_unknown" ||
        value === "aborted") {
        return value;
    }
    return undefined;
}
function normalizeDormant(value) {
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const dormant = value;
    if (typeof dormant.since !== "string" || typeof dormant.lastBaselineAt !== "string") {
        return undefined;
    }
    return {
        since: dormant.since,
        lastBaselineAt: dormant.lastBaselineAt,
        lastChangeAt: typeof dormant.lastChangeAt === "string" ? dormant.lastChangeAt : undefined,
    };
}
function resetDailyBudgetIfNeeded(state, now) {
    const today = getDayKey(now);
    if (state.todayKey === today) {
        return state;
    }
    return { ...state, todayKey: today, todayRunCount: 0 };
}
