import { logCatch } from "../catchLogging.js";
import { WEB_SEARCH_ENDPOINTS } from "../../pilot/config/webSearchProviders.js";
import { additionalSearchRequest, additionalSearchResults, isAdditionalSearchProvider, redactSearchError } from "./additionalWebSearch.js";
import { NetworkFetchError, networkFetch } from "../../network/fetch.js";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
const DEFAULT_GLM_ENDPOINT = "https://api.z.ai/api/paas/v4/web_search";
const DEFAULT_TAVILY_ENDPOINT = "https://api.tavily.com/search";
const DEFAULT_SERPER_ENDPOINT = "https://google.serper.dev/search";
const DEFAULT_BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_ORGANIC_LIMIT = 8;
export function createWebSearchTool(options = {}) {
    const fetchImpl = options.fetchImpl ?? fetch;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const organicLimit = options.organicLimit ?? DEFAULT_ORGANIC_LIMIT;
    return {
        name: "web_search",
        aliases: ["WebSearch"],
        description: `- Searches the web for current information using the configured search provider
- Takes a search query and optional country code (\`gl\`) as input
- Returns structured search data including organic results and, when available, answer box content
- Use this tool for current events, recent documentation, and information beyond the model's knowledge cutoff
- Use this tool when API/SDK/framework usage is unknown, version-sensitive, or likely changed since training. Search with package/service name, version, framework, and the specific method/option/error.

Usage notes:
  - Configure \`tools.webSearch.provider\` as \`glm\`, \`tavily\`, \`serper\`, \`brave\`, \`baidu\`, \`bocha\`, \`exa\`, \`serpapi\`, or \`custom\` in \`pilotdeck.yaml\`
  - Requires \`tools.webSearch.apiKey\`, the provider API key environment variable, or \`CUSTOM_WEB_SEARCH_API_KEY\` unless custom auth is \`none\`
  - The optional \`gl\` parameter is forwarded only by providers that support localization
  - This tool is read-only and does not modify files`,
        kind: "network",
        inputSchema: {
            type: "object",
            required: ["query"],
            additionalProperties: false,
            properties: {
                query: {
                    type: "string",
                    description: "Search query string. Be specific, and include versions or the current year when looking for recent documentation, releases, or current events.",
                },
                gl: {
                    type: "string",
                    description: 'Optional country code for localized results. Defaults to "us"; use "cn" for China-localized results.',
                },
            },
        },
        maxResultBytes: 200_000,
        isReadOnly: () => true,
        isConcurrencySafe: () => true,
        isOpenWorld: () => true,
        checkAvailability: (context) => checkWebSearchAvailability(options, context),
        checkPermissions: async () => ({
            type: "ask",
            reason: {
                type: "tool",
                toolName: "web_search",
                message: "Network search requires permission.",
            },
            request: {
                toolCallId: "",
                toolName: "web_search",
                inputSummary: "web search",
                reason: {
                    type: "tool",
                    toolName: "web_search",
                    message: "Network search requires permission.",
                },
                options: [
                    { id: "allow_once", label: "Allow search" },
                    { id: "deny", label: "Deny" },
                ],
            },
        }),
        execute: async (input, context) => {
            const provider = resolveProvider(options.provider, options.apiKey, context);
            const apiKey = resolveApiKey(options.apiKey, provider, context);
            const custom = normalizeCustomProviderConfig(options.customProvider);
            if (!apiKey && !(provider === "custom" && custom.auth === "none")) {
                throw new PilotDeckToolRuntimeError("setup_required", "web_search requires an API key. Please configure it in Settings → Search.", { tool: "web_search" });
            }
            if (provider === "custom") {
                if (!options.endpoint?.trim()) {
                    throw new PilotDeckToolRuntimeError("setup_required", "web_search custom provider requires an endpoint URL. Please configure it in Settings → Search.", { tool: "web_search" });
                }
                return performCustomSearch({
                    input,
                    context,
                    apiKey: apiKey ?? "",
                    endpoint: options.endpoint,
                    fetchImpl,
                    timeoutMs,
                    organicLimit,
                    custom,
                });
            }
            if (isAdditionalSearchProvider(provider)) {
                return performAdditionalSearch({ input, context, apiKey: apiKey ?? "", provider,
                    endpoint: options.endpoint ?? WEB_SEARCH_ENDPOINTS[provider], searchEngine: options.searchEngine,
                    fetchImpl, timeoutMs, organicLimit });
            }
            if (provider === "tavily") {
                return performTavilySearch({
                    input,
                    context,
                    apiKey: apiKey ?? "",
                    endpoint: options.endpoint ?? DEFAULT_TAVILY_ENDPOINT,
                    fetchImpl,
                    timeoutMs,
                    organicLimit,
                });
            }
            if (provider === "serper") {
                return performSerperSearch({
                    input,
                    context,
                    apiKey: apiKey ?? "",
                    endpoint: options.endpoint ?? DEFAULT_SERPER_ENDPOINT,
                    fetchImpl,
                    timeoutMs,
                    organicLimit,
                });
            }
            if (provider === "brave") {
                return performBraveSearch({
                    input,
                    context,
                    apiKey: apiKey ?? "",
                    endpoint: options.endpoint ?? DEFAULT_BRAVE_ENDPOINT,
                    fetchImpl,
                    timeoutMs,
                    organicLimit,
                });
            }
            return performGlmSearch({
                input,
                context,
                apiKey: apiKey ?? "",
                endpoint: options.endpoint ?? readEnv(context, "GLM_WEB_SEARCH_ENDPOINT") ?? DEFAULT_GLM_ENDPOINT,
                fetchImpl,
                timeoutMs,
                organicLimit,
            });
        },
    };
}
function checkWebSearchAvailability(options, context) {
    const runtimeContext = {
        cwd: context.cwd,
        env: context.env,
    };
    const provider = resolveProvider(options.provider, options.apiKey, runtimeContext);
    const apiKey = resolveApiKey(options.apiKey, provider, runtimeContext);
    const custom = normalizeCustomProviderConfig(options.customProvider);
    if (!apiKey && !(provider === "custom" && custom.auth === "none")) {
        return {
            ok: false,
            code: "setup_required",
            reason: "web_search requires an API key.",
        };
    }
    if (provider === "custom" && !options.endpoint?.trim()) {
        return {
            ok: false,
            code: "setup_required",
            reason: "web_search custom provider requires an endpoint URL.",
        };
    }
    return { ok: true };
}
function resolveProvider(optionProvider, optionApiKey, context) {
    if (optionProvider)
        return optionProvider;
    if (optionApiKey?.trim())
        return "glm";
    const envProviders = [
        ["TAVILY_API_KEY", "tavily"],
        ["GLM_WEB_SEARCH_API_KEY", "glm"],
        ["ZAI_API_KEY", "glm"],
        ["SERPER_API_KEY", "serper"],
        ["BRAVE_API_KEY", "brave"],
        ["CUSTOM_WEB_SEARCH_API_KEY", "custom"],
        ["BAIDU_WEB_SEARCH_API_KEY", "baidu"],
        ["BOCHA_API_KEY", "bocha"],
        ["EXA_API_KEY", "exa"],
        ["SERPAPI_API_KEY", "serpapi"],
    ];
    for (const [name, provider] of envProviders) {
        if (readEnv(context, name))
            return provider;
    }
    return "glm";
}
function resolveApiKey(optionApiKey, provider, context) {
    const fromOption = optionApiKey?.trim();
    if (fromOption) {
        return fromOption;
    }
    if (provider === "tavily")
        return readEnv(context, "TAVILY_API_KEY");
    if (provider === "serper")
        return readEnv(context, "SERPER_API_KEY");
    if (provider === "brave")
        return readEnv(context, "BRAVE_API_KEY");
    if (provider === "custom")
        return readEnv(context, "CUSTOM_WEB_SEARCH_API_KEY");
    if (provider === "baidu")
        return readEnv(context, "BAIDU_WEB_SEARCH_API_KEY");
    if (provider === "bocha")
        return readEnv(context, "BOCHA_API_KEY");
    if (provider === "exa")
        return readEnv(context, "EXA_API_KEY");
    if (provider === "serpapi")
        return readEnv(context, "SERPAPI_API_KEY");
    return readEnv(context, "GLM_WEB_SEARCH_API_KEY") ?? readEnv(context, "ZAI_API_KEY");
}
async function performAdditionalSearch(args) {
    const { input, context, apiKey, provider, endpoint, timeoutMs, fetchImpl, organicLimit } = args;
    const query = input.query.trim();
    if (!query)
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "web_search requires a non-empty `query`.");
    assertHttpEndpoint(endpoint, provider);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const detachAbort = forwardAbort(context.abortSignal, controller);
    try {
        const request = additionalSearchRequest(provider, { endpoint, apiKey, query, limit: organicLimit, searchEngine: args.searchEngine, gl: input.gl });
        const response = await networkFetch(request.url, { ...request.init, signal: controller.signal }, {
            timeoutMs, signal: controller.signal, fetchImpl,
            retry: { maxRetries: 2, baseDelayMs: 500, maxDelayMs: 5_000, retryOnPost: request.init.method === "POST" },
        });
        if (!response.ok)
            throw new Error(`API error (${response.status}): ${await response.text()}`);
        const organic = additionalSearchResults(provider, await response.json(), organicLimit);
        const output = { query, organic };
        return { content: [{ type: "text", text: formatTextSummary(output) }, { type: "json", value: output }], data: output,
            metadata: { provider, endpoint, ...(provider === "serpapi" ? { engine: args.searchEngine ?? "google" } : {}), organicCount: organic.length } };
    }
    catch (error) {
        logCatch("warn", "tool.builtin.webSearch.performAdditionalSearch.catch326", error);
        if (isLocalTimeout(error, controller.signal, context.abortSignal))
            throw new PilotDeckToolRuntimeError("tool_timeout", `web_search (${provider}) timed out after ${timeoutMs}ms.`);
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `web_search (${provider}) request failed: ${redactSearchError(error, apiKey)}`);
    }
    finally {
        clearTimeout(timeout);
        detachAbort?.();
    }
}
function normalizeCustomProviderConfig(config) {
    return {
        auth: config?.auth ?? "bearer",
        name: config?.name?.trim() || "custom",
        method: config?.method ?? "POST",
        queryParam: config?.queryParam?.trim() || "query",
        apiKeyParam: config?.apiKeyParam?.trim() || "api_key",
        resultsPath: config?.resultsPath?.trim() || "",
        titleField: config?.titleField?.trim() || "title",
        urlField: config?.urlField?.trim() || "url",
        snippetField: config?.snippetField?.trim() || "snippet",
        sourceField: config?.sourceField?.trim() || "source",
        publishedAtField: config?.publishedAtField?.trim() || "publishedAt",
    };
}
function readEnv(context, name) {
    const value = (context.env ?? process.env)[name]?.trim();
    return value && value.length > 0 ? value : undefined;
}
function assertHttpEndpoint(endpoint, provider) {
    try {
        const parsed = new URL(endpoint);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
            throw new Error("unsupported protocol");
    }
    catch (caughtError) {
        logCatch("warn", "tool.builtin.webSearch.assertHttpEndpoint.catch359", caughtError);
        throw new PilotDeckToolRuntimeError("setup_required", `web_search (${provider}) requires a valid HTTP(S) endpoint URL.`);
    }
}
async function performSerperSearch(args) {
    return performStructuredProviderSearch({ ...args, provider: "serper" });
}
async function performBraveSearch(args) {
    return performStructuredProviderSearch({ ...args, provider: "brave" });
}
async function performStructuredProviderSearch(args) {
    const { provider, input, context, apiKey, endpoint, fetchImpl, timeoutMs, organicLimit } = args;
    assertHttpEndpoint(endpoint, provider);
    const query = input.query.trim();
    if (!query) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "web_search requires a non-empty `query`.");
    }
    const url = new URL(endpoint);
    let requestUrl = url.toString();
    const headers = { Accept: "application/json" };
    let body;
    if (provider === "serper") {
        headers["X-API-KEY"] = apiKey;
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({ q: query, num: organicLimit, ...(input.gl?.trim() ? { gl: input.gl.trim() } : {}) });
    }
    else {
        headers["X-Subscription-Token"] = apiKey;
        url.searchParams.set("q", query);
        url.searchParams.set("count", String(organicLimit));
        if (input.gl?.trim())
            url.searchParams.set("country", input.gl.trim());
        requestUrl = url.toString();
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const detachAbort = forwardAbort(context.abortSignal, controller);
    let response;
    try {
        response = await networkFetch(requestUrl, {
            method: provider === "serper" ? "POST" : "GET",
            headers,
            ...(body ? { body } : {}),
            signal: controller.signal,
        }, {
            timeoutMs,
            signal: controller.signal,
            fetchImpl,
            retry: { maxRetries: 2, baseDelayMs: 500, maxDelayMs: 5_000, retryOnPost: provider === "serper" },
        });
    }
    catch (error) {
        logCatch("warn", "tool.builtin.webSearch.performStructuredProviderSearch.catch435", error);
        if (isLocalTimeout(error, controller.signal, context.abortSignal)) {
            throw new PilotDeckToolRuntimeError("tool_timeout", `web_search (${provider}) timed out after ${timeoutMs}ms.`);
        }
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `web_search (${provider}) request failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    finally {
        clearTimeout(timeout);
        detachAbort?.();
    }
    if (!response.ok) {
        const detail = await response.text().catch((caughtError) => { logCatch("warn", "tool.builtin.webSearch.detail.catch452", caughtError); return response.statusText; });
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `${provider} API error (${response.status}): ${truncate(detail, 500)}`);
    }
    const raw = (await response.json());
    const resultValue = provider === "brave" ? readPath(raw, "web.results") : raw.organic;
    const organic = parseGlmResults(resultValue, organicLimit);
    const output = { query, organic };
    return {
        content: [
            { type: "text", text: formatTextSummary(output) },
            { type: "json", value: output },
        ],
        data: output,
        metadata: { provider, endpoint, organicCount: organic.length },
    };
}
async function performTavilySearch(args) {
    const { input, context, apiKey, endpoint, fetchImpl, timeoutMs, organicLimit } = args;
    assertHttpEndpoint(endpoint, "tavily");
    const query = input.query.trim();
    if (!query) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "web_search requires a non-empty `query`.");
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const detachAbort = forwardAbort(context.abortSignal, controller);
    const body = {
        api_key: apiKey,
        query,
        max_results: organicLimit,
        include_answer: true,
        search_depth: "basic",
    };
    let response;
    try {
        response = await networkFetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify(body),
            signal: controller.signal,
        }, {
            timeoutMs,
            signal: controller.signal,
            fetchImpl,
            retry: { maxRetries: 2, baseDelayMs: 500, maxDelayMs: 5_000, retryOnPost: true },
        });
    }
    catch (error) {
        logCatch("warn", "tool.builtin.webSearch.performTavilySearch.catch524", error);
        if (isLocalTimeout(error, controller.signal, context.abortSignal)) {
            throw new PilotDeckToolRuntimeError("tool_timeout", `web_search (tavily) timed out after ${timeoutMs}ms.`);
        }
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `web_search (tavily) request failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    finally {
        clearTimeout(timeout);
        detachAbort?.();
    }
    if (!response.ok) {
        const detail = await response.text().catch((caughtError) => { logCatch("warn", "tool.builtin.webSearch.detail.catch541", caughtError); return response.statusText; });
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `Tavily API error (${response.status}): ${truncate(detail, 500)}`);
    }
    const raw = (await response.json());
    const organic = [];
    if (Array.isArray(raw.results)) {
        for (const r of raw.results.slice(0, organicLimit)) {
            organic.push({
                title: readString(r.title),
                link: readString(r.url),
                snippet: readString(r.content),
                source: readString(r.url),
            });
        }
    }
    const output = { query, organic };
    if (typeof raw.answer === "string" && raw.answer.length > 0) {
        output.answerBox = { answer: raw.answer };
    }
    return {
        content: [
            { type: "text", text: formatTextSummary(output) },
            { type: "json", value: output },
        ],
        data: output,
        metadata: {
            provider: "tavily",
            endpoint,
            engine: "tavily",
            organicCount: organic.length,
        },
    };
}
async function performGlmSearch(args) {
    const { input, context, apiKey, endpoint, fetchImpl, timeoutMs, organicLimit, } = args;
    assertHttpEndpoint(endpoint, "glm");
    const query = input.query.trim();
    if (!query) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "web_search requires a non-empty `query`.");
    }
    const body = {
        search_engine: "search-prime",
        search_query: query,
        count: Math.max(1, Math.min(organicLimit, 50)),
        search_recency_filter: "noLimit",
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const detachAbort = forwardAbort(context.abortSignal, controller);
    let response;
    try {
        response = await networkFetch(endpoint, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify(body),
            signal: controller.signal,
        }, {
            timeoutMs,
            signal: controller.signal,
            fetchImpl,
            retry: { maxRetries: 2, baseDelayMs: 500, maxDelayMs: 5_000, retryOnPost: true },
        });
    }
    catch (error) {
        logCatch("warn", "tool.builtin.webSearch.performGlmSearch.catch641", error);
        if (isLocalTimeout(error, controller.signal, context.abortSignal)) {
            throw new PilotDeckToolRuntimeError("tool_timeout", `web_search timed out after ${timeoutMs}ms.`);
        }
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `web_search (glm) request failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    finally {
        clearTimeout(timeout);
        detachAbort?.();
    }
    if (!response.ok) {
        const detail = await response.text().catch((caughtError) => { logCatch("warn", "tool.builtin.webSearch.detail.catch658", caughtError); return response.statusText; });
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `GLM web search error (${response.status}): ${truncate(detail, 500)}`);
    }
    const raw = (await response.json());
    if (typeof raw.error === "string" && raw.error.length > 0) {
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `GLM web search error: ${raw.error}`);
    }
    const proxyCode = raw.code;
    if (typeof proxyCode === "number" && proxyCode !== 0) {
        const message = typeof raw.msg === "string" ? raw.msg : "search proxy error";
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `GLM web search error code=${proxyCode}: ${message}`);
    }
    const organic = parseGlmResults(extractResultItems(raw), organicLimit);
    const output = { query, organic };
    return {
        content: [
            { type: "text", text: formatTextSummary(output) },
            { type: "json", value: output },
        ],
        data: output,
        metadata: {
            provider: "glm",
            endpoint,
            organicCount: organic.length,
        },
    };
}
async function performCustomSearch(args) {
    const { input, context, apiKey, endpoint, fetchImpl, timeoutMs, organicLimit, custom } = args;
    const query = input.query.trim();
    if (!query) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "web_search requires a non-empty `query`.");
    }
    let url;
    try {
        url = new URL(endpoint);
        if (url.protocol !== "http:" && url.protocol !== "https:")
            throw new Error("unsupported protocol");
    }
    catch (caughtError) {
        logCatch("warn", "tool.builtin.webSearch.performCustomSearch.catch724", caughtError);
        throw new PilotDeckToolRuntimeError("invalid_tool_input", `web_search custom provider endpoint is not a valid URL: ${endpoint}`);
    }
    const headers = { Accept: "application/json" };
    const body = {};
    const method = custom.method;
    if (method === "GET") {
        url.searchParams.set(custom.queryParam, query);
        if (input.gl?.trim())
            url.searchParams.set("gl", input.gl.trim());
    }
    else {
        headers["Content-Type"] = "application/json";
        body[custom.queryParam] = query;
        if (input.gl?.trim())
            body.gl = input.gl.trim();
    }
    if (custom.auth === "bearer" && apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
    }
    else if (custom.auth === "queryApiKey" && apiKey) {
        url.searchParams.set(custom.apiKeyParam, apiKey);
    }
    else if (custom.auth === "bodyApiKey" && apiKey) {
        if (method === "GET") {
            url.searchParams.set(custom.apiKeyParam, apiKey);
        }
        else {
            body[custom.apiKeyParam] = apiKey;
        }
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const detachAbort = forwardAbort(context.abortSignal, controller);
    let response;
    try {
        response = await networkFetch(url.toString(), {
            method,
            headers,
            ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
            signal: controller.signal,
        }, {
            timeoutMs,
            signal: controller.signal,
            fetchImpl,
            retry: { maxRetries: 2, baseDelayMs: 500, maxDelayMs: 5_000, retryOnPost: method === "POST" },
        });
    }
    catch (error) {
        logCatch("warn", "tool.builtin.webSearch.performCustomSearch.catch772", error);
        if (isLocalTimeout(error, controller.signal, context.abortSignal)) {
            throw new PilotDeckToolRuntimeError("tool_timeout", `web_search (custom) timed out after ${timeoutMs}ms.`);
        }
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `web_search (custom) request failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    finally {
        clearTimeout(timeout);
        detachAbort?.();
    }
    if (!response.ok) {
        const detail = await response.text().catch((caughtError) => { logCatch("warn", "tool.builtin.webSearch.detail.catch789", caughtError); return response.statusText; });
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `Custom web search error (${response.status}): ${truncate(detail, 500)}`);
    }
    const raw = (await response.json());
    if (typeof raw.error === "string" && raw.error.length > 0) {
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `Custom web search error: ${raw.error}`);
    }
    const proxyCode = raw.code;
    if (typeof proxyCode === "number" && proxyCode !== 0) {
        const message = typeof raw.msg === "string" ? raw.msg : "search provider error";
        throw new PilotDeckToolRuntimeError("tool_execution_failed", `Custom web search error code=${proxyCode}: ${message}`);
    }
    const resultValue = custom.resultsPath ? readPath(raw, custom.resultsPath) : extractResultItems(raw);
    const organic = parseMappedResults(resultValue, organicLimit, custom);
    const output = { query, organic };
    return {
        content: [
            { type: "text", text: formatTextSummary(output) },
            { type: "json", value: output },
        ],
        data: output,
        metadata: {
            provider: "custom",
            providerName: custom.name,
            endpoint,
            organicCount: organic.length,
        },
    };
}
function extractResultItems(value) {
    if (Array.isArray(value))
        return value;
    if (!isRecord(value))
        return [];
    for (const key of ["search_result", "results", "items", "webPages", "data"]) {
        const child = value[key];
        if (Array.isArray(child))
            return child;
        if (isRecord(child)) {
            const nested = extractResultItems(child);
            if (nested.length > 0)
                return nested;
        }
    }
    return [];
}
function parseGlmResults(value, limit) {
    if (!Array.isArray(value))
        return [];
    return value.slice(0, limit).map((entry) => ({
        title: readString(entry.title) ?? readString(entry.name),
        link: readString(entry.url) ?? readString(entry.link) ?? readString(entry.href),
        snippet: readString(entry.snippet) ?? readString(entry.summary) ?? readString(entry.content) ?? readString(entry.description) ?? readString(entry.text),
        source: readString(entry.source) ?? readString(entry.site) ?? readString(entry.media),
        publishedAt: readString(entry.publishedAt) ?? readString(entry.published_at) ?? readString(entry.publish_date) ?? readString(entry.date),
    }));
}
function parseMappedResults(value, limit, mapping) {
    if (!Array.isArray(value))
        return [];
    return value.slice(0, limit).map((entry) => ({
        title: readString(readPath(entry, mapping.titleField)),
        link: readString(readPath(entry, mapping.urlField)),
        snippet: readString(readPath(entry, mapping.snippetField)),
        source: readString(readPath(entry, mapping.sourceField)),
        publishedAt: readString(readPath(entry, mapping.publishedAtField)),
    }));
}
function readPath(value, path) {
    const trimmed = path.trim();
    if (!trimmed)
        return undefined;
    return trimmed.split(".").reduce((current, segment) => {
        if (!isRecord(current))
            return undefined;
        return current[segment];
    }, value);
}
function readString(value) {
    return typeof value === "string" && value.length > 0 ? value : undefined;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max)}…` : text;
}
function formatTextSummary(output) {
    const lines = [`Web search results for: ${output.query}`];
    if (output.answerBox) {
        lines.push("", "Answer box:", JSON.stringify(output.answerBox));
    }
    if (output.knowledgeGraph) {
        lines.push("", "Knowledge graph:", JSON.stringify(output.knowledgeGraph));
    }
    if (output.organic.length > 0) {
        lines.push("", "Organic results:");
        for (const entry of output.organic) {
            lines.push(`- ${entry.title ?? "(no title)"} — ${entry.link ?? ""}`);
            if (entry.snippet)
                lines.push(`  ${entry.snippet}`);
        }
    }
    else {
        lines.push("", "No organic results.");
    }
    if (output.topStories && output.topStories.length > 0) {
        lines.push("", `Top stories (${output.topStories.length}):`);
        for (const story of output.topStories) {
            const title = readString(story.title);
            const link = readString(story.link);
            lines.push(`- ${title ?? "(no title)"} — ${link ?? ""}`);
        }
    }
    return lines.join("\n");
}
function forwardAbort(source, target) {
    if (!source)
        return undefined;
    if (source.aborted) {
        target.abort(source.reason);
        return () => { };
    }
    const onAbort = () => target.abort(source.reason);
    source.addEventListener("abort", onAbort, { once: true });
    return () => source.removeEventListener("abort", onAbort);
}
function isLocalTimeout(error, localSignal, parentSignal) {
    if (parentSignal?.aborted)
        return false;
    return localSignal.aborted || isNetworkTimeoutError(error);
}
function isNetworkTimeoutError(error) {
    return ((error instanceof NetworkFetchError && error.code === "network_timeout") ||
        (typeof error === "object" && error !== null && error.code === "network_timeout"));
}
