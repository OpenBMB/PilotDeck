import { isWebSearchProvider, SERPAPI_ENGINES } from "./webSearchProviders.js";
import { isRecord } from "../../model/config/schema.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
/**
 * Parse the optional `tools` section of `pilotdeck.yaml`.
 *
 *   tools:
 *     webSearch:
 *       enabled: true
 *       provider: glm                    # See webSearchProviders.ts for supported providers
 *       apiKey: "..."
 *       endpoint: https://api.z.ai/api/paas/v4/web_search
 *
 * Unknown fields produce non-fatal warnings so future additions don't break
 * older deployments. Returns `undefined` when no webSearch block exists.
 * Preserve a present but empty block: legacy configs use it to opt into
 * search with credentials supplied by the environment.
 */
export function parseToolsConfig(rawTools, diagnostics) {
    if (rawTools === undefined) {
        return undefined;
    }
    if (!isRecord(rawTools)) {
        diagnostics.push({
            code: "TOOLS_CONFIG_INVALID",
            severity: "fatal",
            message: "tools config must be an object.",
            path: "tools",
            recoverable: false,
        });
        return undefined;
    }
    const webSearch = parseWebSearch(rawTools.webSearch, diagnostics);
    for (const key of Object.keys(rawTools)) {
        if (key !== "webSearch") {
            diagnostics.push({
                code: "TOOLS_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown tools config field ${key}.`,
                path: `tools.${key}`,
                recoverable: true,
            });
        }
    }
    if (!webSearch) {
        return undefined;
    }
    return { webSearch };
}
function parseWebSearch(raw, diagnostics) {
    if (raw === undefined) {
        return undefined;
    }
    if (!isRecord(raw)) {
        diagnostics.push({
            code: "TOOLS_WEB_SEARCH_INVALID",
            severity: "fatal",
            message: "tools.webSearch must be an object.",
            path: "tools.webSearch",
            recoverable: false,
        });
        return undefined;
    }
    const result = {};
    if (raw.enabled !== undefined) {
        if (typeof raw.enabled !== "boolean") {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_ENABLED_INVALID",
                severity: "fatal",
                message: "tools.webSearch.enabled must be a boolean.",
                path: "tools.webSearch.enabled",
                recoverable: false,
            });
        }
        else {
            result.enabled = raw.enabled;
        }
    }
    if (result.enabled === false) {
        return { enabled: false };
    }
    if (raw.provider !== undefined) {
        if (!isWebSearchProvider(raw.provider)) {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_PROVIDER_INVALID",
                severity: "fatal",
                message: "tools.webSearch.provider must be a supported search provider.",
                path: "tools.webSearch.provider",
                recoverable: false,
            });
        }
        else {
            result.provider = raw.provider;
        }
    }
    const searchEngine = parseEnumField(raw.searchEngine, [...SERPAPI_ENGINES], "tools.webSearch.searchEngine", "TOOLS_WEB_SEARCH_ENGINE_INVALID", diagnostics);
    if (searchEngine)
        result.searchEngine = searchEngine;
    if (raw.apiKey !== undefined) {
        if (typeof raw.apiKey !== "string" || raw.apiKey.trim().length === 0) {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_API_KEY_INVALID",
                severity: "fatal",
                message: "tools.webSearch.apiKey must be a non-empty string.",
                path: "tools.webSearch.apiKey",
                recoverable: false,
            });
        }
        else {
            result.apiKey = raw.apiKey.trim();
        }
    }
    if (raw.endpoint !== undefined) {
        if (typeof raw.endpoint !== "string" || raw.endpoint.trim().length === 0) {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_ENDPOINT_INVALID",
                severity: "fatal",
                message: "tools.webSearch.endpoint must be a non-empty URL string.",
                path: "tools.webSearch.endpoint",
                recoverable: false,
            });
        }
        else {
            const endpoint = raw.endpoint.trim();
            try {
                const parsed = new URL(endpoint);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
                    throw new Error("unsupported protocol");
                result.endpoint = endpoint;
            }
            catch (error) {
                logLoopCatch("pilot-tools:web-search-endpoint", error, "debug");
                diagnostics.push({
                    code: "TOOLS_WEB_SEARCH_ENDPOINT_INVALID",
                    severity: "fatal",
                    message: "tools.webSearch.endpoint must be an HTTP(S) URL.",
                    path: "tools.webSearch.endpoint",
                    recoverable: false,
                });
            }
        }
    }
    const customProvider = parseCustomProvider(raw.customProvider, diagnostics);
    if (customProvider) {
        result.customProvider = customProvider;
    }
    // Soft-deprecate removed legacy fields. Emit warnings + ignore so existing
    // yamls don't break during migration to provider/apiKey/endpoint.
    if (raw.region !== undefined) {
        diagnostics.push({
            code: "TOOLS_WEB_SEARCH_REGION_DEPRECATED",
            severity: "warning",
            message: "tools.webSearch.region has been removed. Select tools.webSearch.provider instead.",
            path: "tools.webSearch.region",
            recoverable: true,
        });
    }
    if (raw.tavilyApiKey !== undefined) {
        diagnostics.push({
            code: "TOOLS_WEB_SEARCH_TAVILY_KEY_DEPRECATED",
            severity: "warning",
            message: "tools.webSearch.tavilyApiKey has been removed. Set tools.webSearch.provider: tavily and use tools.webSearch.apiKey.",
            path: "tools.webSearch.tavilyApiKey",
            recoverable: true,
        });
    }
    for (const key of Object.keys(raw)) {
        if (key !== "enabled" && key !== "provider" && key !== "apiKey" && key !== "endpoint" && key !== "customProvider" && key !== "searchEngine" && key !== "region" && key !== "tavilyApiKey") {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown tools.webSearch field ${key}.`,
                path: `tools.webSearch.${key}`,
                recoverable: true,
            });
        }
    }
    // Presence is meaningful even if every legacy/unknown field was discarded.
    return result;
}
function parseCustomProvider(raw, diagnostics) {
    if (raw === undefined)
        return undefined;
    if (!isRecord(raw)) {
        diagnostics.push({
            code: "TOOLS_WEB_SEARCH_CUSTOM_PROVIDER_INVALID",
            severity: "fatal",
            message: "tools.webSearch.customProvider must be an object.",
            path: "tools.webSearch.customProvider",
            recoverable: false,
        });
        return undefined;
    }
    const result = {};
    const auth = parseEnumField(raw.auth, ["bearer", "bodyApiKey", "queryApiKey", "none"], "tools.webSearch.customProvider.auth", "TOOLS_WEB_SEARCH_CUSTOM_AUTH_INVALID", diagnostics);
    if (auth)
        result.auth = auth;
    const method = parseEnumField(raw.method, ["GET", "POST"], "tools.webSearch.customProvider.method", "TOOLS_WEB_SEARCH_CUSTOM_METHOD_INVALID", diagnostics);
    if (method)
        result.method = method;
    for (const field of [
        "name",
        "queryParam",
        "apiKeyParam",
        "resultsPath",
        "titleField",
        "urlField",
        "snippetField",
        "sourceField",
        "publishedAtField",
    ]) {
        const parsed = parseOptionalStringField(raw[field], `tools.webSearch.customProvider.${field}`, diagnostics);
        if (parsed !== undefined) {
            result[field] = parsed;
        }
    }
    for (const key of Object.keys(raw)) {
        if (key !== "auth" &&
            key !== "name" &&
            key !== "method" &&
            key !== "queryParam" &&
            key !== "apiKeyParam" &&
            key !== "resultsPath" &&
            key !== "titleField" &&
            key !== "urlField" &&
            key !== "snippetField" &&
            key !== "sourceField" &&
            key !== "publishedAtField") {
            diagnostics.push({
                code: "TOOLS_WEB_SEARCH_CUSTOM_PROVIDER_UNKNOWN_FIELD",
                severity: "warning",
                message: `Unknown tools.webSearch.customProvider field ${key}.`,
                path: `tools.webSearch.customProvider.${key}`,
                recoverable: true,
            });
        }
    }
    return Object.keys(result).length > 0 ? result : undefined;
}
function parseEnumField(raw, allowed, path, code, diagnostics) {
    if (raw === undefined)
        return undefined;
    if (typeof raw !== "string" || !allowed.includes(raw)) {
        diagnostics.push({
            code,
            severity: "fatal",
            message: `${path} must be one of: ${allowed.join(", ")}.`,
            path,
            recoverable: false,
        });
        return undefined;
    }
    return raw;
}
function parseOptionalStringField(raw, path, diagnostics) {
    if (raw === undefined)
        return undefined;
    if (typeof raw !== "string" || raw.trim().length === 0) {
        diagnostics.push({
            code: "TOOLS_WEB_SEARCH_CUSTOM_STRING_INVALID",
            severity: "fatal",
            message: `${path} must be a non-empty string.`,
            path,
            recoverable: false,
        });
        return undefined;
    }
    return raw.trim();
}
