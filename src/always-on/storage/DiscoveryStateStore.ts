import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type {
  AlwaysOnCurrentWorkspaceRef,
  AlwaysOnDiscoveryOutcome,
  AlwaysOnDiscoveryState,
  WorkspaceStrategyId,
} from "../protocol/types.js";
import type { AlwaysOnPaths } from "./AlwaysOnPaths.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
import { assertLegacyMigrationComplete, readWithLegacyMigrationGuard } from "./LegacyWorkspaceMigration.js";

const stateMutationTails = new Map<string, Promise<void>>();

export function getDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function defaultDiscoveryState(now: Date): AlwaysOnDiscoveryState {
  return {
    schemaVersion: 1,
    todayKey: getDayKey(now),
    todayRunCount: 0,
    consecutiveFailures: 0,
  };
}

export class DiscoveryStateStore {
  constructor(private readonly paths: AlwaysOnPaths) {}

  async read(now: Date): Promise<AlwaysOnDiscoveryState> {
    return readWithLegacyMigrationGuard(this.paths, () => this.readUnlocked(now));
  }

  private async readUnlocked(now: Date): Promise<AlwaysOnDiscoveryState> {
    let raw: string;
    try {
      raw = await readFile(this.paths.stateFile, "utf-8");
    } catch (error) {
      logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:31 DiscoveryStateStore.read", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT" });
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return defaultDiscoveryState(now);
      }
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (caughtError) {
      logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:40 DiscoveryStateStore.read", caughtError, {  });
      throw new Error("Invalid Always-On state JSON; recovery is required.", { cause: caughtError });
    }
    return resetDailyBudgetIfNeeded(normalizeState(parsed, now), now);
  }

  async write(state: AlwaysOnDiscoveryState): Promise<void> {
    await withStoreWriteLock(this.paths.projectDir, async () => {
      await assertLegacyMigrationComplete(this.paths);
      await this.writeUnlocked(state);
    });
  }

  async markFireStarted(runId: string, now: Date): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(now, (current) => ({
      ...current,
      lastFireStartedAt: now.toISOString(),
      lastRunId: runId,
      todayKey: getDayKey(now),
      todayRunCount: current.todayRunCount + 1,
    }));
  }

  async markFireCompleted(input: {
    outcome: AlwaysOnDiscoveryOutcome;
    runId: string;
    planId?: string;
    now: Date;
  }): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(input.now, (current) => ({
      ...current,
      lastFireCompletedAt: input.now.toISOString(),
      lastFireOutcome: input.outcome,
      lastRunId: input.runId,
      lastPlanId: input.planId,
      consecutiveFailures: input.outcome === "failed" ? current.consecutiveFailures + 1 : 0,
    }));
  }

  async setActiveWorkCycleId(cycleId: string, now: Date): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(now, (current) => {
      const next: AlwaysOnDiscoveryState = {
        ...current,
        activeWorkCycleId: cycleId,
      };
      delete next.currentWorkspace;
      return next;
    });
  }

  async clearActiveWorkCycleId(now: Date, expectedCycleId?: string): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(now, (current) => {
      if (!current.activeWorkCycleId || (expectedCycleId !== undefined && current.activeWorkCycleId !== expectedCycleId)) {
        return current;
      }
      const next: AlwaysOnDiscoveryState = { ...current };
      delete next.activeWorkCycleId;
      return next;
    });
  }

  async setDormant(now: Date): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(now, (current) => ({
      ...current,
      dormant: {
        since: now.toISOString(),
        lastBaselineAt: now.toISOString(),
      },
    }));
  }

  async clearDormant(now: Date): Promise<AlwaysOnDiscoveryState> {
    return this.mutateState(now, (current) => {
      if (!current.dormant) {
        return current;
      }
      const next: AlwaysOnDiscoveryState = { ...current };
      delete next.dormant;
      return next;
    });
  }

  private async mutateState(
    now: Date,
    mutation: (current: AlwaysOnDiscoveryState) => AlwaysOnDiscoveryState,
  ): Promise<AlwaysOnDiscoveryState> {
    const key = resolve(this.paths.stateFile);
    const previous = stateMutationTails.get(key) ?? Promise.resolve();
    const operation = previous.catch(() => undefined).then(() => withStoreWriteLock(this.paths.projectDir, async () => {
      const current = await this.read(now);
      const next = mutation(current);
      if (next !== current) await this.writeUnlocked(next);
      return next;
    }));
    const tail = operation.then(() => undefined, () => undefined);
    stateMutationTails.set(key, tail);
    try { return await operation; }
    finally { if (stateMutationTails.get(key) === tail) stateMutationTails.delete(key); }
  }

  private async writeUnlocked(state: AlwaysOnDiscoveryState): Promise<void> {
    await mkdir(dirname(this.paths.stateFile), { recursive: true });
    await writeFile(this.paths.stateFile, JSON.stringify(state, null, 2), "utf-8");
  }
}

