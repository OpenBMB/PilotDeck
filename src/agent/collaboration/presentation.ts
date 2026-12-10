import type { CanonicalMessage } from "../../model/protocol/canonical.js";
import type { TaskRecord } from "./journal.js";

/** Metadata for the trusted chat UI. Prompts, review reasoning and file contents stay in their dedicated stores. */
export type CollaborationTaskView = {
  id: string;
  /** Coordinator tool invocation that owns this worker, including its automatic follow-up phases. */
  dispatchCallId?: string;
  phase?: TaskRecord["phase"];
  parents?: string[];
  report?: string;
  explicitHandoff?: boolean;
  decision?: "allow" | "deny";
  role: "local" | "cloud";
  model: string;
  description: string;
  state: TaskRecord["state"];
  materials: string[];
  readMaterials: string[];
  files: string[];
  removed?: string[];
  publishedRoot?: string;
  sent: boolean;
  updates: number;
  received: number;
  progress?: string;
  question?: string;
};

export type CollaborationFrame = {
  coordinator: string;
  revision: number;
  workflow?: boolean;
  withheld: number;
  task?: CollaborationTaskView;
};
export type CollaborationView = {
  coordinator: string;
  withheld: number;
  tasks: CollaborationTaskView[];
  workflow?: boolean;
};

export function taskView(row: TaskRecord): CollaborationTaskView {
  const updates = row.checkpoint?.updates ?? [];
  return {
    id: row.id,
    ...(row.sandboxId ? { explicitHandoff: true } : {}),
    role: row.role,
    model: row.providerModel,
    description: row.description,
    state: row.state,
    materials:
      row.phase === "prepare"
        ? (row.releasedFiles ?? [])
        : Object.keys(row.materials),
    files:
      row.phase === "direct" || row.phase === "integrate"
        ? (row.published ?? [])
        : row.phase === "prepare"
          ? []
          : Object.keys(row.generated),
    ...(row.phase
      ? {
          phase: row.phase,
          parents: row.parents ?? [],
          report:
            !row.sandboxId &&
            row.phase === "prepare" &&
            row.decision === "allow"
              ? undefined
              : row.sandboxId
                ? row.report
                : row.report.slice(0, 480),
          decision: row.decision,
        }
      : {}),
    sent: row.checkpoint?.cloudContacted ?? false,
    ...(row.role === "cloud" && row.removed?.length ? { removed: row.removed } : {}),
    ...(row.published?.length && row.workspaceCwd ? { publishedRoot: row.workspaceCwd } : {}),
    readMaterials: row.checkpoint?.cloudReads ?? [],
    updates: updates.length,
    received: updates.filter((update) => update.read).length,
    ...(row.checkpoint?.progress ? { progress: row.checkpoint.progress } : {}),
    ...(row.checkpoint?.question ? { question: row.checkpoint.question } : {}),
  };
}

/** Count only successful reads present in a request the cloud answered. */
export function includedMaterialReads(
  messages: CanonicalMessage[],
  approved: ReadonlyMap<string, Buffer>,
): string[] {
  const calls = new Map<string, string>(),
    reads = new Set<string>();
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type === "tool_call") {
        calls.delete(block.id);
        const path =
          block.input &&
          typeof block.input === "object" &&
          "file_path" in block.input
            ? block.input.file_path
            : undefined;
        if (
          block.name === "read_file" &&
          typeof path === "string" &&
          approved.has(path)
        )
          calls.set(block.id, path);
      } else if (
        block.type === "tool_result" &&
        !block.isError &&
        block.content.length
      ) {
        const path = calls.get(block.toolCallId);
        if (path) reads.add(path);
      }
    }
  }
  return [...reads];
}
