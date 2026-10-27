import { logCatch } from "../tool/catchLogging.js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolvePilotHome } from "../pilot/paths.js";
export const DEFAULT_PERMISSION_SETTINGS = {
    version: 1,
    allowedTools: [],
    askTools: [],
    disallowedTools: [],
    skipPermissions: false,
};
const TOOL_NAME_ALIASES = new Map([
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
export function getPermissionSettingsPath(env = process.env) {
    return join(resolvePilotHome(env), "permissions.json");
}
export function readPermissionSettings(env = process.env) {
    try {
        const raw = readFileSync(getPermissionSettingsPath(env), "utf8");
        const parsed = JSON.parse(raw);
        return normalizePermissionSettings(parsed);
    }
    catch (caughtError) {
        logCatch("warn", "permission.settings.readPermissionSettings.catch47", caughtError, {}, ["ENOENT"]);
        return { ...DEFAULT_PERMISSION_SETTINGS };
    }
}
export function writePermissionSettings(settings, env = process.env) {
    const next = normalizePermissionSettings({
        ...readPermissionSettings(env),
        ...settings,
        lastUpdated: new Date().toISOString(),
    });
    const filePath = getPermissionSettingsPath(env);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    return next;
}
export function permissionSettingsToRuleSet(settings) {
    return {
        allow: settings.allowedTools.map((entry) => permissionEntryToRule(entry, "allow")),
        deny: settings.disallowedTools.map((entry) => permissionEntryToRule(entry, "deny")),
        ask: settings.askTools.map((entry) => permissionEntryToRule(entry, "ask")),
    };
}
export function normalizePermissionEntry(entry) {
    const trimmed = entry.trim();
    if (!trimmed)
        return "";
    const bashMatch = /^Bash\((.*)\)$/.exec(trimmed);
    if (bashMatch) {
        const pattern = bashMatch[1]?.trim();
        return pattern ? `bash:${pattern}` : "bash";
    }
    return TOOL_NAME_ALIASES.get(trimmed) ?? trimmed;
}
export function normalizePermissionSettings(value) {
    const record = isRecord(value) ? value : {};
    return {
        version: 1,
        allowedTools: normalizeStringArray(record.allowedTools),
        askTools: normalizeStringArray(record.askTools),
        disallowedTools: normalizeStringArray(record.disallowedTools),
        skipPermissions: Boolean(record.skipPermissions),
        lastUpdated: typeof record.lastUpdated === "string" ? record.lastUpdated : undefined,
    };
}
export function permissionEntryToRule(entry, behavior, source = "user") {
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
function normalizeStringArray(value) {
    if (!Array.isArray(value))
        return [];
    const out = [];
    const seen = new Set();
    for (const item of value) {
        if (typeof item !== "string")
            continue;
        const normalized = normalizePermissionEntry(item);
        if (!normalized || seen.has(normalized))
            continue;
        seen.add(normalized);
        out.push(normalized);
    }
    return out;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
