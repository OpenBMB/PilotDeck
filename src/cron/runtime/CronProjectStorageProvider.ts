import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { resolve } from "node:path";
import { migrateCronStores } from "../storage/CronStoreMigration.js";
import { resolveCronPaths, type CronPaths } from "../storage/CronPaths.js";
import { CronTaskStore } from "../storage/CronTaskStore.js";
import type { DomainModuleAssemblySnapshot } from '../../agent/runtime/DomainModuleAssembly.js';
import { nativeAutomationStorageAssembly } from '../../always-on/runtime/NativeAutomationStorageAssembly.js';

/** Operations the Cron runtime, scheduler, and run projection actually consume. */
export type CronTaskStorePort = Pick<
  CronTaskStore,
  | "listTasks"
  | "putTask"
  | "updateTask"
  | "deleteTask"
  | "appendRun"
  | "listRuns"
  | "appendRunEvent"
> & Partial<Pick<CronTaskStore, "withTaskExecutionLock">>;

export type CronProjectStorageProviderInput = {
  pilotHome: string;
  projectKey: string;
};

export type CronProjectStorage = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  paths: CronPaths;
  taskStore: CronTaskStorePort;
};

export type CronProjectStorageLogger = {
  info: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
};

/**
 * Project durable-record Definition for Cron.
 *
 * The provider owns storage selection, legacy migration, and restart-time
 * project discovery. Scheduler timing, active runs, Gateway turns, and
 * session overrides stay in CronRuntime/CronManager.
 */
export type CronProjectStorageProvider = {
  getModuleAssemblySnapshot?(): DomainModuleAssemblySnapshot;
  create(input: CronProjectStorageProviderInput): CronProjectStorage;
  migrateLegacy(input: { pilotHome: string; logger?: CronProjectStorageLogger }): Promise<void>;
  listProjectKeys(input: { pilotHome: string; logger?: CronProjectStorageLogger }): Promise<string[]>;
  recordProjectKey(input: CronProjectStorageProviderInput): Promise<void>;
};

/** Native filesystem provider preserving the existing Cron file layout. */
export function createNativeCronProjectStorageProvider(): CronProjectStorageProvider {
  let assembly: DomainModuleAssemblySnapshot;
  const provider: CronProjectStorageProvider = {
    getModuleAssemblySnapshot: () => assembly,
    create(input) {
      const paths = resolveCronPaths(input);
      const taskStore = new CronTaskStore(paths);
      const moduleAssembly = nativeAutomationStorageAssembly({ moduleId: 'CronTaskStorePort', value: taskStore,
        projectKey: resolve(input.projectKey), methods: ['listTasks', 'putTask', 'updateTask', 'deleteTask', 'appendRun', 'listRuns', 'appendRunEvent', 'withTaskExecutionLock'],
        capabilities: ['withTaskExecutionLock'], dependencies: assembly,
        state: [{ entity: 'cron.task', field: 'task/run/event files', kind: 'authority', source: paths.projectDir,
          revision: 'task revision; persisted runId/event ordinal', persistenceOwner: 'native CronTaskStore' }],
        lifecycle: { activate: 'Native store construction opens no persistent handle', ready: 'Original read validates native records',
          stopAccepting: 'CronRuntime admission guard', drain: 'Original owner awaits store operations and active execution callbacks',
          dispose: 'Each SQLite mutation/execution transaction rolls back and closes in finally; store owns no open handle',
          rollback: 'Original file operation cleanup and SQLite finally; JSON files are not a multi-file transaction' } });
      return { paths, taskStore, moduleAssembly };
    },
    async migrateLegacy(input) {
      await migrateCronStores(input);
    },
    async listProjectKeys(input) {
      return discoverNativeCronProjectKeys(input.pilotHome, input.logger);
    },
    async recordProjectKey(input) {
      const paths = resolveCronPaths(input);
      await mkdir(paths.projectDir, { recursive: true });
      await writeFile(resolve(paths.projectDir, ".cwd"), `${resolve(input.projectKey)}\n`, "utf-8");
    },
  };
  assembly = nativeAutomationStorageAssembly({ moduleId: 'CronProjectStorageProvider', value: provider,
    methods: ['create', 'migrateLegacy', 'listProjectKeys', 'recordProjectKey'], state: [],
    lifecycle: { activate: 'Select native path/store factory', ready: 'Manager owns migration and project discovery',
      stopAccepting: 'Manager admission guard', drain: 'Manager awaits original operations',
      dispose: 'Factory owns no persistent handles', rollback: 'Original migration/write refusal propagates to Manager' } });
  return provider;
}

async function discoverNativeCronProjectKeys(
  pilotHome: string,
  logger?: CronProjectStorageLogger,
): Promise<string[]> {
  const projectsDir = resolve(pilotHome, "cron", "projects");
  let entries: Dirent<string>[];
  try {
    entries = await readdir(projectsDir, { withFileTypes: true });
  } catch (error) {
    logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:78 discoverNativeCronProjectKeys", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT", logger: logger });
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const projectKeys = new Set<string>();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const projectDir = resolve(projectsDir, entry.name);
    await collectProjectKeysFromTasks(projectDir, projectKeys, logger);
    await collectProjectKeysFromRuns(projectDir, projectKeys, logger);
    try {
      const marker = (await readFile(resolve(projectDir, ".cwd"), "utf-8")).trim();
      if (marker) projectKeys.add(resolve(marker));
    } catch (error) {
      logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:91 discoverNativeCronProjectKeys", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT", logger: logger });
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return [...projectKeys].sort();
}

async function collectProjectKeysFromTasks(
  projectDir: string,
  projectKeys: Set<string>,
  logger?: CronProjectStorageLogger,
): Promise<void> {
  try {
    const raw = await readFile(resolve(projectDir, "tasks.json"), "utf-8");
    const parsed = JSON.parse(raw) as { tasks?: Array<{ projectKey?: unknown }> };
    for (const task of parsed.tasks ?? []) {
      if (typeof task.projectKey === "string" && task.projectKey.trim()) {
        projectKeys.add(resolve(task.projectKey));
      }
    }
  } catch (error) {
    logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:111 collectProjectKeysFromTasks", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT", logger: logger });
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {

    }
  }
}

async function collectProjectKeysFromRuns(
  projectDir: string,
  projectKeys: Set<string>,
  logger?: CronProjectStorageLogger,
): Promise<void> {
  try {
    const raw = await readFile(resolve(projectDir, "run-history.jsonl"), "utf-8");
    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;
      try {
        const run = JSON.parse(line) as { projectKey?: unknown };
        if (typeof run.projectKey === "string" && run.projectKey.trim()) {
          projectKeys.add(resolve(run.projectKey));
        }
      } catch (caughtError) {
        logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:135 collectProjectKeysFromRuns", caughtError, {  }, { logger: logger });
        // Preserve unreadable migration leftovers while scanning valid lines.
      }
    }
  } catch (error) {
    logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:139 collectProjectKeysFromRuns", error, {  }, { expected: (error as NodeJS.ErrnoException | null)?.code === "ENOENT", logger: logger });
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {

    }
  }
}
