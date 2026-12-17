import { createHash } from "node:crypto";
import path from "node:path";
import { realpathSync } from "node:fs";
import { hasBashLineContinuation, splitBashCommands } from "../../tool/builtin/bash/parser.js";
import { isReadOnlyShellCommand } from "../../tool/builtin/bash/permissions.js";
import { resolveRealWritePath } from "../../tool/builtin/filesystem/pathSafety.js";
import type { PermissionContext, PermissionRule } from "../protocol/types.js";

const FILE_WRITE_TOOLS = new Set(["write_file", "edit_file"]);
export const FILE_PATH_PATTERN_TOOLS = new Set(["read_file", "send_attachment", "write_file", "edit_file",
  "edit_notebook", "save_generated_image", "save_generated_video"]);

export function matchPermissionRule(
  rule: PermissionRule,
  toolName: string,
  input?: unknown,
  context?: PermissionContext,
): boolean {
  if (!matchesToolName(rule.toolName, toolName)) {
    return false;
  }

  if (FILE_WRITE_TOOLS.has(toolName) && !rule.pattern) {
    return isFileInputInsideWorkspace(input, context, rule.behavior === "allow");
  }

  return rule.pattern ? matchRulePattern(rule, toolName, input, context) : true;
}

function matchesToolName(ruleToolName: string, toolName: string): boolean {
  if (ruleToolName === toolName) return true;
  return ruleToolName.includes("*") && wildcardToRegExp(ruleToolName).test(toolName);
}

function matchRulePattern(
  rule: PermissionRule,
  toolName: string,
  input: unknown,
  context: PermissionContext | undefined,
): boolean {
  if (!rule.pattern) return true;
  if (toolName === "bash" || toolName === "task_create") return matchBashPattern(rule, input);
  if (toolName === "terminal") {
    // Shell prefix grants may authorize starting a program, never arbitrary
    // later keystrokes into it (which need not be shell syntax at all).
    if (rule.behavior === "allow" && typeof input === "object" && input !== null && "terminal_id" in input) return false;
    return matchBashPattern(rule, input);
  }
  if (toolName === "web_fetch" && rule.pattern.startsWith("domain:")) {
    return webHost(input) === rule.pattern.slice(7).toLowerCase();
  }
  if (toolName === "agent" && rule.pattern.startsWith("type:")) {
    const args = input as { subagent_type?: unknown; subagentType?: unknown } | null;
    const type = agentType(args?.subagent_type ?? args?.subagentType);
    const readOnly = context?.mode === "plan";
    return (readOnly && type === "general-purpose" ? "explore" : type) === agentType(rule.pattern.slice(5));
  }
  if (FILE_PATH_PATTERN_TOOLS.has(toolName)) {
    const file = resolveInputFilePath(input, context, toolName);
    return !!file && matchFilePathPattern(rule.pattern, file, rule.behavior === "allow");
  }
  return true;
}

function agentType(value: unknown): string {
  const type = String(value ?? "").trim().toLowerCase();
  if (!type || type === "general_purpose" || type === "general purpose") return "general-purpose";
  return type === "explorer" ? "explore" : type;
}

// Parse once per live input even when it has to be checked against many
// rules. Never cache failures while the grammar is loading.
const parsedInputs = new WeakMap<object, { command: string; parsed: NonNullable<ReturnType<typeof splitBashCommands>> }>();
function parseInput(input: unknown, command: string) {
  if (!input || typeof input !== "object") return;
  const hit = parsedInputs.get(input);
  if (hit?.command === command) return hit.parsed;
  const parsed = splitBashCommands(command);
  if (parsed) parsedInputs.set(input, { command, parsed });
  return parsed;
}

function matchBashPattern(rule: PermissionRule, input: unknown): boolean {
  const command = readCommand(input);
  if (!command || !rule.pattern) return false;
  if (rule.pattern.startsWith("sha256:")) return rule.pattern === commandFingerprint(command);
  const pattern = shellPattern(rule.pattern, rule.behavior === "allow");
  // Like opencode, evaluate each simple command on its own: an allow rule must
  // cover every command in the script, while a single matching command is
  // enough for an ask or deny rule. Unparseable scripts are never allowed.
  const parsed = parseInput(input, command);
  if (rule.behavior === "allow") {
    return parsed !== undefined
      && !hasBashLineContinuation(command)
      && !parsed.hasError
      && parsed.commands.length > 0
      && ((parsed.simpleChain && rule.pattern === command && !rule.pattern.includes("*"))
        || parsed.commands.every((part) => pattern.test(part)));
  }
  return pattern.test(command) || (parsed?.commands.some((part) => pattern.test(part)) ?? false);
}

export function commandFingerprint(command: string) {
  return "sha256:" + createHash("sha256").update(command.trim()).digest("hex");
}

export function webHost(input: unknown): string | undefined {
  const url = (input as { url?: unknown } | null)?.url;
  if (typeof url !== "string") return;
  try {
    const parsed = new URL(url);
    if (/^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password) return parsed.hostname;
  } catch { /* Invalid targets have no grantable host. */ }
}

