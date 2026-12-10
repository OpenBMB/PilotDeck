import type {
  PilotDeckToolDefinition,
  PilotDeckToolRuntimeContext,
} from "../../tool/protocol/types.js";
import { ToolRegistry } from "../../tool/registry/ToolRegistry.js";
import { materialBlock, prepareMaterial, maxTextBytes } from "./material.js";
import { basename, dirname, extname } from "node:path";
import type { CanonicalMessage } from "../../model/index.js";
import { digest, listFiles, relativeName, snapshot } from "./workspace.js";

type Args = Record<string, unknown>;
export const string = { type: "string" };
export const strings = { type: "array", items: string, maxItems: 32 };
export function field(args: Args, key: string): string {
  const value = args[key];
  if (typeof value !== "string") throw new Error("Expected text for " + key);
  return value;
}
export function names(args: Args, key: string): string[] {
  const value = args[key] ?? [];
  if (
    !Array.isArray(value) ||
    value.length > 32 ||
    !value.every((v) => typeof v === "string")
  )
    throw new Error("Invalid list: " + key);
  return [...new Set(value)];
}
export function definition(
  name: string,
  description: string,
  properties: NonNullable<PilotDeckToolDefinition["inputSchema"]["properties"]>,
  required: string[],
  readOnly = true,
): Omit<PilotDeckToolDefinition, "execute"> {
  return {
    name,
    description,
    kind: "custom",
    inputSchema: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    },
    isReadOnly: () => readOnly,
    isConcurrencySafe: () => false,
  };
}
export function tool(
  name: string,
  description: string,
  properties: NonNullable<PilotDeckToolDefinition["inputSchema"]["properties"]>,
  required: string[],
  run: (args: Args, context: PilotDeckToolRuntimeContext) => Promise<unknown>,
  readOnly = true,
): PilotDeckToolDefinition {
  return {
    ...definition(name, description, properties, required, readOnly),
    async execute(raw, context) {
      const value = await run(raw as Args, context);
      return {
        content: [
          {
            type: "text",
            text: typeof value === "string" ? value : JSON.stringify(value),
          },
        ],
        data: value,
      };
    },
  };
}
// Virtual names avoid putting a host upload path in a worker workspace.
export function turnAttachments(
  paths: string[],
  messages: CanonicalMessage[],
  attachments = new Map<string, () => Promise<Buffer | undefined>>(),
) {
  for (const path of paths) {
    const name = basename(path);
    try {
      relativeName(name);
    } catch {
      continue;
    }
    const ref = "attachments/" + (attachments.size + 1) + "-" + name;
    attachments.set(ref, () => snapshot(dirname(path), name, 8 * 1024 * 1024));
  }
  if (paths.length) return attachments;
  const latest = [...messages]
    .reverse()
    .find(
      (m) =>
        m.role === "user" &&
        !m.metadata?.synthetic &&
        !m.content.some((b) => b.type === "tool_result"),
    );
  for (const b of latest?.content ?? []) {
    if (
      (b.type !== "image" && b.type !== "pdf") ||
      b.source !== "base64" ||
      b.data.length > 12_000_000
    )
      continue;
    const ext = new Map([
      ["image/jpeg", "jpg"],
      ["image/png", "png"],
      ["application/pdf", "pdf"],
    ]).get(b.mimeType);
    if (ext)
      attachments.set(
        "attachments/" + (attachments.size + 1) + "." + ext,
        async () => Buffer.from(b.data, "base64"),
      );
  }
  return attachments;
}
export function readTools(
  root: string,
  inspected?: Map<string, Buffer>,
  attachments = new Map<string, () => Promise<Buffer | undefined>>(),
  onInspect?: (
    releaseName: string,
    source: string,
    excerpt: string,
    originalHash: string,
  ) => void,
): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(
    tool(
      "list_files",
      "List entries in one workspace directory.",
      { directory: string },
      [],
      async (a) => listFiles(root, String(a.directory ?? "")),
    ),
  );
  registry.register(
    tool(
      "list_attachments",
      "List the current user attachment names available to read_file, including files added with later guidance.",
      {},
      [],
      async () => [...attachments.keys()],
    ),
  );
  registry.register({
    ...definition(
      "read_file",
      "Inspect UTF-8 text, PNG/JPEG pixels or extracted PDF text. For large text use offset and limit in characters. Only fully inspected materials can be released by name.",
      {
        file_path: string,
        release_as: {
          type: "string",
          description:
            "Optional neutral relative name for this material, preserving the prepared file extension.",
        },
        offset: { type: "integer", minimum: 0 },
        limit: { type: "integer", minimum: 1 },
      },
      ["file_path"],
    ),
    async execute(input) {
      const a = input as Args;
      const name = field(a, "file_path");
      const attachment = attachments.get(name);
      const raw = attachment
        ? await attachment()
        : await snapshot(root, name, 8 * 1024 * 1024);
      if (!raw) throw new Error("File not found.");
      const material = await prepareMaterial(name, raw);
      const block = materialBlock(material.bytes);
      if (block.type === "text") {
        const offset = Number(a.offset ?? 0);
        const text = block.text.slice(
          offset,
          offset + Math.min(Number(a.limit ?? maxTextBytes), maxTextBytes),
        );
        if (text !== block.text || material.bytes.length > maxTextBytes) {
          onInspect?.(name, name, text.slice(0, 1200), digest(raw));
          return {
            content: [
              {
                type: "text",
                text:
                  "Excerpt only. Release selected text via the assignment if appropriate.\n" +
                  text,
              },
            ],
          };
        }
      }
      const destination =
        a.release_as === undefined
          ? material.name
          : relativeName(field(a, "release_as"));
      if (
        extname(destination).toLowerCase() !==
        extname(material.name).toLowerCase()
      )
        throw new Error(
          "Release name must retain the prepared file extension.",
        );
      inspected?.set(destination, material.bytes);
      onInspect?.(
        destination,
        name,
        block.type === "text" ? block.text.slice(0, 1200) : "[visual material]",
        digest(raw),
      );
      return {
        content: [
          { type: "text", text: "Reviewed material: " + destination },
          block,
        ],
      };
    },
  });
  return registry;
}
