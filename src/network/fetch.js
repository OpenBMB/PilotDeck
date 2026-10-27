import { fetch as undiciFetch } from "undici";
import { logCatch } from "../tool/catchLogging.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";
export class NetworkFetchError extends Error {
    code;
    cause;
    name = "NetworkFetchError";
    constructor(code, message, cause) {
        super(message);
        this.code = code;
        this.cause = cause;
    }
}
const DEFAULT_BASE_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 30_000;
const DEFAULT_RETRY_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
export async function networkFetch(input, init = {}, options = {}) {
    return networkFetchResponse(input, init, options, async (response) => response);
}
async function networkFetchResponse(input, init, options, consume) {
    const retry = options.retry ?? {};
    const maxRetries = Math.max(0, retry.maxRetries ?? 0);
    const method = resolveMethod(input, init);
    const canRetryMethod = SAFE_METHODS.has(method) || retry.retryOnPost === true;
    const parentSignal = options.signal ?? (init.signal instanceof AbortSignal ? init.signal : undefined);
    const current = RuntimeObservation.current();
    const operationId = randomUUID();
    const observation = current?.child({ operationId, parentOperationId: current.correlation.operationId });
    const record = (phase) => observation?.record("lifecycle", "network.request", {
        method, entityChange: { entity: { type: "network.request", id: operationId, owner: "networkFetch",
                scope: observation.correlation.sessionId ?? "process" }, action: "fetch", phase },
    });
    record("started");
    let lastError;
    let dispatched = false;
    const controller = new AbortController();
    const detachAbort = parentSignal ? forwardAbort(parentSignal, controller) : undefined;
    const timeout = options.timeoutMs && options.timeoutMs > 0
        ? setTimeout(() => controller.abort(new NetworkFetchError("network_timeout", `Network request timed out after ${options.timeoutMs}ms.`)), options.timeoutMs)
        : undefined;
    try {
        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
            let consuming = false;
            try {
                controller.signal.throwIfAborted();
                dispatched = true;
                const response = await performFetch(input, {
                    ...init,
                    signal: controller.signal,
                }, options.fetchImpl);
                if (canRetryMethod &&
                    attempt < maxRetries &&
                    shouldRetryStatus(response.status, retry.retryStatuses)) {
                    await response.body?.cancel().catch((caughtError) => { logCatch("warn", "network.fetch.networkFetch.catch82", caughtError); return undefined; });
                    await delay(resolveRetryDelay(attempt, retry, response.headers.get("retry-after")), controller.signal);
                    continue;
                }
                consuming = true;
                const result = await consume(response);
                controller.signal.throwIfAborted();
                record("confirmed");
                return result;
            }
            catch (error) {
                lastError = error;
                const normalized = normalizeNetworkError(error, controller.signal, parentSignal);
                logCatch(normalized.code === "network_abort" ? "debug" : "warn", "network.fetch.failed", error, { method, attempt });
                if (controller.signal.aborted || consuming || !canRetryMethod || attempt >= maxRetries || !isRetryableNetworkCode(normalized.code)) {
                    record(!dispatched || SAFE_METHODS.has(method) ? "failed" : "result_unknown");
                    throw normalized;
                }
                try {
                    await delay(resolveRetryDelay(attempt, retry), controller.signal);
                }
                catch (delayError) {
                    record(!dispatched || SAFE_METHODS.has(method) ? "failed" : "result_unknown");
                    throw normalizeNetworkError(delayError, controller.signal, parentSignal);
                }
            }
        }
        throw normalizeNetworkError(lastError);
    }
    finally {
        if (timeout)
            clearTimeout(timeout);
        detachAbort?.();
    }
}
/** Consume bytes before releasing the shared cancellation and timeout budget. */
export async function networkFetchBytes(input, init = {}, options = {}) {
    return networkFetchResponse(input, init, options, async (response) => ({
        response, bytes: await response.arrayBuffer(),
    }));
}
export async function networkFetchJson(input, init = {}, options = {}) {
    const { response, text } = await networkFetchResponse(input, init, options, async (response) => ({
        response, text: await response.text(),
    }));
    const okStatus = options.expectedStatuses?.includes(response.status) ?? response.ok;
    if (!okStatus) {
        throw new NetworkFetchError(response.status === 429 ? "network_rate_limited" : response.status >= 500 ? "network_server_error" : "network_fetch_failed", `HTTP ${response.status} ${response.statusText}: ${text.slice(0, 500)}`, { status: response.status, statusText: response.statusText, body: text });
    }
    try {
        return { response, json: JSON.parse(text), text };
    }
    catch (error) {
        logCatch("warn", "network.json.parse_failed", error);
        throw new NetworkFetchError("network_fetch_failed", `Non-JSON response from ${String(input)}: ${text.slice(0, 500)}`, error);
    }
}
export function networkPostJson(input, body, init = {}, options = {}) {
    return networkFetchJson(input, {
        ...init,
        method: "POST",
        headers: withJsonContentType(init.headers),
        body: JSON.stringify(body),
    }, {
        ...options,
        retry: { retryOnPost: true, ...options.retry },
    });
}
export function normalizeNetworkError(error, localSignal, parentSignal) {
    if (error instanceof NetworkFetchError)
        return error;
    if (parentSignal?.aborted) {
        if (parentSignal.reason instanceof NetworkFetchError)
            return parentSignal.reason;
        return new NetworkFetchError("network_abort", "Network request aborted by parent signal.", parentSignal.reason);
    }
    if (localSignal?.aborted) {
        const reason = localSignal.reason;
        if (reason instanceof NetworkFetchError)
            return reason;
        return new NetworkFetchError("network_timeout", "Network request timed out.", reason);
    }
    const message = error instanceof Error ? error.message : String(error ?? "Network request failed.");
    const code = readErrorCode(error);
    const combined = `${code ?? ""} ${message}`.toLowerCase();
    if (combined.includes("enotfound") || combined.includes("eai_again") || combined.includes("dns")) {
        return new NetworkFetchError("network_dns_error", message, error);
    }
    if (combined.includes("econnreset") || combined.includes("socket hang up") || combined.includes("terminated")) {
        return new NetworkFetchError("network_connection_reset", message, error);
    }
    if (combined.includes("econnrefused")) {
        return new NetworkFetchError("network_connection_refused", message, error);
    }
    if (combined.includes("etimedout") || combined.includes("timeout")) {
        return new NetworkFetchError("network_timeout", message, error);
    }
    if (combined.includes("certificate") || combined.includes("tls") || combined.includes("ssl")) {
        return new NetworkFetchError("network_tls_error", message, error);
    }
    if (combined.includes("proxy")) {
        return new NetworkFetchError("network_proxy_error", message, error);
    }
    if (combined.includes("abort")) {
        return new NetworkFetchError("network_abort", message, error);
    }
    return new NetworkFetchError("network_fetch_failed", message, error);
}
export function isRetryableNetworkCode(code) {
    return code !== "network_abort" && code !== "network_tls_error";
}
export function jitteredBackoff(attempt, retry = {}, retryAfterHeader) {
    return resolveRetryDelay(attempt, retry, retryAfterHeader);
}
function performFetch(input, init, fetchImpl) {
    if (fetchImpl) {
        return fetchImpl(input, init);
    }
    // Proxy, NO_PROXY, keepalive and long transport timeouts are intentionally
    // owned by src/cli/proxy.ts and ui/server/utils/proxy.js via undici's global
    // dispatcher. Do not pass a per-request dispatcher here, or config hot-reload
    // of proxy.url/proxy.noProxy would be bypassed.
    return undiciFetch(input, init);
}
function shouldRetryStatus(status, configured) {
    if (configured)
        return configured.includes(status);
    return DEFAULT_RETRY_STATUSES.has(status);
}
function resolveRetryDelay(attempt, retry, retryAfterHeader) {
    const retryAfter = parseRetryAfterHeader(retryAfterHeader);
    const cap = retry.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
    if (retryAfter !== undefined)
        return Math.min(cap, retryAfter);
    const base = retry.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
    const exponential = Math.min(cap, base * 2 ** attempt);
    const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(exponential * 0.25)));
    return Math.min(cap, exponential + jitter);
}
function parseRetryAfterHeader(headerValue) {
    if (!headerValue)
        return undefined;
    const seconds = Number(headerValue.trim());
    if (Number.isFinite(seconds) && seconds >= 0)
        return Math.round(seconds * 1000);
    const date = Date.parse(headerValue);
    if (!Number.isNaN(date)) {
        const delta = date - Date.now();
        return delta > 0 ? delta : undefined;
    }
    return undefined;
}
function delay(ms, signal) {
    if (!signal)
        return new Promise((resolve) => setTimeout(resolve, ms));
    if (signal.aborted)
        return Promise.reject(new NetworkFetchError("network_abort", "Network retry aborted.", signal.reason));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            reject(new NetworkFetchError("network_abort", "Network retry aborted.", signal.reason));
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
function forwardAbort(source, target) {
    if (source.aborted) {
        target.abort(source.reason);
        return () => { };
    }
    const onAbort = () => target.abort(source.reason);
    source.addEventListener("abort", onAbort, { once: true });
    return () => source.removeEventListener("abort", onAbort);
}
function resolveMethod(input, init) {
    const method = init.method ?? (typeof Request !== "undefined" && input instanceof Request ? input.method : undefined) ?? "GET";
    return method.toUpperCase();
}
function readErrorCode(error) {
    if (!error || typeof error !== "object")
        return undefined;
    const maybe = error;
    if (typeof maybe.code === "string")
        return maybe.code;
    if (maybe.cause && typeof maybe.cause === "object") {
        const causeCode = maybe.cause.code;
        if (typeof causeCode === "string")
            return causeCode;
    }
    return undefined;
}
function withJsonContentType(headersInit) {
    const headers = new Headers(headersInit);
    if (!headers.has("content-type")) {
        headers.set("content-type", "application/json");
    }
    return headers;
}
