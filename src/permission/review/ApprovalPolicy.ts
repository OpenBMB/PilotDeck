import { basename, isAbsolute, relative, resolve } from "node:path";
import { existsSync } from "node:fs";
import { resolveRealWritePath } from "../../tool/builtin/filesystem/pathSafety.js";
import type { PermissionContext } from "../protocol/types.js";
import type { ApprovalHistory } from "./ApprovalHistory.js";
import { sensitive } from "./privacy.js";

export type ApprovalContext = {
  intent: string;
  provider: string;
  model: string;
  history?: ApprovalHistory;
  delegation?: string;
  batch?: object;
};

export type ReviewInput = ApprovalContext & {
  cwd: string;
  toolName: string;
  input: unknown;
  description?: string;
  permissions?: PermissionContext;
  concurrent?: boolean;
};

export function buildReviewInput(request: ReviewInput) {
  const { intent, toolName, cwd, input, delegation } = request;
  if (!intent.trim() || intent.length > 6000 || sensitive(intent) || !input || typeof input !== "object" || Array.isArray(input)) return;
  const args = input as Record<string, unknown>;
  let action: unknown = args;
  if (toolName === "write_file" || toolName === "edit_file") {
    const file = args.file_path ?? args.filePath;
    if (typeof file !== "string" || !file || file.includes("\0")) return;
    const target = resolveRealWritePath(resolve(cwd, file));
    const root = resolveRealWritePath(cwd);
    if (!target || !root) return;
    const name = relative(root, target);
    const outsideWorkspace = isAbsolute(name) || /^\.\.(?:[\\/]|$)/.test(name);
    const body = toolName === "write_file" ? args.content : args.new_string;
    if (typeof body !== "string") return;
    action = { path: outsideWorkspace ? target : name, requestedPath: file, outsideWorkspace,
      characters: body.length, bodyOmitted: true,
      operation: toolName === "write_file" ? existsSync(target) ? "overwrite" : "create"
        : args.replace_all ? "replace_all" : "edit", removedCharacters: typeof args.old_string === "string" ? args.old_string.length : undefined };
  }
  // Keep actual command/argument semantics. Do not let a tool's label supply authority.
  if (toolName === "bash" || toolName === "terminal") {
    const { description: _description, ...actual } = args;
    action = actual;
  }
  // Withhold opaque bodies without discarding the rest of a tool request.
  const summary = JSON.stringify(action, (key, value) =>
    /^(?:base64|file_content|file_body|attachment_data|old_string|new_string|content|body|headers|new_source)$/i.test(key)
      ? { omitted: true, characters: typeof value === "string" ? value.length : undefined } : value);
  const payload = { tool: toolName, action: JSON.parse(summary) as unknown,
    description: request.description?.slice(0, 400), delegation };
  const serialized = JSON.stringify(payload);
  if (serialized.length > 8000 || sensitive(serialized)) return;
  const history = request.history?.snapshot();
  // A withheld steer, answer or plan may have narrowed the original request.
  if (history?.withheldThisTurn) return;
  return { workspace: sensitive(basename(cwd)) ? undefined : basename(cwd), platform: process.platform,
    history: history?.entries ?? [], incompleteHistory: history?.incomplete ?? false, userIntent: intent, ...payload };
}
