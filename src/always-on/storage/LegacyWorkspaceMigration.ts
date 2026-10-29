import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { AlwaysOnPaths } from "./AlwaysOnPaths.js";

type MigrationFile = { before: string | null; after: string | null };
export type LegacyWorkspaceMigration = {
  schemaVersion: 1;
  status: "prepared" | "committed";
  cycleId: string;
  files: { state: MigrationFile; plans: MigrationFile; cycles: MigrationFile };
};

export function legacyWorkspaceMigrationPath(paths: AlwaysOnPaths): string {
  return join(paths.projectDir, "legacy-workspace-migration.json");
}

export async function readOptionalMigrationFile(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf-8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readLegacyWorkspaceMigration(
  paths: AlwaysOnPaths,
): Promise<LegacyWorkspaceMigration | undefined> {
  const raw = await readOptionalMigrationFile(legacyWorkspaceMigrationPath(paths));
  if (raw === null) return undefined;
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object") throw new Error("Invalid Always-On migration record.");
  const candidate = value as Partial<LegacyWorkspaceMigration>;
  if (candidate.schemaVersion !== 1 || !["prepared", "committed"].includes(candidate.status ?? "")
    || typeof candidate.cycleId !== "string" || !candidate.cycleId || !candidate.files) {
    throw new Error("Unsupported Always-On migration record; recovery is required.");
  }
  for (const key of ["state", "plans", "cycles"] as const) {
    const file = candidate.files[key];
    if (!file || !(typeof file.after === "string" || (key === "plans" && file.after === null && file.before === null))
      || !(file.before === null || typeof file.before === "string")) {
      throw new Error("Invalid Always-On migration file history; recovery is required.");
    }
    if (file.after === null) continue;
    const target = JSON.parse(file.after) as Record<string, unknown> | null;
    if (!target || target.schemaVersion !== 1) throw new Error("Unsupported Always-On migration target schema.");
    if (key === "cycles") {
      if (!Array.isArray(target.cycles) || !target.cycles.some(cycle => cycle?.id === candidate.cycleId)) {
        throw new Error("Always-On migration target cycle is missing.");
      }
    } else if (key === "plans") {
      if (!Array.isArray(target.plans)) throw new Error("Invalid Always-On migration target plans.");
    } else if (target.activeWorkCycleId !== candidate.cycleId || target.currentWorkspace !== undefined) {
      throw new Error("Invalid Always-On migration target state linkage.");
    }
  }
  return candidate as LegacyWorkspaceMigration;
}

/** Reject an interrupted publication, including one that began during the read. */
export async function readWithLegacyMigrationGuard<T>(
  paths: AlwaysOnPaths,
  read: () => Promise<T>,
): Promise<T> {
  const before = await readOptionalMigrationFile(legacyWorkspaceMigrationPath(paths));
  await assertLegacyMigrationComplete(paths);
  const result = await read();
  const after = await readOptionalMigrationFile(legacyWorkspaceMigrationPath(paths));
  if (before !== after) throw new Error("Always-On migration changed during read; retry is required.");
  return result;
}

export async function assertLegacyMigrationComplete(paths: AlwaysOnPaths): Promise<void> {
  if ((await readLegacyWorkspaceMigration(paths))?.status === "prepared") {
    throw new Error("Always-On workspace migration is incomplete; restart to recover before accessing records.");
  }
}

/** Caller owns the project store lock. Original bytes stay in the committed record. */
export async function publishLegacyWorkspaceMigration(
  paths: AlwaysOnPaths,
  migration: LegacyWorkspaceMigration,
): Promise<void> {
  const targets = {state: paths.stateFile, plans: paths.planIndexFile, cycles: paths.cycleIndexFile};
  // Validate every target before changing any: recovery must not overwrite another edit.
  for (const key of ["state", "plans", "cycles"] as const) {
    const current = await readOptionalMigrationFile(targets[key]);
    const file = migration.files[key];
    if (current !== file.before && current !== file.after) {
      throw new Error(`Always-On migration ${key} changed outside the prepared publication; recovery is required.`);
    }
  }
  for (const key of ["cycles", "state", "plans"] as const) {
    const after = migration.files[key].after;
    if (after !== null && await readOptionalMigrationFile(targets[key]) !== after) {
      await replaceFile(targets[key], after);
    }
  }
  await writeLegacyWorkspaceMigration(paths, {...migration, status: "committed"});
}

export async function writeLegacyWorkspaceMigration(
  paths: AlwaysOnPaths,
  migration: LegacyWorkspaceMigration,
): Promise<void> {
  await replaceFile(legacyWorkspaceMigrationPath(paths), JSON.stringify(migration, null, 2));
}

async function replaceFile(file: string, bytes: string): Promise<void> {
  await mkdir(dirname(file), {recursive: true});
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, {encoding: "utf-8", flag: "wx"});
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
