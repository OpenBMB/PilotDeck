import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolvePilotHome } from "../pilot/paths.js";
import type { PermissionRule, PermissionRuleSet } from "./protocol/types.js";

export type PersonalRules = { allowedTools: string[]; askTools: string[]; disallowedTools: string[] };

export type PermissionSettings = PersonalRules & {
  version: 2;
  mode: "default" | "autoReview" | "bypassPermissions";
  projectRules?: Record<string, PersonalRules>;
  skipPermissions: boolean;
  lastUpdated?: string;
};

export const DEFAULT_PERMISSION_SETTINGS: PermissionSettings = {
  version: 2,
  mode: "default",
  allowedTools: [],
  askTools: [],
  disallowedTools: [],
  skipPermissions: false,
};

const TOOL_NAME_ALIASES = new Map<string, string>([
  ["Read", "read_file"],
  ["Write", "write_file"],
  ["Edit", "edit_file"],
  ["NotebookEdit", "edit_notebook"],
  ["MultiEdit", "edit_file"],
  ["Glob", "glob"],
  ["Grep", "grep"],
  ["Bash", "bash"],
  ["Task", "agent"],
  ["TodoWrite", "todo_write"],
  ["WebFetch", "web_fetch"],
  ["WebSearch", "web_search"],
]);

export function getPermissionSettingsPath(env: NodeJS.ProcessEnv = process.env): string {
  return join(resolvePilotHome(env), "permissions.json");
}

export function readPermissionSettings(env: NodeJS.ProcessEnv = process.env, strict = false): PermissionSettings {
  try {
    const raw = readFileSync(getPermissionSettingsPath(env), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (strict && !isRecord(parsed)) throw new Error("Invalid permission settings");
    return normalizePermissionSettings(parsed);
  } catch (error) {
    if (strict && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { ...DEFAULT_PERMISSION_SETTINGS };
  }
}

export function writePermissionSettings(
  settings: Partial<PermissionSettings>,
  env: NodeJS.ProcessEnv = process.env,
): PermissionSettings {
  const next = normalizePermissionSettings({
    ...readPermissionSettings(env, true),
    ...settings,
    ...(settings.mode === undefined && settings.skipPermissions !== undefined
      ? { mode: settings.skipPermissions ? "bypassPermissions" : "default" }
      : {}),
    lastUpdated: new Date().toISOString(),
  });
  const filePath = getPermissionSettingsPath(env);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

export function permissionSettingsToRuleSet(settings: PermissionSettings, projectKey?: string): PermissionRuleSet {
  // Project preferences are personal rules. Never load trusted grants from a checkout.
  const local = projectKey && settings.projectRules && Object.hasOwn(settings.projectRules, projectKey)
    ? settings.projectRules[projectKey] : undefined;
  return {
    allow: [...settings.allowedTools, ...(local?.allowedTools ?? [])].map((entry) => permissionEntryToRule(entry, "allow")),
    deny: [...settings.disallowedTools, ...(local?.disallowedTools ?? [])].map((entry) => permissionEntryToRule(entry, "deny")),
    ask: [...settings.askTools, ...(local?.askTools ?? [])].map((entry) => permissionEntryToRule(entry, "ask")),
  };
}

export function normalizePermissionEntry(entry: string): string {
  const trimmed = entry.trim();
  if (!trimmed) return "";

  const bashMatch = /^Bash\((.*)\)$/.exec(trimmed);
  if (bashMatch) {
    const pattern = bashMatch[1]?.trim();
    return pattern ? `bash:${pattern}` : "bash";
  }

  return TOOL_NAME_ALIASES.get(trimmed) ?? trimmed;
}

export function normalizePermissionSettings(value: unknown): PermissionSettings {
  const record = isRecord(value) ? value : {};
  const mode = record.mode === "autoReview" || record.mode === "bypassPermissions" ? record.mode
    : record.mode === undefined && record.skipPermissions === true ? "bypassPermissions" : "default";
  return {
    version: 2,
    mode,
    ...(isRecord(record.projectRules) ? {
      projectRules: Object.fromEntries(Object.entries(record.projectRules).flatMap(([key, value]) =>
        key && isRecord(value) ? [[key, {
          allowedTools: normalizeStringArray(value.allowedTools),
          askTools: normalizeStringArray(value.askTools),
          disallowedTools: normalizeStringArray(value.disallowedTools),
        }]] : [])),
    } : {}),
    allowedTools: normalizeStringArray(record.allowedTools),
    askTools: normalizeStringArray(record.askTools),
    disallowedTools: normalizeStringArray(record.disallowedTools),
    skipPermissions: mode === "bypassPermissions",
    lastUpdated: typeof record.lastUpdated === "string" ? record.lastUpdated : undefined,
  };
}

export function permissionEntryToRule(
  entry: string,
  behavior: "allow" | "ask" | "deny",
  source: PermissionRule["source"] = "user",
): PermissionRule {
  const normalized = normalizePermissionEntry(entry);
  const [toolName, ...patternParts] = normalized.split(":");
  const pattern = patternParts.join(":").trim();
  return {
    source,
    behavior,
    toolName: toolName || normalized,
    pattern: pattern || undefined,
  };
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const normalized = normalizePermissionEntry(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
