import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";
import type { DiscoveryPlanIndex, DiscoveryPlanRecord, DiscoveryPlanStatus } from "../protocol/types.js";
import { planMarkdownPath, type AlwaysOnPaths } from "./AlwaysOnPaths.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
import { assertLegacyMigrationComplete, readWithLegacyMigrationGuard } from "./LegacyWorkspaceMigration.js";

const DEFAULT_INDEX: DiscoveryPlanIndex = { schemaVersion: 1, plans: [] };
const indexMutationTails = new Map<string, Promise<void>>();

export class DiscoveryPlanStore {
  constructor(private readonly paths: AlwaysOnPaths) {}

  async readIndex(): Promise<DiscoveryPlanIndex> {
    return readWithLegacyMigrationGuard(this.paths, () => this.readIndexUnlocked());
  }

  private async readIndexUnlocked(): Promise<DiscoveryPlanIndex> {
    let raw: string;
    try {
      raw = await readFile(this.paths.planIndexFile, "utf-8");
    } catch (error) {
      logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:15 DiscoveryPlanStore.readIndex", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT" });
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return cloneIndex(DEFAULT_INDEX);
      }
      throw error;
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.schemaVersion === 1 && Array.isArray(parsed.plans)) {
        if (!parsed.plans.every((record: unknown) => record && typeof record === "object"
          && ["ready", "executing", "completed", "completed_no_report", "failed", "result_unknown", "archived"].includes((record as DiscoveryPlanRecord).status))) {
          throw new Error("Unsupported Always-On plan status; recovery is required.");
        }
        return parsed as DiscoveryPlanIndex;
      }
    } catch (caughtError) {
      logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:26 DiscoveryPlanStore.readIndex", caughtError, {  });
      throw new Error("Invalid Always-On plan index JSON; recovery is required.", { cause: caughtError });
    }
    throw new Error("Unsupported Always-On plan index schema; recovery is required.");
  }

  async writeIndex(index: DiscoveryPlanIndex): Promise<void> {
    await withStoreWriteLock(this.paths.projectDir, async () => {
      await assertLegacyMigrationComplete(this.paths);
      await this.writeIndexUnlocked(index);
    });
  }

  protected async writeIndexUnlocked(index: DiscoveryPlanIndex): Promise<void> {
    await mkdir(dirname(this.paths.planIndexFile), { recursive: true });
    await writeFile(this.paths.planIndexFile, JSON.stringify(index, null, 2), "utf-8");
  }

  async writePlanMarkdown(planId: string, markdown: string): Promise<string> {
    const filePath = planMarkdownPath(this.paths, planId);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, markdown, "utf-8");
    return filePath;
  }

  async readPlanMarkdown(planId: string): Promise<string | undefined> {
    const filePath = planMarkdownPath(this.paths, planId);
    try {
      return await readFile(filePath, "utf-8");
    } catch (error) {
      logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:48 DiscoveryPlanStore.readPlanMarkdown", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT" });
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return undefined;
      }
      throw error;
    }
  }

  async upsert(record: DiscoveryPlanRecord): Promise<DiscoveryPlanRecord> {
    return this.mutateIndex(async (index) => {
      const existingIndex = index.plans.findIndex((entry) => entry.id === record.id);
      const stored = freezeRecord(toRelativePaths(record, this.paths));
      if (existingIndex >= 0) index.plans[existingIndex] = stored;
      else index.plans.push(stored);
      await this.writeIndexUnlocked(index);
      return stored;
    });
  }

  async updateStatus(
    planId: string,
    update: {
      status?: DiscoveryPlanStatus;
      reportFilePath?: string;
      workCycleId?: string;
    },
  ): Promise<DiscoveryPlanRecord | undefined> {
    return this.mutateIndex((index) => this.updateStatusInIndex(index, planId, update));
  }

  /** Used by WorkCycleStore while its project store lock is already held. */
  async updateStatusWithHeldStoreLock(
    planId: string,
    update: {
      status?: DiscoveryPlanStatus;
      reportFilePath?: string;
      workCycleId?: string;
    },
  ): Promise<DiscoveryPlanRecord | undefined> {
    return this.updateStatusInIndex(await this.readIndex(), planId, update);
  }

  private async updateStatusInIndex(
    index: DiscoveryPlanIndex,
    planId: string,
    update: {
      status?: DiscoveryPlanStatus;
      reportFilePath?: string;
      workCycleId?: string;
    },
  ): Promise<DiscoveryPlanRecord | undefined> {
    const target = index.plans.find((entry) => entry.id === planId);
    if (!target) return undefined;
    if (update.status !== undefined) {
      target.status = update.status;
      const raw = target as Record<string, unknown>;
      if ("executionStatus" in raw && (update.status === "completed" || update.status === "completed_no_report" || update.status === "failed")) {
        raw.executionStatus = update.status;
      }
    }
    if (update.reportFilePath !== undefined) target.reportFilePath = relativeIfInsideRoot(update.reportFilePath, this.paths.projectDir);
    if (update.workCycleId !== undefined) {
      target.workCycleId = update.workCycleId;
      delete target.workspace;
    }
    await this.writeIndexUnlocked(index);
    return target;
  }

  async getRecord(planId: string): Promise<DiscoveryPlanRecord | undefined> {
    const index = await this.readIndex();
    return index.plans.find((entry) => entry.id === planId);
  }

  private async mutateIndex<T>(mutation: (index: DiscoveryPlanIndex) => Promise<T>): Promise<T> {
    const key = this.paths.planIndexFile;
    const previous = indexMutationTails.get(key) ?? Promise.resolve();
    const operation = previous.catch(() => undefined).then(() => withStoreWriteLock(this.paths.projectDir, async () => mutation(await this.readIndex())));
    const tail = operation.then(() => undefined, () => undefined);
    indexMutationTails.set(key, tail);
    try { return await operation; }
    finally { if (indexMutationTails.get(key) === tail) indexMutationTails.delete(key); }
  }
}

function cloneIndex(index: DiscoveryPlanIndex): DiscoveryPlanIndex {
  return { schemaVersion: 1, plans: index.plans.map((entry) => ({ ...entry })) };
}

function toRelativePaths(record: DiscoveryPlanRecord, paths: AlwaysOnPaths): DiscoveryPlanRecord {
  return {
    ...record,
    planFilePath: relativeIfInsideRoot(record.planFilePath, paths.projectDir),
    reportFilePath: record.reportFilePath
      ? relativeIfInsideRoot(record.reportFilePath, paths.projectDir)
      : undefined,
  };
}

function relativeIfInsideRoot(filePath: string, root: string): string {
  const rel = relative(root, filePath);
  if (rel.startsWith("..") || rel === "") {
    return filePath;
  }
  return rel;
}

function freezeRecord(record: DiscoveryPlanRecord): DiscoveryPlanRecord {
  return { ...record };
}
