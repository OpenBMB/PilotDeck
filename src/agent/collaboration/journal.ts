import { readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { digest, relativeName, sandboxRoot, snapshot } from "./workspace.js";
import type { WorkerTask } from "./worker.js";

export type TaskRecord = {
  requiresCheck?: boolean;
  lastCheck?: WorkerTask["lastCheck"];
  releases: string[];
  assignmentDigest: string;
  id: string;
  key: string;
  role: WorkerTask["role"];
  description: string;
  state: WorkerTask["state"] | "publishing";
  turn: string;
  providerModel: string;
  outputs: string[];
  baseline: Record<string, string | null>;
  generated: Record<string, string>;
  materials: Record<string, string>;
  depends: string[];
  report: string;
};

/** Keep authority for recovery in session storage; project sandbox manifests are for inspection. */
export class CollaborationJournal {
  private tail: Promise<void> = Promise.resolve();
  private readonly records = new Map<string, TaskRecord>();
  constructor(private readonly path?: string) {}
  async load() {
    if (!this.path) return;
    let raw: string;
    try {
      raw = await readFile(this.path, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
      throw e;
    }
    for (const row of JSON.parse(raw) as TaskRecord[])
      if (/^[0-9a-f-]{36}$/.test(row.id)) this.records.set(row.id, row);
  }
  store(row: TaskRecord) {
    this.records.set(row.id, row);
    if (!this.path) return Promise.resolve();
    const records = [...this.records.values()].slice(-100);
    const body = JSON.stringify(records),
      path = this.path;
    const persist = async () => {
      const temp = path + "." + randomUUID();
      await writeFile(temp, body, { flag: "wx", mode: 0o600 });
      await rename(temp, path);
    };
    this.tail = this.tail.then(persist, persist);
    return this.tail;
  }
  unfinished(turn: string) {
    return [...this.records.values()].filter(
      (r) =>
        r.turn !== turn &&
        !["failed", "accepted", "cancelled"].includes(r.state),
    );
  }
  async restore(
    project: string,
    id: string,
    turn: string,
  ): Promise<WorkerTask> {
    const row = this.unfinished(turn).find((r) => r.id === id);
    if (!row || !["publishing", "review"].includes(row.state))
      throw new Error(
        "No completed proposal to restore. Reassign interrupted execution.",
      );
    if (row.requiresCheck && !row.lastCheck?.passed)
      throw new Error("The persisted proposal has no successful verification.");
    const root = join(await sandboxRoot(project, row.id), "workspace");
    const generated = new Map<string, Buffer>(),
      baseline = new Map<string, string | null>();
    for (const p of row.outputs) {
      relativeName(p);
      const bytes = await snapshot(root, p);
      if (!bytes || digest(bytes) !== row.generated[p])
        throw new Error(
          "Staged output no longer matches the recorded proposal.",
        );
      const existing = await snapshot(project, p),
        current = existing ? digest(existing) : null;
      if (row.state === "publishing" && current === row.generated[p]) continue;
      if (current !== row.baseline[p])
        throw new Error(
          "Project changed since the proposal. Review and reassign.",
        );
      generated.set(p, bytes);
      baseline.set(p, current);
    }
    const approved = new Map<string, Buffer>();
    for (const [name, hash] of Object.entries(row.materials)) {
      if (row.generated[name]) continue;
      const bytes = await snapshot(root, name);
      if (!bytes || digest(bytes) !== hash)
        throw new Error("Reviewed material changed after interruption.");
      approved.set(name, bytes);
    }
    return {
      id: row.id,
      key: row.key,
      role: row.role,
      description: row.description,
      state: "review",
      prompt: "",
      depends: [],
      outputs: [...generated.keys()],
      requiresCheck: row.state !== "publishing" && row.requiresCheck,
      lastCheck: row.lastCheck,
      report: row.report,
      approved,
      generated,
      baseline,
      controller: new AbortController(),
      root,
    };
  }
}
