import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  collectOutputFiles,
  putFile,
  snapshot,
  textMaterial,
} from "./workspace.js";
import { runPosixCommand } from "./posixCommand.js";
import { runWindowsCommand, windowsHelper } from "./windowsCommand.js";

const windows = process.platform === "win32";
const tempParent = process.platform === "darwin" ? "/private/tmp" : tmpdir();
const run = windows ? runWindowsCommand : runPosixCommand;
export const commandDialect = windows
  ? "Use Windows cmd.exe syntax and node for scripts."
  : "Use /bin/sh syntax and node for scripts.";

export const unavailableCommandMessage =
  process.platform === "linux"
    ? "Isolated commands are unavailable. The Linux host must allow bubblewrap to create private namespaces."
    : windows
      ? "Isolated commands are unavailable. The packaged Windows sandbox and its startup check must succeed."
      : "Isolated commands are unavailable. The system sandbox must pass its startup check.";

let probe: Promise<boolean> | undefined;
let retryAfter = 0;
export function isolatedCommandsAvailable(): Promise<boolean> {
  if (probe && Date.now() < retryAfter) return probe;
  retryAfter = Infinity;
  probe = (async () => {
    const binary = windows
      ? windowsHelper()
      : process.platform === "darwin"
        ? "/usr/bin/sandbox-exec"
        : process.platform === "linux"
          ? "/usr/bin/bwrap"
          : "";
    if (!binary || !existsSync(binary)) return false;
    const root = await mkdtemp(join(tempParent, "pilotdeck-command-probe-"));
    try {
      const dir = await realpath(root);
      await mkdir(join(dir, ".tmp"));
      const result = await run(
        dir,
        'node -p "40+2"',
        AbortSignal.timeout(20000),
      );
      return result.passed && /(?:^|\n)42\r?(?:\n|$)/.test(result.log);
    } finally {
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 12,
        retryDelay: 50,
      });
    }
  })()
    .catch(() => false)
    .then((ok) => {
      if (!ok) retryAfter = Date.now() + 30000;
      return ok;
    });
  return probe;
}

/** Checks use a throwaway copy. Even pwd / stack traces cannot reveal the host project path. */
export async function runIsolatedCommand(
  files: ReadonlyMap<string, Buffer>,
  command: string,
  signal?: AbortSignal,
  outputPaths: readonly string[] = [],
  outputDirectories: readonly string[] = [],
  allWorkspaceOutputs = false,
  trackWorkspaceChanges = false,
): Promise<{
  passed: boolean;
  log: string;
  outputs: Map<string, Buffer>;
  removed: string[];
}> {
  if (!(await isolatedCommandsAvailable()))
    throw new Error(unavailableCommandMessage);
  signal?.throwIfAborted();
  const dir = await realpath(
    await mkdtemp(join(tempParent, "pilotdeck-check-")),
  );
  try {
    for (const [name, bytes] of files) {
      if (name.split("/")[0].toLowerCase() === ".tmp")
        throw new Error("Reserved command workspace name.");
      await putFile(dir, name, bytes);
    }
    await mkdir(join(dir, ".tmp"), { recursive: true });
    const result = await run(dir, command, signal);
    signal?.throwIfAborted();
    const outputs = new Map<string, Buffer>();
    const removed: string[] = [];
    if (result.passed || trackWorkspaceChanges) {
      const discovered = await collectOutputFiles(
        dir,
        allWorkspaceOutputs || trackWorkspaceChanges
          ? (await readdir(dir)).filter((name) => name.toLowerCase() !== ".tmp")
          : outputDirectories,
      );
      const finalPaths = new Set(discovered);
      if (trackWorkspaceChanges) {
        for (const name of files.keys())
          if (!finalPaths.has(name)) removed.push(name);
      } else {
        for (const name of outputPaths) finalPaths.add(name);
      }
      let outputBytes = 0;
      for (const p of finalPaths) {
        const bytes = await snapshot(
          dir,
          p,
          Math.max(512 * 1024, files.get(p)?.length ?? 0),
        );
        if (bytes && !files.get(p)?.equals(bytes)) {
          if (!trackWorkspaceChanges) textMaterial(bytes);
          outputBytes += bytes.length;
          if (outputs.size >= 128 || outputBytes > 8 * 1024 * 1024)
            throw new Error("Output change set exceeds workspace limits.");
          outputs.set(p, bytes);
        }
      }
    }
    return { ...result, outputs, removed };
  } finally {
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 12,
      retryDelay: 50,
    });
  }
}
