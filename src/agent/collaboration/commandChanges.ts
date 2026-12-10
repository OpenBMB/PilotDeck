import { lstat, rmdir, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { putFile, safePath, scopesOverlap, snapshot } from "./workspace.js";
import type { WorkerTask } from "./worker.js";

export function workingFiles(
  job: Pick<WorkerTask, "generated" | "approved" | "removed">,
) {
  const files = new Map([...job.approved, ...job.generated]);
  for (const path of job.removed ?? []) files.delete(path);
  return files;
}

async function removeAndPrune(root: string, path: string) {
  let target = await safePath(root, path);
  await unlink(target);
  for (let i = 1; i < path.split("/").length; i++) {
    target = dirname(target);
    try {
      await rmdir(target);
    } catch {
      // Empty directories are optional. A later write still has to verify its
      // actual destination; an unremovable or nonempty directory stays intact.
      break;
    }
  }
}

// Apply a collected command under serialized tool ownership. Validate the whole
// change set first. Preserve unrelated files (including later material grants).
type CommandWorkspace = Pick<
  WorkerTask,
  | "approved"
  | "generated"
  | "removed"
  | "baseline"
  | "root"
  | "phase"
  | "outputs"
  | "outputDirectories"
  | "controller"
>;
export async function applyCommandChanges(
  job: CommandWorkspace,
  original: Map<string, Buffer>,
  outputs: Map<string, Buffer>,
  deleted: string[],
  checkpoint: () => Promise<void>,
) {
  if (!outputs.size && !deleted.length) return;
  const before = workingFiles(job);
  const generated = new Map(job.generated),
    removed = new Set(job.removed),
    baseline = new Map(job.baseline);
  for (const name of [...deleted, ...outputs.keys()]) {
    if (original.get(name) !== before.get(name))
      throw new Error("A staged output changed while the command ran.");
  }
  const remaining = new Set(before.keys());
  for (const name of deleted) {
    remaining.delete(name);
    generated.delete(name);
    if (job.approved.has(name)) removed.add(name);
  }
  for (const [name, bytes] of outputs) {
    if (
      job.phase !== "execute" &&
      job.phase !== "prepare" &&
      !job.outputs.includes(name) &&
      !job.outputDirectories?.some((dir) => name.startsWith(dir + "/"))
    )
      throw new Error("Path is outside the assigned outputs.");
    if ([...remaining].some((p) => p !== name && scopesOverlap(p, name)))
      throw new Error("Conflicting output name.");
    remaining.add(name);
    generated.set(name, bytes);
    removed.delete(name);
    if (!baseline.has(name)) baseline.set(name, null);
  }
  if (
    generated.size > 128 ||
    [...generated.values()].reduce((n, b) => n + b.length, 0) > 8 * 1024 * 1024
  )
    throw new Error("Staged outputs exceed the workspace limit.");
  job.controller.signal.throwIfAborted();
  const oldState = {
    generated: job.generated,
    removed: job.removed,
    baseline: job.baseline,
  };
  let saving = false;
  const written: string[] = [],
    erased: string[] = [];
  try {
    for (const name of deleted) {
      const disk = await snapshot(job.root, name);
      if (!disk || !before.get(name)?.equals(disk))
        throw new Error("Sandbox file changed on disk.");
      await removeAndPrune(job.root, name);
      erased.push(name);
    }
    for (const [name, bytes] of outputs) {
      const path = await safePath(job.root, name);
      const stat = await lstat(path).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== "ENOENT") throw e;
      });
      if (stat) {
        const disk = stat.isFile() ? await snapshot(job.root, name) : undefined;
        if (!disk || !before.get(name)?.equals(disk))
          throw new Error("Sandbox destination changed on disk.");
      } else if (before.has(name))
        throw new Error("Sandbox destination was removed on disk.");
      await putFile(job.root, name, bytes);
      written.push(name);
    }
    job.controller.signal.throwIfAborted();
    Object.assign(job, { generated, removed: [...removed], baseline });
    saving = true;
    await checkpoint();
  } catch (error) {
    Object.assign(job, oldState);
    for (const name of written.reverse()) {
      const previous = before.get(name);
      if (previous) await putFile(job.root, name, previous);
      else await removeAndPrune(job.root, name);
    }
    for (const name of erased) await putFile(job.root, name, before.get(name)!);
    if (saving) {
      try {
        await checkpoint();
      } catch (recoveryError) {
        throw new AggregateError(
          [error, recoveryError],
          "Could not restore the previous command checkpoint.",
        );
      }
    }
    throw error;
  }
}
