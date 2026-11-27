import type { CanonicalMessage } from "../../model/protocol/canonical.js";
import type { TaskRecord } from "./journal.js";

/** Metadata for the trusted chat UI. Prompts, review reasoning and file contents stay in their dedicated stores. */
export type CollaborationTaskView = {
  id: string;
  role: "local" | "cloud";
  model: string;
  description: string;
  state: TaskRecord["state"];
  materials: string[];
  readMaterials: string[];
  files: string[];
  sent: boolean;
  updates: number;
  received: number;
  progress?: string;
  question?: string;
};

export type CollaborationFrame = {
  coordinator: string;
  revision: number;
  withheld: number;
  task?: CollaborationTaskView;
};
export type CollaborationView = {
  coordinator: string;
  withheld: number;
  tasks: CollaborationTaskView[];
};

export function taskView(row: TaskRecord): CollaborationTaskView {
  const updates = row.checkpoint?.updates ?? [];
  return {
    id: row.id,
    role: row.role,
    model: row.providerModel,
    description: row.description,
    state: row.state,
    materials: Object.keys(row.materials),
    files: Object.keys(row.generated),
    sent: row.checkpoint?.cloudContacted ?? false,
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
