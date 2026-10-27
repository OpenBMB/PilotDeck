import { parseLoopPluginConfig } from "../../agent/loop/plugins/config.js";
import { existsSync, readFileSync } from "node:fs";
import { parseDocument } from "yaml";
import { parseAlwaysOnConfig } from "../../always-on/config/parseAlwaysOnConfig.js";
import { parseCronConfig } from "../../cron/config/parseCronConfig.js";
import { parseModelConfig } from "../../model/config/parseModelConfig.js";
import { isRecord } from "../../model/config/schema.js";
import { ModelConfigError } from "../../model/protocol/errors.js";
import { getPilotConfigFilePath, getPilotMemoryRootDir, getPilotProjectConfigFilePath, resolvePilotHome, } from "../paths.js";
import { sha256, stableStringify } from "./hash.js";
import { mergeConfigSources } from "./merge.js";
import { applyProjectBinding } from "../staffdeck/projectBinding.js";
import { parseMemoryConfig } from "./parseMemoryConfig.js";
import { parseAdaptersConfig, parseGatewayConfig } from "./parseGatewayConfig.js";
import { parseToolsConfig } from "./parseToolsConfig.js";
import { parseModulesConfig } from "./parseModulesConfig.js";
import { parseRunPolicyConfig } from "./parseRunPolicyConfig.js";
import { parseRouterConfig } from "../../router/config/parseRouterConfig.js";
import { redactConfig } from "./redact.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
import { PilotConfigError, } from "./types.js";
import { DEFAULT_RUNTIME_CONTEXT_SURFACE, isRuntimeContextSurface, } from "../../context/RuntimeContextSurface.js";
import { DEFAULT_INTERACTION_PROFILE_NAME, isInteractionProfileName, } from "../../interaction/InteractionProfile.js";
import { DEFAULT_SANDBOX_MODE, SANDBOX_MODES, isSandboxMode, resolveSandboxMode, } from "../../tool/execution-world/SandboxPort.js";
const SUPPORTED_SCHEMA_VERSION = 1;
const ENV_CONFIG_OVERRIDES = [
    ["PILOT_AGENT_MODEL", ["agent", "model"]],
];
export function resolvePilotConfigPath(options = {}) {
    const env = options.env ?? process.env;
    const envConfigPath = env.PILOTDECK_CONFIG_PATH?.trim();
    return options.configPath ?? envConfigPath ?? getPilotConfigFilePath(resolvePilotHome(env));
}
export function loadPilotConfig(options = {}) {
    const env = options.env ?? process.env;
    const loadedAt = new Date();
    const diagnostics = [];
    const sources = [];
    const pilotHome = resolvePilotHome(env);
    if (env.PILOT_HOME) {
        sources.push({
            kind: "env",
            phase: "bootstrap",
            priority: 30,
            loadedAt,
            contentHash: sha256("PILOT_HOME=<redacted-path>"),
        });
    }
    const defaultConfigPath = resolvePilotConfigPath(options);
    const defaultConfig = readYamlSource(defaultConfigPath, "default", 10, loadedAt, diagnostics, sources);
    // Project configuration is a Gateway-host-owned source. It is resolved
    // before environment overrides so a process-level deployment policy can
    // still take precedence. A missing project file is intentionally a no-op,
    // preserving the historical global-config-only behavior.
    const projectConfigPath = options.projectRoot
        ? getPilotProjectConfigFilePath(options.projectRoot)
        : undefined;
    const projectConfig = projectConfigPath
        ? readYamlSource(projectConfigPath, "project", 20, loadedAt, diagnostics, sources)
        : undefined;
    const envConfig = readEnvOverrides(env);
    if (envConfig) {
        sources.push({
            kind: "env",
            phase: "merge",
            priority: 30,
            loadedAt,
            contentHash: sha256(stableStringify(redactConfig(envConfig))),
        });
    }
    const rawConfig = applyProjectBinding(mergeConfigSources(defaultConfig, projectConfig, envConfig), options.projectRoot, env, true);
    validateTopLevel(rawConfig, diagnostics);
    const schemaVersion = parseSchemaVersion(rawConfig.schemaVersion, diagnostics);
    if (rawConfig.agent === undefined) {
        diagnostics.push({
            code: "CONFIG_AGENT_MISSING",
            severity: "fatal",
            message: "Config must contain an agent section.",
            path: "agent",
            recoverable: false,
        });
    }
    if (rawConfig.model === undefined) {
        diagnostics.push({
            code: "CONFIG_MODEL_MISSING",
            severity: "fatal",
            message: "Config must contain a model section.",
            path: "model",
            recoverable: false,
        });
    }
    throwConfigErrorIfFatal(diagnostics);
    const model = parseModel(rawConfig.model, env, diagnostics);
    const agent = parseAgent(rawConfig.agent, model, diagnostics);
    const extension = parseExtension(rawConfig.extension, diagnostics);
    const memory = parseMemoryConfig(rawConfig.memory, diagnostics, getPilotMemoryRootDir(pilotHome), model);
    const gateway = parseGatewayConfig(rawConfig.gateway, diagnostics);
    const adapters = parseAdaptersConfig(rawConfig.adapters, diagnostics);
    const router = parseRouterSection(rawConfig.router, model, diagnostics);
    if (router?.scenarios?.default && agent.model.id !== router.scenarios.default.id) {
        // Soft-recover instead of crashing: many users update agent.model through
        // onboarding/UI without touching the router block, leaving the two out of
        // sync. Treating that as fatal locks them out of the gateway entirely
        // (see issue: customer reinstall doesn't help because pilotdeck.yaml
        // survives the wipe). Auto-align router.scenarios.default to agent.model
        // and warn — agent.model is the canonical source of truth.
        const previousId = router.scenarios.default.id;
        router.scenarios.default = {
            id: agent.model.id,
            provider: agent.model.provider,
            model: agent.model.model,
        };
        diagnostics.push({
            code: "CONFIG_MODEL_CONFLICT",
            severity: "warning",
            message: `agent.model (${agent.model.id}) and router.scenarios.default (${previousId}) ` +
                `disagree. Using agent.model and overriding router.scenarios.default ` +
                `at runtime. Update the yaml to silence this warning.`,
            path: "agent.model",
            recoverable: true,
        });
    }
    const alwaysOn = parseAlwaysOnConfig(rawConfig.alwaysOn, diagnostics);
    const cron = parseCronConfig(rawConfig.cron, diagnostics);
    const tools = parseToolsConfig(rawConfig.tools, diagnostics);
    const modules = parseModulesConfig(rawConfig.modules, pilotHome, diagnostics, env);
    const agentLoop = parseLoopPluginConfig(rawConfig.agentLoop);
    const runPolicy = parseRunPolicyConfig(rawConfig.runPolicy, diagnostics);
    const telemetry = parseTelemetryConfig(rawConfig.telemetry);
    const proxy = parseProxyConfig(rawConfig, diagnostics);
    throwConfigErrorIfFatal(diagnostics);
    const redactedSnapshotConfig = redactConfig({
        agent,
        model,
        extension,
        memory,
        gateway,
        adapters,
        router,
        alwaysOn,
        cron,
        tools,
        telemetry,
        proxy,
        modules,
        runPolicy,
        agentLoop,
    });
    return deepFreeze({
        version: options.version ?? 1,
        schemaVersion,
        loadedAt,
        contentHash: sha256(stableStringify(redactedSnapshotConfig)),
        sources,
        diagnostics,
        config: {
            agentLoop,
            agent,
            model,
            extension,
            ...(memory ? { memory } : {}),
            ...(gateway ? { gateway } : {}),
            ...(adapters ? { adapters } : {}),
            ...(router ? { router } : {}),
            ...(alwaysOn ? { alwaysOn } : {}),
            ...(cron ? { cron } : {}),
            ...(tools ? { tools } : {}),
            telemetry,
            ...(proxy ? { proxy } : {}),
            ...(modules ? { modules } : {}),
            ...(runPolicy ? { runPolicy } : {}),
        },
    });
}
function readYamlSource(path, kind, priority, loadedAt, diagnostics, sources) {
    if (!existsSync(path)) {
        return undefined;
    }
    let content;
    try {
        content = readFileSync(path, "utf8");
    }
    catch (error) {
        logLoopCatch("pilot-config:read-yaml", error, "warn", { path, kind });
        diagnostics.push({
            code: "CONFIG_READ_FAILED",
            severity: "fatal",
            message: `Failed to read ${kind} config.`,
            path,
            source: { kind, path },
            hint: error instanceof Error ? error.message : undefined,
            recoverable: false,
        });
        return undefined;
    }
    sources.push({
        kind,
        priority,
        loadedAt,
        path,
        contentHash: sha256(content),
    });
    try {
        const document = parseDocument(content, { prettyErrors: false });
        if (document.errors.length > 0) {
            diagnostics.push({
                code: "CONFIG_YAML_INVALID",
                severity: "fatal",
                message: `Failed to parse ${kind} config YAML.`,
                path,
                source: { kind, path },
                hint: document.errors.map((yamlError) => yamlError.message).join("; "),
                recoverable: false,
            });
            return undefined;
        }
        const parsed = document.toJSON();
        if (parsed === null || parsed === undefined) {
            return {};
        }
        if (!isRecord(parsed)) {
            diagnostics.push({
                code: "CONFIG_ROOT_INVALID",
                severity: "fatal",
                message: `${kind} config root must be an object.`,
                path,
                source: { kind, path },
                recoverable: false,
            });
            return undefined;
        }
        return parsed;
    }
    catch (error) {
        logLoopCatch("pilot-config:parse-yaml", error, "warn", { path, kind });
        diagnostics.push({
            code: "CONFIG_YAML_INVALID",
            severity: "fatal",
            message: `Failed to parse ${kind} config YAML.`,
            path,
            source: { kind, path },
            hint: error instanceof Error ? error.message : undefined,
            recoverable: false,
        });
        return undefined;
    }
}
function readEnvOverrides(env) {
    const output = {};
    for (const [envName, path] of ENV_CONFIG_OVERRIDES) {
        const value = env[envName];
        if (!value) {
            continue;
        }
        setPath(output, path, value);
    }
    return Object.keys(output).length > 0 ? output : undefined;
}
function setPath(target, path, value) {
    let cursor = target;
    for (let index = 0; index < path.length - 1; index += 1) {
        const key = path[index];
        const next = cursor[key];
        if (!isRecord(next)) {
            cursor[key] = {};
        }
        cursor = cursor[key];
    }
    cursor[path[path.length - 1]] = value;
}
function validateTopLevel(rawConfig, diagnostics) {
    if (!isRecord(rawConfig)) {
        diagnostics.push({
            code: "CONFIG_ROOT_INVALID",
            severity: "fatal",
            message: "Config root must be an object.",
            recoverable: false,
        });
        return;
    }
    if ("pilot" in rawConfig) {
        diagnostics.push({
            code: "CONFIG_PILOT_SECTION_FORBIDDEN",
            severity: "fatal",
            message: "YAML config must not contain a pilot section. Use PILOT_HOME for PilotHome.",
            path: "pilot",
            recoverable: false,
        });
    }
    const allowedKeys = new Set([
        "schemaVersion",
        "agent",
        "model",
        "extension",
        "memory",
        "gateway",
        "adapters",
        "router",
        "alwaysOn",
        "cron",
        "tools",
        "proxy",
        // Reserved namespace for ui/server (Web UI Express bridge). The PilotDeck
        // gateway does not parse `webui.*` itself but tolerates it so a single
        // ~/.pilotdeck/pilotdeck.yaml can carry both gateway-side and ui-side
        // config without producing diagnostic noise.
        "webui",
        "telemetry",
        "modules",
        "runPolicy",
        "agentLoop",
    ]);
    for (const key of Object.keys(rawConfig)) {
        if (!allowedKeys.has(key)) {
            diagnostics.push({
                code: "CONFIG_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown top-level config field ${key}.`,
                path: key,
                recoverable: true,
            });
        }
    }
}
function parseAgent(rawAgent, modelConfig, diagnostics) {
    if (!isRecord(rawAgent)) {
        diagnostics.push({
            code: "CONFIG_AGENT_INVALID",
            severity: "fatal",
            message: "Agent config must be an object.",
            path: "agent",
            recoverable: false,
        });
        throwConfigErrorIfFatal(diagnostics);
        throw new Error("Unreachable after fatal agent config diagnostic.");
    }
    const model = parseAgentModelSelection(rawAgent.model, "agent.model", modelConfig, diagnostics);
    const sandboxMode = parseSandboxMode(rawAgent.sandboxMode, diagnostics);
    const runtimeContextSurface = parseRuntimeContextSurface(rawAgent.runtimeContextSurface, diagnostics);
    const interactionProfile = parseInteractionProfile(rawAgent.interactionProfile, diagnostics);
    const subagents = parseAgentSubagents(rawAgent.subagents, modelConfig, diagnostics);
    const maxContextTokens = readOptionalPositiveInteger(rawAgent.maxContextTokens, "agent.maxContextTokens");
    const maxOutputTokens = readOptionalPositiveInteger(rawAgent.maxOutputTokens, "agent.maxOutputTokens");
    const thinking = parseAgentThinking(rawAgent.thinking);
    if (rawAgent.fallbackModel !== undefined) {
        diagnostics.push({
            code: "CONFIG_AGENT_FALLBACK_MODEL_DEPRECATED",
            severity: "warning",
            message: "agent.fallbackModel has been removed. Move the value to router.fallback.default to keep fallback behaviour.",
            path: "agent.fallbackModel",
            recoverable: true,
        });
    }
    throwConfigErrorIfFatal(diagnostics);
    return {
        model,
        sandboxMode,
        ...(runtimeContextSurface ? { runtimeContextSurface } : {}),
        ...(interactionProfile ? { interactionProfile } : {}),
        ...(maxContextTokens !== undefined ? { maxContextTokens } : {}),
        ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
        ...(thinking ? { thinking } : {}),
        ...(subagents ? { subagents } : {}),
    };
}
function parseSandboxMode(value, diagnostics) {
    if (value === undefined || value === null)
        return DEFAULT_SANDBOX_MODE;
    if (isSandboxMode(value))
        return value;
    diagnostics.push({
        code: "CONFIG_AGENT_SANDBOX_MODE_INVALID",
        severity: "warning",
        message: `agent.sandboxMode must be ${SANDBOX_MODES.join(", ")}; using ${DEFAULT_SANDBOX_MODE}.`,
        path: "agent.sandboxMode",
        recoverable: true,
    });
    return resolveSandboxMode(value);
}
function parseInteractionProfile(value, diagnostics) {
    if (value === undefined || value === null)
        return DEFAULT_INTERACTION_PROFILE_NAME;
    if (isInteractionProfileName(value))
        return value;
    diagnostics.push({
        code: "CONFIG_AGENT_INTERACTION_PROFILE_INVALID",
        severity: "warning",
        message: "agent.interactionProfile must be interactive, headless, or disabled; using the interactive profile default.",
        path: "agent.interactionProfile",
        recoverable: true,
    });
    return DEFAULT_INTERACTION_PROFILE_NAME;
}
function parseRuntimeContextSurface(value, diagnostics) {
    if (value === undefined || value === null)
        return DEFAULT_RUNTIME_CONTEXT_SURFACE;
    if (isRuntimeContextSurface(value))
        return value;
    diagnostics.push({
        code: "CONFIG_AGENT_RUNTIME_CONTEXT_SURFACE_INVALID",
        severity: "warning",
        message: "agent.runtimeContextSurface must be system_prompt or user_message; using the system_prompt profile default.",
        path: "agent.runtimeContextSurface",
        recoverable: true,
    });
    return DEFAULT_RUNTIME_CONTEXT_SURFACE;
}
function parseAgentThinking(value) {
    if (value === undefined || value === null)
        return undefined;
    if (!isRecord(value))
        return undefined;
    if (value.enabled !== true)
        return undefined;
    return {
        enabled: true,
        ...(typeof value.budgetTokens === "number" ? { budgetTokens: value.budgetTokens } : {}),
    };
}
function parseAgentSubagents(value, modelConfig, diagnostics) {
    if (value === undefined) {
        return undefined;
    }
    if (!isRecord(value)) {
        throw new PilotConfigError("CONFIG_AGENT_SUBAGENTS_INVALID", "agent.subagents must be an object.");
    }
    for (const key of Object.keys(value)) {
        if (key === "params" &&
            !(isRecord(value.params) && Object.keys(value.params).length === 0)) {
            diagnostics.push({
                code: "CONFIG_AGENT_SUBAGENTS_PARAMS_UNSUPPORTED",
                severity: "warning",
                message: "agent.subagents.params is not supported and will be ignored.",
                path: "agent.subagents.params",
                recoverable: true,
            });
        }
        else if (key !== "timeoutMs" && key !== "maxDepth" && key !== "default" && key !== "params") {
            diagnostics.push({
                code: "CONFIG_AGENT_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown agent.subagents field ${key}.`,
                path: `agent.subagents.${key}`,
                recoverable: true,
            });
        }
    }
    let defaultModel;
    if (value.default !== undefined && value.default !== null) {
        if (typeof value.default === "string" && value.default.trim() === "inherit") {
            defaultModel = undefined;
        }
        else {
            defaultModel = parseSubagentDefaultModelSelection(value.default, modelConfig, diagnostics);
        }
    }
    const maxDepth = readOptionalNonNegativeInteger(value.maxDepth, "agent.subagents.maxDepth");
    return {
        ...(defaultModel ? { default: defaultModel } : {}),
        timeoutMs: readOptionalPositiveInteger(value.timeoutMs, "agent.subagents.timeoutMs"),
        maxDepth: readOptionalNonNegativeInteger(value.maxDepth, "agent.subagents.maxDepth"),
    };
}
function parseSubagentDefaultModelSelection(value, modelConfig, diagnostics) {
    const path = "agent.subagents.default";
    if (typeof value !== "string" || value.trim().length === 0) {
        diagnostics.push({
            code: "CONFIG_AGENT_SUBAGENT_MODEL_INVALID",
            severity: "warning",
            message: `${path} must be inherit or a provider/model string. Inheriting agent.model instead.`,
            path,
            recoverable: true,
        });
        return undefined;
    }
    const trimmed = value.trim();
    const separatorIndex = trimmed.indexOf("/");
    const providerId = separatorIndex >= 0 ? trimmed.slice(0, separatorIndex) : "";
    const modelId = separatorIndex >= 0 ? trimmed.slice(separatorIndex + 1) : "";
    if (!providerId || !modelId) {
        diagnostics.push({
            code: "CONFIG_AGENT_SUBAGENT_MODEL_INVALID",
            severity: "warning",
            message: `${path} must use provider/model format. Inheriting agent.model instead.`,
            path,
            recoverable: true,
        });
        return undefined;
    }
    const provider = modelConfig.providers[providerId];
    if (!provider) {
        diagnostics.push({
            code: "CONFIG_AGENT_SUBAGENT_PROVIDER_NOT_FOUND",
            severity: "warning",
            message: `${path} references unknown provider ${providerId}. Inheriting agent.model instead.`,
            path,
            recoverable: true,
        });
        return undefined;
    }
    if (!provider.models[modelId]) {
        diagnostics.push({
            code: "CONFIG_AGENT_SUBAGENT_MODEL_NOT_FOUND",
            severity: "warning",
            message: `${path} references unknown model ${modelId} for provider ${providerId}. Inheriting agent.model instead.`,
            path,
            recoverable: true,
        });
        return undefined;
    }
    return {
        id: trimmed,
        provider: providerId,
        model: modelId,
    };
}
function parseAgentModelSelection(value, path, modelConfig, diagnostics) {
    if (typeof value !== "string" || value.length === 0) {
        diagnostics.push({
            code: "CONFIG_AGENT_MODEL_INVALID",
            severity: "fatal",
            message: `${path} must be a non-empty provider/model string.`,
            path,
            recoverable: false,
        });
        throwConfigErrorIfFatal(diagnostics);
        throw new Error("Unreachable after fatal agent model diagnostic.");
    }
    const separatorIndex = value.indexOf("/");
    const providerId = separatorIndex >= 0 ? value.slice(0, separatorIndex) : "";
    const modelId = separatorIndex >= 0 ? value.slice(separatorIndex + 1) : "";
    if (!providerId || !modelId) {
        diagnostics.push({
            code: "CONFIG_AGENT_MODEL_INVALID",
            severity: "fatal",
            message: `${path} must use provider/model format.`,
            path,
            recoverable: false,
        });
        throwConfigErrorIfFatal(diagnostics);
        throw new Error("Unreachable after fatal agent model format diagnostic.");
    }
    const provider = modelConfig.providers[providerId];
    if (!provider) {
        diagnostics.push({
            code: "CONFIG_AGENT_PROVIDER_NOT_FOUND",
            severity: "fatal",
            message: `${path} references unknown provider ${providerId}.`,
            path,
            recoverable: false,
        });
        throwConfigErrorIfFatal(diagnostics);
        throw new Error("Unreachable after fatal agent provider diagnostic.");
    }
    if (!provider.models[modelId]) {
        diagnostics.push({
            code: "CONFIG_AGENT_MODEL_NOT_FOUND",
            severity: "fatal",
            message: `${path} references unknown model ${modelId} for provider ${providerId}.`,
            path,
            recoverable: false,
        });
        throwConfigErrorIfFatal(diagnostics);
        throw new Error("Unreachable after fatal agent model lookup diagnostic.");
    }
    return {
        id: value,
        provider: providerId,
        model: modelId,
    };
}
function parseSchemaVersion(value, diagnostics) {
    if (value === undefined) {
        diagnostics.push({
            code: "CONFIG_SCHEMA_VERSION_MISSING",
            severity: "warning",
            message: "schemaVersion is missing; assuming schemaVersion 1.",
            path: "schemaVersion",
            recoverable: true,
        });
        return SUPPORTED_SCHEMA_VERSION;
    }
    if (value !== SUPPORTED_SCHEMA_VERSION) {
        diagnostics.push({
            code: "CONFIG_SCHEMA_VERSION_UNSUPPORTED",
            severity: "fatal",
            message: `Unsupported schemaVersion ${String(value)}.`,
            path: "schemaVersion",
            recoverable: false,
        });
        return SUPPORTED_SCHEMA_VERSION;
    }
    return SUPPORTED_SCHEMA_VERSION;
}
function parseModel(rawModel, env, diagnostics) {
    try {
        return parseModelConfig(rawModel, {
            env,
            onInvalidProvider: (providerId, error) => diagnostics.push({
                code: `MODEL_${error.code.toUpperCase()}`,
                severity: "warning",
                message: error.message,
                path: `model.providers.${providerId}`,
                hint: "This provider was excluded from the runtime. Correct its settings to enable it.",
                recoverable: true,
            }),
        });
    }
    catch (error) {
        logLoopCatch("pilot-config:load", error, "error");
        if (error instanceof ModelConfigError) {
            diagnostics.push({
                code: `MODEL_${error.code.toUpperCase()}`,
                severity: "fatal",
                message: error.message,
                path: "model",
                hint: stringifyDetails(error.details),
                recoverable: false,
            });
            throwConfigErrorIfFatal(diagnostics);
        }
        throw error;
    }
}
function parseExtension(rawExtension, diagnostics) {
    const defaults = {
        builtinPluginsEnabled: {},
        includeHookEvents: false,
    };
    if (rawExtension === undefined) {
        return defaults;
    }
    if (!isRecord(rawExtension)) {
        diagnostics.push({
            code: "CONFIG_EXTENSION_INVALID",
            severity: "fatal",
            message: "extension config must be an object.",
            path: "extension",
            recoverable: false,
        });
        return defaults;
    }
    const extension = { ...defaults };
    if (rawExtension.builtinPluginsEnabled !== undefined) {
        if (isRecord(rawExtension.builtinPluginsEnabled)) {
            extension.builtinPluginsEnabled = Object.fromEntries(Object.entries(rawExtension.builtinPluginsEnabled).filter((entry) => typeof entry[1] === "boolean"));
        }
        else {
            diagnostics.push({
                code: "CONFIG_EXTENSION_BUILTIN_PLUGINS_INVALID",
                severity: "fatal",
                message: "extension.builtinPluginsEnabled must be an object of booleans.",
                path: "extension.builtinPluginsEnabled",
                recoverable: false,
            });
        }
    }
    if (rawExtension.includeHookEvents !== undefined) {
        if (typeof rawExtension.includeHookEvents === "boolean") {
            extension.includeHookEvents = rawExtension.includeHookEvents;
        }
        else {
            diagnostics.push({
                code: "CONFIG_EXTENSION_INCLUDE_HOOK_EVENTS_INVALID",
                severity: "fatal",
                message: "extension.includeHookEvents must be a boolean.",
                path: "extension.includeHookEvents",
                recoverable: false,
            });
        }
    }
    for (const key of Object.keys(rawExtension)) {
        if (key !== "builtinPluginsEnabled" && key !== "includeHookEvents") {
            diagnostics.push({
                code: "CONFIG_EXTENSION_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown extension config field ${key}.`,
                path: `extension.${key}`,
                recoverable: true,
            });
        }
    }
    return extension;
}
function stringifyDetails(details) {
    if (details === undefined) {
        return undefined;
    }
    return stableStringify(redactConfig(details));
}
function readOptionalPositiveInteger(value, path) {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        throw new PilotConfigError("CONFIG_INVALID_VALUE", `${path} must be a positive integer.`);
    }
    return Math.floor(value);
}
function readOptionalNonNegativeInteger(value, path) {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        throw new PilotConfigError("CONFIG_INVALID_VALUE", `${path} must be a non-negative integer.`);
    }
    return Math.floor(value);
}
function throwConfigErrorIfFatal(diagnostics) {
    const fatalDiagnostics = diagnostics.filter((diagnostic) => diagnostic.severity === "fatal");
    if (fatalDiagnostics.length > 0) {
        throw new PilotConfigError(fatalDiagnostics[0].code, fatalDiagnostics[0].message, diagnostics);
    }
}
function parseRouterSection(rawRouter, modelConfig, diagnostics) {
    const result = parseRouterConfig(rawRouter, modelConfig);
    for (const issue of result.diagnostics) {
        diagnostics.push({
            code: issue.code,
            severity: issue.severity,
            message: issue.message,
            path: issue.path,
            hint: issue.hint,
            recoverable: issue.severity !== "fatal",
        });
    }
    return result.config;
}
function parseTelemetryConfig(raw) {
    return {
        enabled: isRecord(raw) && raw.enabled === true,
    };
}
function parseProxyConfig(rawConfig, diagnostics) {
    let raw = rawConfig.proxy;
    // Backward-compat: migrate webui.runtime.httpsProxy → proxy.url
    if (raw === undefined && isRecord(rawConfig.webui)) {
        const webui = rawConfig.webui;
        if (isRecord(webui.runtime)) {
            const runtime = webui.runtime;
            if (typeof runtime.httpsProxy === "string" && runtime.httpsProxy) {
                raw = { url: runtime.httpsProxy };
                diagnostics.push({
                    code: "CONFIG_PROXY_MIGRATED",
                    severity: "info",
                    message: "webui.runtime.httpsProxy has been migrated to the top-level proxy.url field. " +
                        "Please update your pilotdeck.yaml to use proxy.url instead.",
                    path: "webui.runtime.httpsProxy",
                    recoverable: true,
                });
            }
        }
    }
    if (raw === undefined)
        return undefined;
    if (typeof raw === "string") {
        return { url: raw };
    }
    if (!isRecord(raw)) {
        diagnostics.push({
            code: "CONFIG_PROXY_INVALID",
            severity: "warning",
            message: "proxy must be a string or an object with a url field.",
            path: "proxy",
            recoverable: true,
        });
        return undefined;
    }
    if (typeof raw.url !== "string" || !raw.url) {
        diagnostics.push({
            code: "CONFIG_PROXY_URL_MISSING",
            severity: "warning",
            message: "proxy.url must be a non-empty string.",
            path: "proxy.url",
            recoverable: true,
        });
        return undefined;
    }
    const noProxy = typeof raw.noProxy === "string" ? raw.noProxy : undefined;
    return { url: raw.url, ...(noProxy ? { noProxy } : {}) };
}
function deepFreeze(value) {
    if (value && typeof value === "object") {
        Object.freeze(value);
        for (const entryValue of Object.values(value)) {
            deepFreeze(entryValue);
        }
    }
    return value;
}
