import { logCaughtError } from "../diagnostics/catchLog.js";
import { promises as globalFs } from "node:fs";
import path from "node:path";
import { getBackupFileName } from "./backupNaming.js";
import type { FileHistoryBackup, FileHistoryBackupStorage } from "./types.js";
import type { FileHistoryFsPort } from "./FileHistoryFsPort.js";

export type CreateBackupOptions = {
  fs?: FileHistoryFsPort;
  filePath: string;
  version: number;
  backupDir: string;
  /** Files larger than this return an explicitly unavailable backup. */
  maxFileBytes?: number;
  now?: () => Date;
  /** Optional host-owned byte store. Omitting it preserves filesystem backup files. */
  backupStorage?: FileHistoryBackupStorage;
};

export type CreateBackupResult = {
  backup: FileHistoryBackup;
  /** Set when the file was skipped because it exceeded `maxFileBytes`. */
  oversize?: boolean;
};

/**
 * F3 — create a session-scoped backup of `filePath`:
 *
 *   1. `stat` the file. ENOENT → return a "null backup" marker (F11). The
 *      file genuinely doesn't exist; rewind will translate this into an
 *      `unlink`.
 *   2. Files exceeding `maxFileBytes` are marked unavailable; rewind skips
 *      them without treating their existing contents as originally absent.
 *   3. Lazy `mkdir` the backup directory.
 *   4. `copyFile` (async) to `<backupDir>/<sha16(filePath)>@v<version>`.
 *   5. Preserve the original mode via explicit `chmod` (F10).
 */
export async function createBackup(
  options: CreateBackupOptions,
): Promise<CreateBackupResult> {
  const now = options.now ?? (() => new Date());
  const fs = options.fs ?? globalFs;
  let stat;
  try {
    stat = await fs.stat(options.filePath);
  } catch (err) {
    logCaughtError("src/session/filesystem/createBackup.ts:46 createBackup", err, {  }, { expected: isNotFoundError(err) });
    if (isNotFoundError(err)) {
      return {
        backup: { backupFileName: null, version: options.version, backupTime: now() },
      };
    }
    throw err;
  }
  if (!stat.isFile()) {
    return {
      backup: { backupFileName: null, unavailableReason: "not_file", version: options.version, backupTime: now() },
    };
  }
  const cap = options.maxFileBytes ?? 10 * 1024 * 1024;
  if (stat.size > cap) {
    return {
      backup: { backupFileName: null, unavailableReason: "oversize", version: options.version, backupTime: now() },
      oversize: true,
    };
  }

  const backupFileName = getBackupFileName(options.filePath, options.version);
  if (options.backupStorage) {
    await options.backupStorage.write(backupFileName, await fs.readFile(options.filePath));
  } else {
    const backupPath = path.join(options.backupDir, backupFileName);
    await fs.mkdir(options.backupDir, { recursive: true });
    await fs.copyFile(options.filePath, backupPath);
    if (process.platform !== "win32") {
      await fs.chmod(backupPath, stat.mode & 0o777);
    }
  }

  return {
    backup: {
      backupFileName,
      version: options.version,
      backupTime: now(),
      mode: stat.mode,
    },
  };
}

function isNotFoundError(err: unknown): boolean {
  return Boolean(
    err && typeof err === "object" && (err as NodeJS.ErrnoException).code === "ENOENT",
  );
}
