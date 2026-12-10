import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { TaskRecord } from "./journal.js";
import { digest, relativeName, snapshot } from "./workspace.js";

export async function readWorkerSnapshot(
  journalPath: string, project: string, input: { subagentId: string; source: "material" | "sandbox"; path: string },
): Promise<Buffer | undefined> {
  if (!["material", "sandbox"].includes(input.source) || typeof input.path !== "string") return;
  const name = relativeName(input.path);
  const rows: TaskRecord[] = JSON.parse(await readFile(journalPath, "utf8").catch(error => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  }));
  let row = rows.find(r => r.id === input.subagentId);
  if (!row) return;
  if (row.phase === "prepare") {
    if (input.source !== "material" || !row.releasedFiles?.includes(name)) return;
    // Early preparation workers stored the released material with their cloud worker.
    if (!row.sandboxId) row = rows.find(r => r.role === "cloud" && r.parents?.includes(input.subagentId));
  } else if (row.role !== "cloud") return;
  if (!row) return;
  const hashes = input.source === "material" ? row.materials : row.generated;
  const hash = Object.hasOwn(hashes, name) ? hashes[name] : undefined;
  const sandboxId = row.sandboxId ?? row.id;
  if (!hash || !/^[a-f0-9]{64}$/.test(hash) || !/^[a-f0-9-]{36}$/.test(sandboxId)) return;

  const checked = async (root: string, path: string) => {
    const bytes = await snapshot(root, path, 8 * 1024 * 1024).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return undefined;
    });
    return bytes && digest(bytes) === hash ? bytes : undefined;
  };
  const saved = await checked(journalPath + ".inputs", hash);
  if (saved) return saved;
  // A live or historical sandbox may still contain this version. Never substitute a project file.
  const root = join(await realpath(row.workspaceCwd ?? project), ".pilotdeck", "sandboxes", sandboxId);
  return checked(row.sandboxId ? root : join(root, input.source === "material" ? "inputs" : "workspace"), name);
}
