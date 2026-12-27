import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolvePilotHome } from "../pilot/paths.js";
import type { PermissionRule, PermissionRuleSet } from "./protocol/types.js";

export type PersonalRules = { allowedTools: string[]; askTools: string[]; reviewTools?: string[]; disallowedTools: string[] };

export type PermissionSettings = PersonalRules & {
  version: 2;
  legacyRuleKeys?: string[];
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
  reviewTools: [],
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
    return normalizePermissionSettings(parsed, true);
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
  const legacy = new Set(settings.legacyRuleKeys);
  function collect(key: keyof PersonalRules, behavior: PermissionRule["behavior"]) {
    const build = (entry: string, project?: string): PermissionRule => ({
      ...permissionEntryToRule(entry, behavior),
      ...(project ? { projectScoped: true } : {}),
      ...(legacy.has(JSON.stringify([project ?? "", key, entry])) ? { legacy: true } : {}),
    });
    return [...(settings[key] ?? []).map(entry => build(entry)), ...(local?.[key] ?? []).map(entry => build(entry, projectKey))];
  }
  return {
    allow: collect("allowedTools", "allow"),
    deny: collect("disallowedTools", "deny"),
    ask: [...collect("askTools", "ask"), ...collect("reviewTools", "review")],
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

export function normalizePermissionSettings(value: unknown, fromDisk = false): PermissionSettings {
  const record = isRecord(value) ? value : {};
  const mode = record.mode === "autoReview" || record.mode === "bypassPermissions" ? record.mode
    : record.mode === undefined && record.skipPermissions === true ? "bypassPermissions" : "default";
  const settings: PermissionSettings = {
    version: 2,
    mode,
    ...(isRecord(record.projectRules) ? {
      projectRules: Object.fromEntries(Object.entries(record.projectRules).flatMap(([key, value]) =>
        key && isRecord(value) ? [[key, {
          allowedTools: normalizeStringArray(value.allowedTools),
          askTools: normalizeStringArray(value.askTools),
          ...(Array.isArray(value.reviewTools) && value.reviewTools.length ? { reviewTools: normalizeStringArray(value.reviewTools) } : {}),
          disallowedTools: normalizeStringArray(value.disallowedTools),
        }]] : [])),
    } : {}),
    allowedTools: normalizeStringArray(record.allowedTools),
    askTools: normalizeStringArray(record.askTools),
    reviewTools: normalizeStringArray(record.reviewTools),
    disallowedTools: normalizeStringArray(record.disallowedTools),
    skipPermissions: mode === "bypassPermissions",
    lastUpdated: typeof record.lastUpdated === "string" ? record.lastUpdated : undefined,
  };
  // Only mark pre-upgrade entries. After editing or removing a rule its old
  // identity disappears, even if it is later recreated.
  const upgrade = fromDisk && !Array.isArray(record.reviewTools);
  const old = new Set(Array.isArray(record.legacyRuleKeys) ? record.legacyRuleKeys : []);
  const keys: string[] = [];
  if (upgrade || old.size) {
    for (const [scope, rules] of Object.entries({ ...settings.projectRules, "": settings })) {
      for (const key of ["allowedTools", "askTools", "disallowedTools"] as const) {
        for (const entry of rules[key]) {
          const id = JSON.stringify([scope, key, entry]);
          if (upgrade || old.has(id)) keys.push(id);
        }
      }
    }
  }
  if (keys.length) settings.legacyRuleKeys = keys;
  return settings;
}

export function permissionEntryToRule(
  entry: string,
  behavior: PermissionRule["behavior"],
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