function normalizeState(value: unknown, now: Date): AlwaysOnDiscoveryState {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid Always-On state schema; recovery is required.");
  }
  const candidate = value as Partial<AlwaysOnDiscoveryState> & Record<string, unknown>;
  if (candidate.schemaVersion !== 1) {
    throw new Error("Unsupported Always-On state schema; recovery is required.");
  }
  return {
    schemaVersion: 1,
    lastFireStartedAt: typeof candidate.lastFireStartedAt === "string" ? candidate.lastFireStartedAt : undefined,
    lastFireCompletedAt:
      typeof candidate.lastFireCompletedAt === "string" ? candidate.lastFireCompletedAt : undefined,
    lastFireOutcome: normalizeOutcome(candidate.lastFireOutcome),
    lastPlanId: typeof candidate.lastPlanId === "string" ? candidate.lastPlanId : undefined,
    lastRunId: typeof candidate.lastRunId === "string" ? candidate.lastRunId : undefined,
    todayKey: typeof candidate.todayKey === "string" ? candidate.todayKey : getDayKey(now),
    todayRunCount:
      typeof candidate.todayRunCount === "number" && candidate.todayRunCount >= 0
        ? candidate.todayRunCount
        : 0,
    consecutiveFailures:
      typeof candidate.consecutiveFailures === "number" && candidate.consecutiveFailures >= 0
        ? candidate.consecutiveFailures
        : 0,
    dormant: normalizeDormant(candidate.dormant),
    activeWorkCycleId: typeof candidate.activeWorkCycleId === "string" ? candidate.activeWorkCycleId : undefined,
    currentWorkspace: normalizeCurrentWorkspace(candidate.currentWorkspace),
  };
}

function normalizeCurrentWorkspace(value: unknown): AlwaysOnCurrentWorkspaceRef | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Record<string, unknown>;
  const runId = typeof candidate.runId === "string" ? candidate.runId : undefined;
  const cwd = typeof candidate.cwd === "string" ? candidate.cwd : undefined;
  const strategy = normalizeWorkspaceStrategy(candidate.strategy);
  if (!runId || !cwd || !strategy) return undefined;
  const rawMeta = candidate.metadata;
  const metadata: Record<string, string> = {};
  if (rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
    for (const [key, val] of Object.entries(rawMeta as Record<string, unknown>)) {
      if (typeof val === "string") metadata[key] = val;
    }
  }
  return { runId, cwd, strategy, metadata };
}

function normalizeWorkspaceStrategy(value: unknown): WorkspaceStrategyId | undefined {
  if (value === "git-worktree" || value === "snapshot-copy") return value;
  return undefined;
}

function normalizeOutcome(value: unknown): AlwaysOnDiscoveryState["lastFireOutcome"] {
  if (
    value === "executed" ||
    value === "no_plan" ||
    value === "failed" ||
    value === "result_unknown" ||
    value === "aborted"
  ) {
    return value;
  }
  return undefined;
}

function normalizeDormant(value: unknown): AlwaysOnDiscoveryState["dormant"] {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const dormant = value as Record<string, unknown>;
  if (typeof dormant.since !== "string" || typeof dormant.lastBaselineAt !== "string") {
    return undefined;
  }
  return {
    since: dormant.since,
    lastBaselineAt: dormant.lastBaselineAt,
    lastChangeAt: typeof dormant.lastChangeAt === "string" ? dormant.lastChangeAt : undefined,
  };
}

function resetDailyBudgetIfNeeded(
  state: AlwaysOnDiscoveryState,
  now: Date,
): AlwaysOnDiscoveryState {
  const today = getDayKey(now);
  if (state.todayKey === today) {
    return state;
  }
  return { ...state, todayKey: today, todayRunCount: 0 };
}
