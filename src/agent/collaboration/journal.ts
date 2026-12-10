import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { digest, relativeName, sandboxRoot, snapshot } from "./workspace.js";
import type { WorkerTask } from "./worker.js";

export type TaskRecord = {
  workspaceCwd?: string;
  phase?: WorkerTask["phase"];
  sandboxId?: string;
  outgoingPrompt?: string;
  removed?: string[];
  writeIntent?: WorkerTask["writeIntent"];
  parents?: string[];
  grant?: string;
  published?: string[];
  decision?: WorkerTask["decision"];
  releasedFiles?: string[];
  delivery?: WorkerTask["delivery"];
  materialTarget?: string;
  checkpoint?: {
    prompt: string;
    notes: string[];
    updates: NonNullable<WorkerTask["updates"]>;
    attempt: number;
    progress?: string;
    question?: string;
    cloudContacted?: boolean;
    cloudReads?: string[];
  };
  outputDirectories?: string[];
  requiresCheck?: boolean;
  lastCheck?: WorkerTask["lastCheck"];
  releases: string[];
  assignmentDigest: string;
  trust?: string;
  id: string;
  key: string;
  role: WorkerTask["role"];
  description: string;
  state: WorkerTask["state"] | "publishing";
  turn: string;
  originTurn?: string;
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
    const rows = [...this.records.values()];
    const recent = new Set(rows.slice(-100));
    const records = rows.filter(
      (r) =>
        recent.has(r) || !["accepted", "cancelled", "failed"].includes(r.state),
    );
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
  // Reuse the content-addressed store for materials and completed sandbox versions.
  private savedSnapshots = new Set<string>();
  async rememberSnapshots(files: Iterable<Buffer>) {
    if (!this.path) return;
    const dir = this.path + ".inputs";
    for (const bytes of files) {
      const hash = digest(bytes);
      if (this.savedSnapshots.has(hash)) continue;
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const file = join(dir, hash);
      const tmp = file + "." + randomUUID();
      await writeFile(tmp, bytes, { mode: 0o600 });
      await rename(tmp, file);
      this.savedSnapshots.add(hash);
    }
  }
  latestExecution(sandboxId: string) {
    return [...this.records.values()]
      .reverse()
      .find((row) => row.sandboxId === sandboxId && row.phase === "execute")
      ?.id;
  }
  completed(id: string) {
    const record = this.records.get(id);
    return record?.sandboxId && record.state === "accepted"
      ? record
      : undefined;
  }
  dependencyAccepted(turn: string, key: string) {
    return [...this.records.values()].some(
      (r) =>
        (r.turn === turn || r.originTurn === turn) &&
        r.key === key &&
        r.state === "accepted",
    );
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
    completed = false,
  ): Promise<WorkerTask> {
    const row = completed
      ? this.completed(id)
      : this.unfinished(turn).find((r) => r.id === id);
    const resume =
      !!row?.checkpoint &&
      ["queued", "running", "needs_material", "blocked"].includes(row.state);
    if (
      !row ||
      (!completed && !resume && !["publishing", "review"].includes(row.state))
    )
      throw new Error(
        "No completed proposal to restore. Reassign interrupted execution.",
      );
    if (!resume && row.requiresCheck && !row.lastCheck?.passed)
      throw new Error("The persisted proposal has no successful verification.");
    const root =
      row.sandboxId && row.phase === "direct"
        ? project
        : row.sandboxId
          ? await sandboxRoot(project, row.sandboxId)
          : join(await sandboxRoot(project, row.id), "workspace");
    const generated = new Map<string, Buffer>(),
      baseline = new Map<string, string | null>(Object.entries(row.baseline));
    const published = new Set(row.published ?? []);
    for (const p of new Set([...row.outputs, ...Object.keys(row.generated)])) {
      if (resume && !(p in row.generated)) {
        const existing = await snapshot(project, p);
        if ((existing ? digest(existing) : null) !== row.baseline[p])
          throw new Error("Project changed since dispatch.");
        baseline.set(p, row.baseline[p]);
        continue;
      }
      relativeName(p);
      const bytes = await snapshot(root, p);
      if (!bytes || digest(bytes) !== row.generated[p])
        throw new Error(
          "Staged output no longer matches the recorded proposal.",
        );
      if (row.sandboxId) {
        generated.set(p, bytes);
        continue;
      }
      const existing = await snapshot(project, p),
        current = existing ? digest(existing) : null;
      if (
        (row.state === "publishing" ||
          (row.phase === "integrate" && published.has(p))) &&
        current === row.generated[p]
      ) {
        published.add(p);
        continue;
      }
      if (row.phase !== "prepare" && current !== row.baseline[p])
        throw new Error(
          "Project changed since the proposal. Review and reassign.",
        );
      generated.set(p, bytes);
      baseline.set(p, current);
    }
    for (const [dest, hashes] of Object.entries(row.writeIntent ?? {})) {
      const bytes = await snapshot(project, dest);
      const current = bytes ? digest(bytes) : null;
      if (current === hashes.after) {
        published.add(dest);
        baseline.set(dest, current);
      } else if (current !== hashes.before)
        throw new Error("Destination changed during interrupted writeback.");
    }
    const approved = new Map<string, Buffer>();
    for (const [name, hash] of Object.entries(row.materials)) {
      if (!resume && !row.phase && row.generated[name]) continue;
      const bytes =
        row.sandboxId && this.path
          ? await snapshot(this.path + ".inputs", hash, 8 * 1024 * 1024)
          : (row.checkpoint &&
              (await snapshot(
                join(root, "..", "inputs"),
                name,
                8 * 1024 * 1024,
              ))) ||
            (await snapshot(root, name));
      if (!bytes || digest(bytes) !== hash)
        throw new Error("Reviewed material changed after interruption.");
      approved.set(name, bytes);
    }
    return {
      id: row.id,
      originTurn: row.originTurn ?? row.turn,
      key: row.key,
      phase: row.phase,
      sandboxId: row.sandboxId,
      outgoingPrompt: row.outgoingPrompt,
      removed: row.removed,
      parents: row.parents,
      grant: row.grant,
      published: published.size ? [...published] : undefined,
      decision: row.decision,
      releasedFiles: row.releasedFiles,
      delivery: row.delivery,
      materialTarget: row.materialTarget,
      role: row.role,
      description: row.description,
      state: completed
        ? "accepted"
        : row.sandboxId && row.state === "publishing"
          ? "queued"
          : row.state === "blocked"
            ? "blocked"
            : resume
              ? "queued"
              : "review",
      releaseHeld: row.state === "blocked",
      prompt: row.checkpoint?.prompt ?? "",
      releasedNotes: row.checkpoint?.notes,
      updates: row.checkpoint?.updates.map((u) => ({ ...u })),
      attempt: (row.checkpoint?.attempt ?? 0) + 1,
      progress: row.checkpoint?.progress,
      question: row.checkpoint?.question,
      cloudContacted: row.checkpoint?.cloudContacted,
      cloudReads: row.checkpoint?.cloudReads,
      outputDirectories: row.outputDirectories,
      depends: [],
      outputs: row.sandboxId || resume ? row.outputs : [...generated.keys()],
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
