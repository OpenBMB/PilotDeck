import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseDocument } from "yaml";
import { isRecord } from "../../model/config/schema.js";
import { getPilotConfigFilePath, getPilotProjectConfigFilePath, resolvePilotHome, } from "../paths.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
const SDK_SETTING_SOURCE_PRECEDENCE = ["managed", "user", "project", "local"];
export class PilotSdkSessionSettingsError extends Error {
    code;
    name = "PilotSdkSessionSettingsError";
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
/**
 * Resolve a small, non-secret session overlay from Gateway-local config
 * layers. This does not replace `loadPilotConfig()` or alter the host's
 * global configuration. The result is only consumed while one SDK session's
 * native AgentSession config is constructed.
 */
export function resolvePilotSdkSessionSettings(options) {
    const sources = mergeSources(options.hostSettingSources, options.settingSources);
    let resolved = mergeSettings(undefined, normalizeSettings(options.hostDefaults, "hostDefaults"));
    const managedSettings = normalizeSettings(options.hostManagedSettings, "hostManagedSettings");
    for (const source of sources) {
        const sourceSettings = source === "managed"
            ? managedSettings
            : readSourceSettings(source, options.projectRoot, options.env);
        resolved = mergeSettings(resolved, sourceSettings);
    }
    resolved = mergeSettings(resolved, normalizeSettings(options.settings, "settings"));
    resolved = mergeSettings(resolved, normalizeSettings(options.hostEnforcedSettings, "hostEnforcedSettings"));
    return hasSettings(resolved) ? resolved : undefined;
}
/** Validates SDK-provided settings without reading any Gateway-local files. */
export function validatePilotSdkSessionSettings(value) {
    normalizeSettings(value, "settings");
}
/** Validates a source selector without resolving host paths or content. */
export function validatePilotSdkSettingSources(value) {
    normalizeSources(value);
}
function normalizeSources(value) {
    if (value === undefined)
        return [];
    if (!Array.isArray(value) || value.length === 0) {
        throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTING_SOURCES", "settingSources must be a non-empty array containing managed, user, project, and/or local.");
    }
    if (value.some((source) => source !== "managed" && source !== "user" && source !== "project" && source !== "local")) {
        throw new PilotSdkSessionSettingsError("UNSUPPORTED_SDK_SETTING_SOURCE", "PilotDeck settingSources supports only Gateway-owned managed, user, project, and local sources.");
    }
    if (new Set(value).size !== value.length) {
        throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTING_SOURCES", "settingSources cannot contain duplicate entries.");
    }
    // Source order is Gateway policy, not an SDK-client-controlled precedence
    // mechanism. This mirrors the normal configuration hierarchy regardless of
    // the caller's array ordering.
    return SDK_SETTING_SOURCE_PRECEDENCE.filter((source) => value.includes(source));
}
/** Host-selected sources cannot be removed or reordered by a remote SDK. */
function mergeSources(hostSources, sdkSources) {
    const selected = new Set([
        ...normalizeSources(hostSources),
        ...normalizeSources(sdkSources),
    ]);
    return SDK_SETTING_SOURCE_PRECEDENCE.filter((source) => selected.has(source));
}
function readSourceSettings(source, projectRoot, env) {
    const path = sourcePath(source, projectRoot, env);
    if (!existsSync(path))
        return undefined;
    let document;
    try {
        document = parseDocument(readFileSync(path, "utf8"), { prettyErrors: false });
    }
    catch (error) {
        logLoopCatch("pilot-sdk-settings:read", error, "warn");
        throw new PilotSdkSessionSettingsError("SDK_SETTING_SOURCE_READ_FAILED", `Unable to read ${source} settings source: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (document.errors.length > 0) {
        throw new PilotSdkSessionSettingsError("SDK_SETTING_SOURCE_YAML_INVALID", `Unable to parse ${source} settings source: ${document.errors.map((item) => item.message).join("; ")}`);
    }
    const parsed = document.toJSON();
    if (parsed === null || parsed === undefined)
        return undefined;
    if (!isRecord(parsed)) {
        throw new PilotSdkSessionSettingsError("SDK_SETTING_SOURCE_INVALID", `${source} settings source must have an object root.`);
    }
    // These source paths are normal Gateway configuration files, not a second
    // SDK-only YAML format. Read only the narrow session-overlay namespace so
    // selecting a source never imports models, credentials, plugins, tools, or
    // arbitrary runtime settings into the SDK session.
    return normalizeSettings(extractSourceOverlay(parsed), `${source} settings source`);
}
function extractSourceOverlay(value) {
    const agent = value.agent;
    if (agent === undefined)
        return {};
    if (!isRecord(agent))
        return { agent };
    const overlay = {};
    if (agent.model !== undefined)
        overlay.model = agent.model;
    if (agent.fallbackModel !== undefined)
        overlay.fallbackModel = agent.fallbackModel;
    if (agent.maxContextTokens !== undefined)
        overlay.maxContextTokens = agent.maxContextTokens;
    if (agent.maxOutputTokens !== undefined)
        overlay.maxOutputTokens = agent.maxOutputTokens;
    if (agent.thinking !== undefined) {
        if (!isRecord(agent.thinking)) {
            overlay.thinking = agent.thinking;
        }
        else {
            overlay.thinking = {
                ...(agent.thinking.enabled !== undefined ? { enabled: agent.thinking.enabled } : {}),
                ...(agent.thinking.budgetTokens !== undefined
                    ? { budgetTokens: agent.thinking.budgetTokens }
                    : {}),
            };
        }
    }
    if (agent.subagents !== undefined) {
        if (!isRecord(agent.subagents)) {
            overlay.subagents = agent.subagents;
        }
        else {
            const subagents = {};
            if (agent.subagents.default !== undefined)
                subagents.default = agent.subagents.default;
            if (agent.subagents.timeoutMs !== undefined)
                subagents.timeoutMs = agent.subagents.timeoutMs;
            if (agent.subagents.maxDepth !== undefined)
                subagents.maxDepth = agent.subagents.maxDepth;
            if (Object.keys(subagents).length > 0)
                overlay.subagents = subagents;
        }
    }
    return { agent: overlay };
}
function sourcePath(source, projectRoot, env) {
    if (source === "user")
        return getPilotConfigFilePath(resolvePilotHome(env));
    if (source === "project")
        return getPilotProjectConfigFilePath(projectRoot);
    return resolve(projectRoot, ".pilotdeck", "pilotdeck.local.yaml");
}
function normalizeSettings(value, label) {
    if (value === undefined)
        return undefined;
    if (!isRecord(value)) {
        throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label} must be an object.`);
    }
    for (const key of Object.keys(value)) {
        if (key !== "agent") {
            throw new PilotSdkSessionSettingsError("UNSUPPORTED_SDK_SETTING", `${label}.${key} is not supported; only non-secret agent model, limits, thinking, and subagent settings may be overlaid.`);
        }
    }
    if (value.agent === undefined)
        return {};
    if (!isRecord(value.agent)) {
        throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent must be an object.`);
    }
    const agent = value.agent;
    for (const key of Object.keys(agent)) {
        if (key !== "model" && key !== "fallbackModel" && key !== "maxContextTokens" && key !== "maxOutputTokens" && key !== "thinking" && key !== "subagents") {
            throw new PilotSdkSessionSettingsError("UNSUPPORTED_SDK_SETTING", `${label}.agent.${key} is not supported by the SDK session overlay.`);
        }
    }
    const output = {};
    if (agent.model !== undefined) {
        if (agent.model !== null && (typeof agent.model !== "string" || !agent.model.trim())) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.model must be a non-empty model id or null.`);
        }
        output.model = agent.model === null ? null : agent.model.trim();
    }
    if (agent.fallbackModel !== undefined) {
        if (agent.fallbackModel !== null && (typeof agent.fallbackModel !== "string" || !agent.fallbackModel.trim())) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.fallbackModel must be a non-empty model id or null.`);
        }
        output.fallbackModel = agent.fallbackModel === null ? null : agent.fallbackModel.trim();
    }
    for (const key of ["maxContextTokens", "maxOutputTokens"]) {
        const setting = agent[key];
        if (setting === undefined)
            continue;
        if (typeof setting !== "number" || !Number.isInteger(setting) || setting <= 0) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.${key} must be a positive integer.`);
        }
        output[key] = setting;
    }
    if (agent.thinking !== undefined) {
        if (!isRecord(agent.thinking) || typeof agent.thinking.enabled !== "boolean") {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.thinking must include a boolean enabled field.`);
        }
        for (const key of Object.keys(agent.thinking)) {
            if (key !== "enabled" && key !== "budgetTokens") {
                throw new PilotSdkSessionSettingsError("UNSUPPORTED_SDK_SETTING", `${label}.agent.thinking.${key} is not supported by the SDK session overlay.`);
            }
        }
        const budgetTokens = agent.thinking.budgetTokens;
        if (budgetTokens !== undefined && (typeof budgetTokens !== "number" || !Number.isInteger(budgetTokens) || budgetTokens < 0)) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.thinking.budgetTokens must be a non-negative integer.`);
        }
        output.thinking = {
            enabled: agent.thinking.enabled,
            ...(budgetTokens !== undefined ? { budgetTokens } : {}),
        };
    }
    if (agent.subagents !== undefined) {
        if (!isRecord(agent.subagents)) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.subagents must be an object.`);
        }
        if (Object.keys(agent.subagents).some((key) => key !== "default" && key !== "timeoutMs" && key !== "maxDepth")) {
            throw new PilotSdkSessionSettingsError("UNSUPPORTED_SDK_SETTING", `${label}.agent.subagents supports only default, timeoutMs, and maxDepth for the SDK session overlay.`);
        }
        const defaultModel = agent.subagents.default;
        if (defaultModel !== undefined && defaultModel !== null
            && (typeof defaultModel !== "string" || !defaultModel.trim())) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.subagents.default must be a non-empty model id, "inherit", or null.`);
        }
        const timeoutMs = agent.subagents.timeoutMs;
        if (timeoutMs !== undefined && (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs <= 0)) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.subagents.timeoutMs must be a positive integer.`);
        }
        const maxDepth = agent.subagents.maxDepth;
        if (maxDepth !== undefined && (typeof maxDepth !== "number" || !Number.isSafeInteger(maxDepth) || maxDepth < 0)) {
            throw new PilotSdkSessionSettingsError("INVALID_SDK_SETTINGS", `${label}.agent.subagents.maxDepth must be a non-negative safe integer.`);
        }
        if (defaultModel !== undefined || timeoutMs !== undefined || maxDepth !== undefined) {
            output.subagents = {
                ...(defaultModel !== undefined
                    ? { default: defaultModel === null || defaultModel.trim() === "inherit" ? null : defaultModel.trim() }
                    : {}),
                ...(timeoutMs !== undefined ? { timeoutMs } : {}),
                ...(maxDepth !== undefined ? { maxDepth } : {}),
            };
        }
    }
    return Object.keys(output).length > 0 ? { agent: output } : {};
}
function mergeSettings(base, override) {
    if (!base)
        return override ? structuredClone(override) : undefined;
    if (!override)
        return base;
    return {
        agent: {
            ...(base.agent ?? {}),
            ...(override.agent ?? {}),
            ...((base.agent?.subagents || override.agent?.subagents) ? {
                subagents: {
                    ...(base.agent?.subagents ?? {}),
                    ...(override.agent?.subagents ?? {}),
                },
            } : {}),
        },
    };
}
function hasSettings(value) {
    return Boolean(value?.agent && Object.keys(value.agent).length > 0);
}