function shellPattern(value: string, allow: boolean) {
  // An allow prefix ends at an argument boundary. Keep legacy blocks conservative.
  if (allow && value.endsWith(":*")) {
    const prefix = wildcardToRegExp(value.slice(0, -2)).source.slice(0, -1);
    return new RegExp(prefix + "(?:[ \\t].*)?$", "s");
  }
  return wildcardToRegExp(value.replace(/:\*$/, "*"), "s");
}

/** Resolve a union of grants only for literal chains. Never mix in terminal input. */
export function shellCoverage(rules: PermissionRule[], toolName: string, input: unknown) {
  if (toolName !== "bash" && toolName !== "terminal" && toolName !== "task_create") return;
  if (toolName === "terminal" && input && typeof input === "object" && "terminal_id" in input) return;
  const command = readCommand(input);
  if (!command || hasBashLineContinuation(command)) return;
  const parsed = parseInput(input, command);
  if (!parsed?.simpleChain || parsed.hasError || !parsed.commands.length) return;
  const candidates = rules.filter(rule => rule.behavior === "allow" && matchesToolName(rule.toolName, toolName) && !rule.pattern?.startsWith("sha256:"))
    .map(rule => ({ rule, pattern: rule.pattern ? shellPattern(rule.pattern, true) : undefined }));
  const matched = new Set<PermissionRule>();
  const missing: string[] = [];
  for (const part of new Set(parsed.commands)) {
    const grant = candidates.find(({ pattern }) => !pattern || pattern.test(part));
    if (grant) matched.add(grant.rule);
    else if (toolName !== "bash" || !isReadOnlyShellCommand(part)) missing.push(part);
  }
  return { matched: [...matched], missing };
}

function readCommand(input: unknown): string {
  if (typeof input === "object" && input !== null && "command" in input) {
    const command = (input as { command?: unknown }).command;
    return typeof command === "string" ? command.trim() : "";
  }
  return "";
}

function matchFilePathPattern(pattern: string, file: string, allow: boolean): boolean {
  const normalized = normalizePathForPattern(pattern);
  const matcher = wildcardToRegExp(normalized);
  const literal = matcher.test(normalizePathForPattern(file));
  // A grant needs both the requested and actual paths in scope. Restrictions
  // apply to either spelling, including aliases and not-yet-created files.
  if (allow && !literal) return false;
  if (!allow && literal) return true;
  const destination = resolveRealWritePath(file);
  if (!destination) return false;
  if (!path.isAbsolute(normalized)) return matcher.test(normalizePathForPattern(destination));

  const wildcard = normalized.indexOf("*");
  if (wildcard < 0 && !allow) {
    return resolveRealWritePath(path.resolve(normalized)) === destination;
  }

  // Resolve only the fixed directory prefix. Keep the wildcard relative to
  // that root so a link below it cannot silently widen the grant.
  const split = normalized.lastIndexOf("/", wildcard < 0 ? normalized.length : wildcard) + 1;
  const root = resolveRealWritePath(path.resolve(normalized.slice(0, split)));
  if (!root || destination === root || !isPathWithinRoot(destination, root)) return false;
  return wildcardToRegExp(normalized.slice(split)).test(normalizePathForPattern(path.relative(root, destination)));
}

function isFileInputInsideWorkspace(
  input: unknown,
  context: PermissionContext | undefined,
  resolveSymlinks: boolean,
): boolean {
  const filePath = resolveInputFilePath(input, context);
  if (!filePath || !context) return false;
  const roots = [context.cwd, ...context.additionalWorkingDirectories].map((root) => path.resolve(root));
  if (!roots.some((root) => isPathWithinRoot(filePath, root))) return false;
  if (!resolveSymlinks) return true;
  // A symlink inside the workspace can still point the write elsewhere.
  const realFilePath = resolveRealWritePath(filePath);
  if (!realFilePath) return false;
  return roots.map(safeRealpath).some((root) => isPathWithinRoot(realFilePath, root));
}

function safeRealpath(value: string): string {
  try {
    return realpathSync.native(value);
  } catch {
    return value;
  }
}

function resolveInputFilePath(input: unknown, context: PermissionContext | undefined, tool?: string): string | undefined {
  const filePath = readFilePath(input, tool);
  if (!filePath || filePath.includes("\0") || !context) return undefined;
  return path.resolve(path.isAbsolute(filePath) ? filePath : path.join(context.cwd, filePath));
}

export function readFilePath(input: unknown, tool?: string): string {
  if (typeof input !== "object" || input === null) return "";
  const record = input as Record<string, unknown>;
  const filePath = tool === "edit_notebook" ? record.notebook_path
    : tool === "save_generated_image" || tool === "save_generated_video" ? record.output_path
    : record.file_path ?? record.filePath;
  return typeof filePath === "string" ? filePath : "";
}

function isPathWithinRoot(candidate: string, root: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

function normalizePathForPattern(value: string): string {
  if (process.platform !== "win32") return value;
  return value.replace(/\\/g, "/").replace(/^[a-z]:/i, drive => drive.toUpperCase());
}

function wildcardToRegExp(pattern: string, flags?: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, flags);
}
