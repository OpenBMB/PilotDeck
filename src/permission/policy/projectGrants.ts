import { AsyncLocalStorage } from "node:async_hooks";
import { isAbsolute, resolve } from "node:path";
import type { PermissionContext, PermissionRuleSet } from "../protocol/types.js";
import { permissionEntryToRule, permissionSettingsToRuleSet, readPermissionSettings, writePermissionSettings } from "../settings.js";
import { commandFingerprint, FILE_PATH_PATTERN_TOOLS, matchPermissionRule, readFilePath, shellCoverage, webHost } from "./matchPermissionRule.js";

// Bind suggestions to the actual pending call, outside the model and plugin payloads.
export const grantScope = new AsyncLocalStorage<{
  toolCallId: string;
  tool: string;
  context: PermissionContext;
  eligible: boolean;
} | undefined>();

const restricted = /^(?:sudo|su|doas|rm|del|rmdir|shutdown|reboot|mkfs|dd|chmod|chown|eval|exec|source|git\s+(?:reset|clean|push))\b/i;
const interpreter = /^(?:python[\d.]*|node|deno|bun|ruby|perl|php|bash|sh|zsh|fish|cmd|pwsh|powershell)(?:\.exe)?\b/i;

function proposals(tool: string, input: unknown, context: PermissionContext, rules: PermissionRuleSet): string[] {
  const args = input as Record<string, unknown> | null;
  if (tool === "bash" || tool === "terminal" || tool === "task_create") {
    const command = args?.command;
    if (typeof command !== "string") return [];
    const coverage = shellCoverage(rules.allow, tool, input);
    if (!coverage?.missing.length) return [];
    // Never infer a tool-wide or interpreter-wide grant from a single call.
    // Bind inline programs, URLs and complex arguments to the exact full script
    // without writing source text, query parameters or credentials to disk.
    if (coverage.missing.some(part => restricted.test(part))) return [];
    if (coverage.missing.length > 5 || coverage.missing.some(part => interpreter.test(part) || !/^[\w./-]+(?: [\w./-]+)*$/.test(part)
      || part.length > 120 || /(?:token|secret|password|key|[a-z0-9_-]{24,})/i.test(part))) {
      return [tool + ":" + commandFingerprint(command)];
    }
    return coverage.missing.map(part => tool + ":" + part);
  }
  if (tool === "web_fetch") {
    const host = webHost(input);
    return host ? ["web_fetch:domain:" + host] : [];
  }
  if (FILE_PATH_PATTERN_TOOLS.has(tool)) {
    const path = readFilePath(input, tool);
    if (!path || path.includes("*") || path.includes("\0") || path.trim() !== path) return [];
    if (!isAbsolute(path) && !isAbsolute(context.cwd)) return [];
    return [tool + ":" + resolve(context.cwd, path)];
  }
  if (tool === "agent") {
    const type = args?.subagent_type ?? args?.subagentType;
    return typeof type === "string" && /^[\w-]+$/.test(type) ? ["agent:type:" + type.toLowerCase()] : [];
  }
  return ["web_search", "glob", "grep"].includes(tool) || /^mcp__[\w.-]+__[\w.-]+$/.test(tool)
    ? [tool] : [];
}

export function proposeProjectRules(tool: string, input: unknown, context: PermissionContext, rules = context.rules): string[] {
  if (context.mode !== "default" && context.mode !== "autoReview") return [];
  const matches = (rule: PermissionRuleSet["allow"][number]) => matchPermissionRule(rule, tool, input, context);
  if (rules.deny.some(matches) || rules.ask.some(matches) || rules.allow.some(matches)) return [];
  const entries = proposals(tool, input, context, rules);
  if (!entries.length) return [];
  const added = entries.map(entry => permissionEntryToRule(entry, "allow"));
  if (added.some(matches)) return entries;
  const combined = shellCoverage([...rules.allow, ...added], tool, input);
  return combined && !combined.missing.length ? entries : [];
}

export function saveProjectGrant(projectKey: string, tool: string, input: unknown, context: PermissionContext,
  entries: string[], env: NodeJS.ProcessEnv) {
  const current = readPermissionSettings(env, true);
  const rules = permissionSettingsToRuleSet(current, projectKey);
  for (const key of ["allow", "deny", "ask"] as const) {
    rules[key].push(...context.rules[key].filter(rule => rule.source !== "user"));
  }
  const proposed = proposeProjectRules(tool, input, context, rules);
  // Concurrent approvals can already have saved a subset. Never extend a
  // stale proposal or remove a newly configured ask/deny.
  if (rules.ask.some(rule => matchPermissionRule(rule, tool, input, context))
    || rules.deny.some(rule => matchPermissionRule(rule, tool, input, context))) return false;
  if (!proposed.length) {
    return rules.allow.some(rule => matchPermissionRule(rule, tool, input, context))
      || shellCoverage(rules.allow, tool, input)?.missing.length === 0;
  }
  if (!proposed.every(entry => entries.includes(entry))) return false;
  const local = current.projectRules?.[projectKey] ?? { allowedTools: [], askTools: [], disallowedTools: [] };
  writePermissionSettings({ projectRules: {
    ...current.projectRules,
    [projectKey]: { ...local, allowedTools: [...new Set([...local.allowedTools, ...proposed])] },
  } }, env);
  context.rules.allow.push(...proposed.map(entry => ({ ...permissionEntryToRule(entry, "allow"), projectScoped: true })));
  return true;
}
