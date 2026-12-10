import type { ToolRegistry } from "../../tool/index.js";
import type { WorkerTask } from "./worker.js";
import { field, string, tool } from "./tools.js";
import { putFile, relativeName, scopesOverlap } from "./workspace.js";

export function preparationTools(
  registry: ToolRegistry,
  job: WorkerTask,
  inspected: Map<string, Buffer>,
  origins: Map<string, string>,
  projectHashes: Map<string, string>,
  validate: (files: Map<string, Buffer>) => void,
  save: () => Promise<void>,
) {
  registry.register(
    tool(
      "write_material",
      "Place one safe file in the cloud workspace. Supply content for sanitized text, or source for the exact previously inspected release name.",
      { file_path: string, source: string, content: string },
      ["file_path"],
      async (a) => {
        if (job.decision) throw new Error("Preparation is already closed.");
        const name = relativeName(field(a, "file_path"));
        if ((a.source === undefined) === (a.content === undefined))
          throw new Error("Choose one inspected source or sanitized content.");
        const source = a.source === undefined ? undefined : field(a, "source");
        const bytes =
          source === undefined
            ? Buffer.from(field(a, "content"))
            : inspected.get(source);
        if (!bytes)
          throw new Error("Read the complete source before copying it.");
        if (
          [...job.approved.keys()].some(
            (p) => p !== name && scopesOverlap(name, p),
          )
        )
          throw new Error("Conflicting sandbox names.");
        const files = new Map(job.approved).set(name, bytes);
        if (files.size > 128) throw new Error("Sandbox file limit exceeded.");
        validate(files);
        job.controller.signal.throwIfAborted();
        await putFile(job.root, name, bytes);
        job.approved.set(name, bytes);
        const original = source && origins.get(source);
        if (original && projectHashes.has(original))
          job.baseline.set(original, projectHashes.get(original)!);
        await save();
        return { file: name };
      },
      false,
    ),
  );
  registry.register(
    tool(
      "finish_preparation",
      "Make this workspace and this exact safe outgoing prompt ready for the dispatcher. This does not start or resume a cloud worker.",
      {
        prompt: string,
        delivery: { type: "string", enum: ["files", "report"] },
      },
      ["prompt", "delivery"],
      async (a) => {
        if (job.decision) throw new Error("Preparation is already closed.");
        const prompt = field(a, "prompt").trim();
        const delivery = field(a, "delivery");
        if (
          !prompt ||
          prompt.length > 32000 ||
          !["report", "files"].includes(delivery)
        )
          throw new Error("Invalid outgoing assignment.");
        job.outgoingPrompt = prompt;
        job.delivery = delivery as "report" | "files";
        job.decision = "allow";
        job.releasedFiles = [...job.approved.keys()];
        await save();
        return "Ready. Give the dispatcher your brief summary.";
      },
    ),
  );
}

export function selectedFiles(
  pairs: unknown,
  job: WorkerTask,
  inspected: Map<string, string>,
) {
  if (!Array.isArray(pairs) || !pairs.length || pairs.length > 128)
    throw new Error(
      "Specify the files to copy and their project destinations.",
    );
  const files = new Map<string, Buffer>();
  const baseline = new Map<string, string | null>();
  for (const pair of pairs) {
    if (!pair || typeof pair !== "object")
      throw new Error("Invalid file selection.");
    const source = relativeName(field(pair, "source"));
    const target = relativeName(field(pair, "target"));
    const bytes = job.generated.get(source) ?? job.approved.get(source);
    if (!bytes || job.removed?.includes(source))
      throw new Error("Unknown sandbox file: " + source);
    if ([...files.keys()].some((p) => scopesOverlap(p, target)))
      throw new Error("Overlapping project destinations.");
    files.set(target, bytes);
    const original = job.baseline.get(target);
    const read = inspected.get(target);
    baseline.set(target, original ?? read ?? null);
  }
  return { files, baseline };
}
