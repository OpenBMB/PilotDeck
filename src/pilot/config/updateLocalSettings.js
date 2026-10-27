import { randomUUID } from "node:crypto";
import { lstat, open, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { mkdtemp } from "node:fs/promises";
import { isMap, parseDocument } from "yaml";
import { getPilotConfigFilePath, resolvePilotHome } from "../paths.js";
import { loadPilotConfig } from "./loadPilotConfig.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
const settingsTails = new Map();
/**
 * Validate, atomically persist, and return an allowlisted local settings
 * update.  Validation happens against a temporary PILOT_HOME before the
 * actual config file is replaced, so a rejected SDK call cannot leave an
 * invalid `pilotdeck.yaml` behind.
 */
export async function updatePilotLocalSettings(options) {
    const settings = normalizeSettings(options.settings);
    const env = options.env ?? process.env;
    const requestedPath = resolve(getPilotConfigFilePath(resolvePilotHome(env)));
    const configPath = join(await realpath(dirname(requestedPath)).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        throw new PilotLocalSettingsError("LOCAL_SETTINGS_READ_FAILED", `Unable to read local settings: ${message}`);
    }), basename(requestedPath));
    const previous = settingsTails.get(configPath) ?? Promise.resolve();
    // Serialize the entire transaction, including reading and validation.
    const update = previous.then(async () => {
        const lockPath = `${configPath}.settings.lock`;
        let lock;
        try {
            lock = await open(lockPath, "wx", 0o600);
        }
        catch (error) {
            if (error.code === "EEXIST") {
                throw new PilotLocalSettingsError("LOCAL_SETTINGS_BUSY", "Local settings are owned by another update or a residual lock. Retry after the owner finishes; residual locks require explicit cleanup.");
            }
            throw error;
        }
        try {
            return await persistSettings(configPath, settings, env, options.projectRoot);
        }
        finally {
            try {
                const owned = await lock.stat({ bigint: true });
                const current = await lstat(lockPath, { bigint: true }).catch((error) => {
                    if (error.code === "ENOENT")
                        return undefined;
                    throw error;
                });
                // Keep the descriptor open until unlink; never release a path already
                // observed to belong to a replacement owner (including a symlink).
                if (current?.dev === owned.dev && current.ino === owned.ino)
                    await rm(lockPath);
            }
            finally {
                await lock.close();
            }
        }
    });
    const tail = update.then(() => undefined, () => undefined);
    settingsTails.set(configPath, tail);
    try {
        return await update;
    }
    finally {
        if (settingsTails.get(configPath) === tail)
            settingsTails.delete(configPath);
    }
}
async function persistSettings(configPath, settings, env, projectRoot) {
    const original = await readFile(configPath, "utf8").catch((error) => {
        logLoopCatch("pilot-settings:read", error, "warn");
        const message = error instanceof Error ? error.message : String(error);
        throw new PilotLocalSettingsError("LOCAL_SETTINGS_READ_FAILED", `Unable to read local settings: ${message}`);
    });
    const document = parseDocument(original, { prettyErrors: false });
    if (document.errors.length > 0 || !isMap(document.contents)) {
        const detail = document.errors[0]?.message ?? "Config root must be a YAML mapping.";
        throw new PilotLocalSettingsError("LOCAL_SETTINGS_YAML_INVALID", `Unable to update local settings: ${detail}`);
    }
    const { applied, cleared } = applySettings(document, settings);
    if (applied.length === 0 && cleared.length === 0) {
        return { applied, cleared, changedPaths: [] };
    }
    const updated = document.toString();
    await validateCandidateConfig(updated, env, projectRoot);
    await atomicWrite(configPath, updated);
    return { applied, cleared, changedPaths: [...applied, ...cleared] };
}
export class PilotLocalSettingsError extends Error {
    code;
    name = "PilotLocalSettingsError";
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
function normalizeSettings(value) {
    if (!isRecord(value)) {
        throw new PilotLocalSettingsError("INVALID_LOCAL_SETTINGS", "localSettings must be an object.");
    }
    const allowedRoots = new Set(["agent", "extension", "tools"]);
    for (const key of Object.keys(value)) {
        if (!allowedRoots.has(key)) {
            throw unsupported(`localSettings.${key}`);
        }
    }
    const settings = {};
    if (value.agent !== undefined) {
        if (!isRecord(value.agent))
            throw invalid("localSettings.agent", "must be an object.");
        const allowed = new Set(["maxContextTokens", "maxOutputTokens", "thinking", "subagents"]);
        for (const key of Object.keys(value.agent)) {
            if (!allowed.has(key))
                throw unsupported(`localSettings.agent.${key}`);
        }
        const agent = {};
        for (const key of ["maxContextTokens", "maxOutputTokens"]) {
            if (value.agent[key] === undefined)
                continue;
            if (value.agent[key] !== null && (!Number.isInteger(value.agent[key]) || value.agent[key] <= 0)) {
                throw invalid(`localSettings.agent.${key}`, "must be a positive integer or null.");
            }
            agent[key] = value.agent[key];
        }
        if (value.agent.thinking !== undefined) {
            if (value.agent.thinking !== null && !isRecord(value.agent.thinking)) {
                throw invalid("localSettings.agent.thinking", "must be an object or null.");
            }
            if (value.agent.thinking !== null) {
                const thinking = value.agent.thinking;
                const allowedThinking = new Set(["enabled", "budgetTokens"]);
                for (const key of Object.keys(thinking)) {
                    if (!allowedThinking.has(key))
                        throw unsupported(`localSettings.agent.thinking.${key}`);
                }
                if (typeof thinking.enabled !== "boolean") {
                    throw invalid("localSettings.agent.thinking.enabled", "must be a boolean.");
                }
                if (thinking.budgetTokens !== undefined
                    && (!Number.isInteger(thinking.budgetTokens) || thinking.budgetTokens < 0)) {
                    throw invalid("localSettings.agent.thinking.budgetTokens", "must be a non-negative integer.");
                }
                agent.thinking = {
                    enabled: thinking.enabled,
                    ...(thinking.budgetTokens !== undefined ? { budgetTokens: thinking.budgetTokens } : {}),
                };
            }
            else {
                agent.thinking = null;
            }
        }
        if (value.agent.subagents !== undefined) {
            if (value.agent.subagents === null) {
                agent.subagents = null;
            }
            else {
                if (!isRecord(value.agent.subagents)) {
                    throw invalid("localSettings.agent.subagents", "must be an object or null.");
                }
                const allowedSubagents = new Set(["default", "timeoutMs", "maxDepth"]);
                for (const key of Object.keys(value.agent.subagents)) {
                    if (!allowedSubagents.has(key))
                        throw unsupported(`localSettings.agent.subagents.${key}`);
                }
                const subagents = {};
                if (value.agent.subagents.default !== undefined) {
                    const model = value.agent.subagents.default;
                    if (model !== null && (typeof model !== "string" || model.trim().length === 0)) {
                        throw invalid("localSettings.agent.subagents.default", 'must be a non-empty "provider/model" string, "inherit", or null.');
                    }
                    subagents.default = model === null ? null : model.trim();
                }
                if (value.agent.subagents.timeoutMs !== undefined) {
                    const timeoutMs = value.agent.subagents.timeoutMs;
                    if (timeoutMs !== null && (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs <= 0)) {
                        throw invalid("localSettings.agent.subagents.timeoutMs", "must be a positive integer or null.");
                    }
                    subagents.timeoutMs = timeoutMs;
                }
                if (value.agent.subagents.maxDepth !== undefined) {
                    const maxDepth = value.agent.subagents.maxDepth;
                    if (maxDepth !== null && (typeof maxDepth !== "number" || !Number.isSafeInteger(maxDepth) || maxDepth < 0)) {
                        throw invalid("localSettings.agent.subagents.maxDepth", "must be a non-negative safe integer or null.");
                    }
                    subagents.maxDepth = maxDepth;
                }
                agent.subagents = subagents;
            }
        }
        settings.agent = agent;
    }
    if (value.extension !== undefined) {
        if (!isRecord(value.extension))
            throw invalid("localSettings.extension", "must be an object.");
        const allowed = new Set(["includeHookEvents", "builtinPluginsEnabled"]);
        for (const key of Object.keys(value.extension)) {
            if (!allowed.has(key))
                throw unsupported(`localSettings.extension.${key}`);
        }
        const extension = {};
        if (value.extension.includeHookEvents !== undefined) {
            if (value.extension.includeHookEvents !== null && typeof value.extension.includeHookEvents !== "boolean") {
                throw invalid("localSettings.extension.includeHookEvents", "must be a boolean or null.");
            }
            extension.includeHookEvents = value.extension.includeHookEvents;
        }
        if (value.extension.builtinPluginsEnabled !== undefined) {
            const enabled = value.extension.builtinPluginsEnabled;
            if (enabled !== null && !isRecord(enabled)) {
                throw invalid("localSettings.extension.builtinPluginsEnabled", "must be an object of booleans or null.");
            }
            if (enabled !== null) {
                const normalized = {};
                for (const [name, value] of Object.entries(enabled)) {
                    if (!name.trim() || typeof value !== "boolean") {
                        throw invalid("localSettings.extension.builtinPluginsEnabled", "must be an object with non-empty keys and boolean values.");
                    }
                    normalized[name] = value;
                }
                extension.builtinPluginsEnabled = normalized;
            }
            else {
                extension.builtinPluginsEnabled = null;
            }
        }
        settings.extension = extension;
    }
    if (value.tools !== undefined) {
        if (!isRecord(value.tools))
            throw invalid("localSettings.tools", "must be an object.");
        for (const key of Object.keys(value.tools)) {
            if (key !== "webSearch")
                throw unsupported(`localSettings.tools.${key}`);
        }
        const tools = {};
        if (value.tools.webSearch !== undefined) {
            if (!isRecord(value.tools.webSearch)) {
                throw invalid("localSettings.tools.webSearch", "must be an object.");
            }
            for (const key of Object.keys(value.tools.webSearch)) {
                if (key !== "enabled")
                    throw unsupported(`localSettings.tools.webSearch.${key}`);
            }
            const webSearch = {};
            if (value.tools.webSearch.enabled !== undefined) {
                const enabled = value.tools.webSearch.enabled;
                if (enabled !== null && typeof enabled !== "boolean") {
                    throw invalid("localSettings.tools.webSearch.enabled", "must be a boolean or null.");
                }
                webSearch.enabled = enabled;
            }
            tools.webSearch = webSearch;
        }
        settings.tools = tools;
    }
    return settings;
}
function applySettings(document, settings) {
    const applied = [];
    const cleared = [];
    const set = (path, value) => {
        const label = path.join(".");
        if (value === null) {
            document.deleteIn(path);
            cleared.push(label);
        }
        else {
            document.setIn(path, value);
            applied.push(label);
        }
    };
    if (settings.agent) {
        if (settings.agent.maxContextTokens !== undefined)
            set(["agent", "maxContextTokens"], settings.agent.maxContextTokens);
        if (settings.agent.maxOutputTokens !== undefined)
            set(["agent", "maxOutputTokens"], settings.agent.maxOutputTokens);
        if (settings.agent.thinking !== undefined)
            set(["agent", "thinking"], settings.agent.thinking);
        if (settings.agent.subagents === null) {
            set(["agent", "subagents"], null);
        }
        else if (settings.agent.subagents) {
            if (settings.agent.subagents.default !== undefined) {
                set(["agent", "subagents", "default"], settings.agent.subagents.default);
            }
            if (settings.agent.subagents.timeoutMs !== undefined) {
                set(["agent", "subagents", "timeoutMs"], settings.agent.subagents.timeoutMs);
            }
            if (settings.agent.subagents.maxDepth !== undefined) {
                set(["agent", "subagents", "maxDepth"], settings.agent.subagents.maxDepth);
            }
        }
    }
    if (settings.extension?.includeHookEvents !== undefined) {
        set(["extension", "includeHookEvents"], settings.extension.includeHookEvents);
    }
    if (settings.extension?.builtinPluginsEnabled !== undefined) {
        set(["extension", "builtinPluginsEnabled"], settings.extension.builtinPluginsEnabled);
    }
    if (settings.tools?.webSearch?.enabled !== undefined) {
        set(["tools", "webSearch", "enabled"], settings.tools.webSearch.enabled);
    }
    return { applied, cleared };
}
async function validateCandidateConfig(candidate, env, projectRoot) {
    const validationHome = await mkdtemp(join(tmpdir(), "pilotdeck-sdk-settings-"));
    try {
        await writeFile(getPilotConfigFilePath(validationHome), candidate, "utf8");
        loadPilotConfig({
            projectRoot,
            env: { ...env, PILOT_HOME: validationHome },
        });
    }
    catch (error) {
        logLoopCatch("pilot-settings:validate", error, "warn");
        if (error instanceof PilotLocalSettingsError)
            throw error;
        const message = error instanceof Error ? error.message : String(error);
        throw new PilotLocalSettingsError("LOCAL_SETTINGS_INVALID", `localSettings failed PilotDeck validation: ${message}`);
    }
    finally {
        await rm(validationHome, { recursive: true, force: true });
    }
}
async function atomicWrite(path, content) {
    const temporaryPath = join(dirname(path), `.${basename(path)}.sdk-${randomUUID()}.tmp`);
    let originalMode;
    try {
        originalMode = (await stat(path)).mode;
    }
    catch (error) {
        logLoopCatch("pilot-settings:stat", error, "debug");
        // readFile above already gave the caller the useful error; retain the
        // platform default only if the file vanished between read and write.
    }
    try {
        await writeFile(temporaryPath, content, { encoding: "utf8", flag: "wx", mode: originalMode });
        await rename(temporaryPath, path);
    }
    catch (error) {
        logLoopCatch("pilot-settings:atomic-write", error, "warn");
        await rm(temporaryPath, { force: true }).catch((cleanupError) => {
            logLoopCatch("pilot-settings:temporary-cleanup", cleanupError, "warn");
        });
        const message = error instanceof Error ? error.message : String(error);
        throw new PilotLocalSettingsError("LOCAL_SETTINGS_WRITE_FAILED", `Unable to write local settings: ${message}`);
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function invalid(path, suffix) {
    return new PilotLocalSettingsError("INVALID_LOCAL_SETTINGS", `${path} ${suffix}`);
}
function unsupported(path) {
    return new PilotLocalSettingsError("UNSUPPORTED_LOCAL_SETTING", `${path} is not supported by PilotDeck localSettings.`);
}
