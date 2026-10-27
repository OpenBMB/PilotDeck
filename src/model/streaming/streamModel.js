import { randomUUID } from "node:crypto";
import { sanitizeProviderBody } from "../request/sanitizeProviderBody.js";
import { normalizeModelError } from "../errors/normalizeModelError.js";
import { createGoogleClient } from "../providers/google/client.js";
import { modelResponseEvents } from "./modelResponseEvents.js";
import { parseCompleteResponse } from "../response/parseCompleteResponse.js";
import { buildModelRequest } from "../request/buildModelRequest.js";
import { validateModelRequest } from "../request/validateModelRequest.js";
import { isPrematureStreamCloseMessage, ModelProviderError, parseRetryAfterHeader } from "../protocol/errors.js";
import { createStreamNormalizerState, normalizeStreamEvent } from "./normalizeStreamEvent.js";
import { createGoogleStreamState, normalizeGoogleStreamEvent } from "../providers/google/stream.js";
import { normalizeProviderBaseUrl } from "../normalizeProviderBaseUrl.js";
import { buildProviderChatEndpointCandidates } from "../providerEndpoint.js";
import { StreamingCheckpointManager } from "./StreamingCheckpoint.js";
import { isProvenUnsent, unknownModelResult } from "./transportRetrySafety.js";
import { requestFingerprint } from "./requestFingerprint.js";
import { NetworkFetchError, networkFetch } from "../../network/fetch.js";
import { createNativeRetryPolicy } from "../policy/index.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { markModelCleanupFailure } from "./cleanupErrorSource.js";
import { logCatch } from "../../telemetry/catchLog.js";
import { applyCanonicalUsage } from "./usageMode.js";
import { messageContent } from "../protocol/clone.js";
export const LITELLM_DEFAULT_MAX_RETRIES = 2;
export const LITELLM_DEFAULT_REQUEST_TIMEOUT_MS = 6_000_000;
export const LITELLM_COMPLETION_HTTP_FALLBACK_MS = 600_000;
export const LITELLM_REPEATED_STREAMING_CHUNK_LIMIT = 100;
export const LITELLM_INITIAL_RETRY_DELAY_MS = 500;
export const LITELLM_MAX_RETRY_DELAY_MS = 8_000;
export const LITELLM_RETRY_JITTER = 0.75;
export const LITELLM_HTTP_CONNECTOR_LIMIT = 1000;
export const LITELLM_HTTP_CONNECTOR_LIMIT_PER_HOST = 500;
export const LITELLM_HTTP_KEEPALIVE_TIMEOUT_MS = 120_000;
export const LITELLM_HTTP_TTL_DNS_CACHE_MS = 300_000;
export const LITELLM_HTTP_SO_KEEPALIVE = false;
export const LITELLM_HTTP_TCP_KEEPIDLE_SECONDS = 60;
export const LITELLM_HTTP_TCP_KEEPINTVL_SECONDS = 30;
export const LITELLM_HTTP_TCP_KEEPCNT = 5;
export const LITELLM_STREAM_MAX_DURATION_MS = readOptionalPositiveEnvMs("LITELLM_MAX_STREAMING_DURATION_SECONDS", 1000);
const DEFAULT_REQUEST_MAX_RETRIES = LITELLM_DEFAULT_MAX_RETRIES;
export async function complete(request, config, options = {}) {
    const scope = transportAccountingScope(options);
    try {
        return (await completeNative(request, config, scope.options)).response;
    }
    catch (error) {
        logCatch(options.signal?.aborted ? "debug" : "error", "model.complete", error, { providerId: request.provider });
        scope.failed(error);
        throw error;
    }
    finally {
        scope.publish();
    }
}
async function completeNative(request, config, options = {}) {
    const nonStreamingRequest = { ...request, stream: false };
    const { provider } = validateModelRequest(nonStreamingRequest, config);
    // Preserve the existing backoff and limit for proven preconnect failures.
    const retryPolicy = options.retryPolicy ?? createNativeRetryPolicy({
        defaultMaxRetries: DEFAULT_REQUEST_MAX_RETRIES,
        defaultJitter: 0,
    });
    const maxRetries = retryPolicy.decide({ provider, kind: "request", attempt: 0 }).maxRetries;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        throwIfAborted(options.signal);
        if (provider.protocol === "google") {
            const body = buildModelRequest(nonStreamingRequest, { providers: { [provider.id]: provider } });
            const invocation = beginInvocation(options, provider, nonStreamingRequest.model, false, body, attempt + 1, nonStreamingRequest);
            try {
                const raw = await sendGoogleCompleteRequest(invocation, options);
                const parsed = parseCompleteResponse(provider, raw);
                invocation.usage = parsed.usage;
                throwIfAborted(options.signal);
                finishInvocation(invocation, options, "success", JSON.stringify(raw), undefined, undefined, true);
                return { response: parsed, invocation };
            }
            catch (error) {
                logCatch(options.signal?.aborted ? "debug" : "warn", "model.complete.google_attempt", error, { providerId: provider.id });
                finishInvocation(invocation, options, "transport_error", undefined, undefined, error);
                if (attempt < maxRetries && isProvenUnsent(error)) {
                    const { delayMs } = retryPolicy.decide({ provider, kind: "request", attempt });
                    console.warn(`[PilotDeck] complete() retry: ${error.message} ` +
                        `(attempt ${attempt + 1}/${maxRetries}, delay=${delayMs}ms)`);
                    await delay(delayMs, options.signal);
                    continue;
                }
                throw terminalTransportError(provider, error);
            }
        }
        const body = buildModelRequest(nonStreamingRequest, config);
        const invocation = beginInvocation(options, provider, nonStreamingRequest.model, false, body, attempt + 1, nonStreamingRequest);
        let response;
        try {
            response = await sendProviderRequest(provider, invocation, false, options.fetch ?? fetch, options.signal, options);
        }
        catch (error) {
            logCatch(options.signal?.aborted ? "debug" : "warn", "model.complete.request", error, { providerId: provider.id });
            finishInvocation(invocation, options, "transport_error", undefined, undefined, error);
            if (attempt < maxRetries && isProvenUnsent(error)) {
                const { delayMs } = retryPolicy.decide({ provider, kind: "request", attempt });
                console.warn(`[PilotDeck] complete() retry: ${error.message} ` +
                    `(attempt ${attempt + 1}/${maxRetries}, delay=${delayMs}ms)`);
                await delay(delayMs, options.signal);
                continue;
            }
            throw terminalTransportError(provider, error);
        }
        if (!response.ok) {
            let rawText;
            try {
                rawText = await response.text();
            }
            catch (error) {
                logCatch(options.signal?.aborted ? "debug" : "warn", "model.complete.error_body", error, { providerId: provider.id });
                finishInvocation(invocation, options, "transport_error", undefined, response.status, error);
                throw terminalTransportError(provider, error);
            }
            const raw = parseRawJson(rawText);
            finishInvocation(invocation, options, "provider_error", rawText, response.status, undefined, false);
            throw new ModelProviderError(terminalHttpError(normalizeModelError(provider.id, provider.protocol, raw, response.status)));
        }
        let rawText;
        try {
            rawText = await readCompleteResponseText(response, options.signal, provider.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS);
            const parsed = parseCompleteResponse(provider, JSON.parse(rawText));
            invocation.usage = parsed.usage;
            finishInvocation(invocation, options, "success", rawText, response.status, undefined, true);
            return { response: parsed, invocation };
        }
        catch (error) {
            logCatch(options.signal?.aborted ? "debug" : "error", "model.complete.response", error, { providerId: provider.id });
            finishInvocation(invocation, options, error instanceof ModelProviderError ? "provider_error" : "transport_error", rawText, response.status, error, false);
            throw terminalTransportError(provider, error);
        }
    }
    throw new Error("complete() exhausted all retry attempts without a result.");
}
const DEFAULT_STREAM_MAX_RETRIES = LITELLM_DEFAULT_MAX_RETRIES;
export async function* streamModel(request, config, options = {}) {
    const scope = transportAccountingScope(options);
    try {
        yield* streamNative(request, config, scope.options);
    }
    catch (error) {
        logCatch(options.signal?.aborted ? "debug" : "error", "model.stream", error, { providerId: request.provider });
        scope.failed(error);
        throw error;
    }
    finally {
        scope.publish();
    }
}
async function* streamNative(request, config, options = {}) {
    // 内部事件流不等于 provider 的网络流；不支持 streaming 的模型走完整请求。
    const { provider, model } = validateModelRequest({ ...request, stream: false }, config);
    if (request.stream === false || !model.capabilities.supportsStreaming) {
        const completeRequest = { ...request, stream: false };
        throwIfAborted(options.signal);
        if (!options.usageMode) {
            yield {
                type: "request_started", provider: provider.id, model: request.model,
                providerBaseUrl: normalizeProviderBaseUrl(provider.url),
                requestFingerprint: requestFingerprint(completeRequest), metadata: request.metadata,
            };
        }
        const { response, invocation } = await completeNative(completeRequest, config, options);
        throwIfAborted(options.signal);
        if (options.usageMode) {
            yield {
                type: "request_started", attemptId: invocation.requestId, provider: provider.id, model: request.model,
                providerBaseUrl: normalizeProviderBaseUrl(provider.url),
                requestFingerprint: requestFingerprint(completeRequest), metadata: request.metadata,
            };
        }
        yield* negotiatedResponseEvents(response, options, invocation);
        return;
    }
    const streamingRequest = { ...request, stream: true };
    const retryPolicy = options.retryPolicy ?? createNativeRetryPolicy({ defaultMaxRetries: DEFAULT_STREAM_MAX_RETRIES });
    const maxRetries = retryPolicy.decide({ provider, kind: "stream", attempt: 0 }).maxRetries;
    const currentRequest = streamingRequest;
    const checkpoint = new StreamingCheckpointManager();
    if (provider.protocol === "google") {
        yield* streamGoogleProviderRequest({
            request: currentRequest,
            provider,
            maxRetries,
            retryPolicy,
            checkpoint,
            options,
        });
        return;
    }
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        throwIfAborted(options.signal);
        const body = buildModelRequest(currentRequest, config);
        const invocation = beginInvocation(options, provider, currentRequest.model, true, body, attempt + 1, currentRequest);
        yield {
            type: "request_started",
            ...(options.usageMode ? { attemptId: invocation.requestId } : {}),
            provider: provider.id,
            model: currentRequest.model,
            providerBaseUrl: normalizeProviderBaseUrl(provider.url),
            requestFingerprint: requestFingerprint(currentRequest),
            metadata: currentRequest.metadata,
        };
        throwIfAborted(options.signal);
        if (process.env.PILOTDECK_DUMP_REQUEST === "1") {
            const fs = await import("node:fs");
            const os = await import("node:os");
            const path = await import("node:path");
            const dumpPath = path.join(os.tmpdir(), `pilotdeck_request_${Date.now()}.json`);
            fs.writeFileSync(dumpPath, JSON.stringify(body, null, 2));
            console.log(`[model-debug] Request dumped to ${dumpPath} (model=${currentRequest.model})`);
        }
        let response;
        try {
            response = await sendProviderRequest(provider, invocation, true, options.fetch ?? fetch, options.signal, options);
        }
        catch (error) {
            logCatch(options.signal?.aborted ? "debug" : "warn", "model.stream.request", error, { providerId: provider.id });
            finishInvocation(invocation, options, "transport_error", undefined, undefined, error);
            if (attempt < maxRetries && isProvenUnsent(error)) {
                const delayMs = retryPolicy.decide({ provider, kind: "stream", attempt }).delayMs;
                emitModelRetryProgress(options, "network_error", attempt, maxRetries, delayMs, provider, currentRequest.model);
                await delay(delayMs, options.signal);
                continue;
            }
            if (isRetryableStreamError(error) && checkpoint.interruption().phase !== "empty") {
                yield {
                    type: "error",
                    error: streamInterruptionError(provider, error, checkpoint),
                };
                return;
            }
            throw terminalTransportError(provider, error);
        }
        if (!response.ok) {
            let rawText;
            try {
                rawText = await response.text();
            }
            catch (error) {
                logCatch(options.signal?.aborted ? "debug" : "warn", "model.stream.error_body", error, { providerId: provider.id });
                finishInvocation(invocation, options, "transport_error", undefined, response.status, error);
                throw terminalTransportError(provider, error);
            }
            const raw = parseRawJson(rawText);
            finishInvocation(invocation, options, "provider_error", rawText, response.status, undefined, false);
            const error = normalizeModelError(provider.id, provider.protocol, raw, response.status);
            if (error.retryAfterMs === undefined) {
                const headerMs = parseRetryAfterHeader(response.headers.get("retry-after"));
                if (headerMs !== undefined) {
                    error.retryAfterMs = headerMs;
                }
            }
            if (error.retryable && checkpoint.interruption().phase !== "empty") {
                yield {
                    type: "error",
                    error: streamInterruptionError(provider, new ModelProviderError(error), checkpoint),
                };
                return;
            }
            yield { type: "error", error: terminalHttpError(error) };
            return;
        }
        if (!response.body) {
            finishInvocation(invocation, options, "incomplete", undefined, response.status, undefined, false);
            yield {
                type: "error",
                error: unknownModelResult(normalizeModelError(provider.id, provider.protocol, new Error("Missing response body."))),
            };
            return;
        }
        const state = createStreamNormalizerState(provider.protocol);
        let streamCompleted = false;
        let sawCompletionSentinel = false;
        const streamIdleTimeoutMs = resolveStreamIdleTimeout(provider, options);
        const streamGuard = createStreamGuard(provider);
        const rawResponseChunks = [];
        let rawResponseBytes = 0;
        let decodedRawResponse;
        const getRawResponse = () => {
            decodedRawResponse ??= Buffer.concat(rawResponseChunks, rawResponseBytes).toString("utf8");
            return decodedRawResponse;
        };
        try {
            const mediaType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
            if (mediaType === "application/json" || /^application\/[^;]+\+json$/.test(mediaType ?? "")) {
                decodedRawResponse = await readCompleteResponseText(response, options.signal, streamIdleTimeoutMs);
                rawResponseBytes = Buffer.byteLength(decodedRawResponse);
                const parsed = parseCompleteResponse(provider, JSON.parse(decodedRawResponse));
                invocation.usage = parsed.usage;
                finishInvocation(invocation, options, "success", decodedRawResponse, response.status, undefined, true, rawResponseBytes);
                yield* negotiatedResponseEvents(parsed, options, invocation);
                return;
            }
            for await (const sseEvent of readServerSentEvents(response.body, options.signal, streamIdleTimeoutMs, (chunk) => {
                const copy = Buffer.from(chunk);
                rawResponseChunks.push(copy);
                rawResponseBytes += copy.byteLength;
            })) {
                streamGuard.checkDuration();
                if (sseEvent.type === "done") {
                    sawCompletionSentinel = true;
                    continue;
                }
                const normalized = normalizeStreamEvent(provider.protocol, sseEvent.data, state)
                    .map(event => annotateUsageEvent(event, options, invocation));
                for (const event of normalized) {
                    if (event.type === "message_end") {
                        sawCompletionSentinel = true;
                    }
                    if (event.type === "error") {
                        throw new ModelProviderError(event.error);
                    }
                    streamGuard.observe(event);
                    checkpoint.onEvent(event);
                    yield event;
                }
            }
            streamGuard.checkDuration();
            if (!sawCompletionSentinel) {
                throw new IncompleteStreamError();
            }
            streamCompleted = true;
            finishInvocation(invocation, options, "success", getRawResponse(), response.status, undefined, true, rawResponseBytes);
        }
        catch (error) {
            logCatch(options.signal?.aborted ? "debug" : "warn", "model.stream.events", error, { providerId: provider.id });
            if (isRetryableStreamError(error)) {
                finishInvocation(invocation, options, "incomplete", getRawResponse(), response.status, error, false, rawResponseBytes);
                yield {
                    type: "error",
                    error: streamInterruptionError(provider, error, checkpoint),
                };
                return;
            }
            finishInvocation(invocation, options, "transport_error", getRawResponse(), response.status, error, false, rawResponseBytes);
            throw terminalTransportError(provider, error);
        }
        finally {
            finishInvocation(invocation, options, "incomplete", getRawResponse(), response.status, undefined, false, rawResponseBytes);
        }
        if (streamCompleted) {
            return;
        }
    }
}
async function sendGoogleCompleteRequest(invocation, options) {
    const provider = invocation.provider;
    try {
        throwIfAborted(options.signal);
        const body = withGoogleAbortSignal(JSON.parse(invocation.requestBody), options.signal);
        const client = (options.googleClientFactory ?? createGoogleClient)(provider);
        markTransportSend(options);
        return await client.models.generateContent(body);
    }
    catch (error) {
        logCatch(options.signal?.aborted ? "debug" : "warn", "model.google.complete", error, { providerId: provider.id });
        throwIfGoogleAbort(error, options.signal);
        throw toProviderError(provider, error);
    }
}
async function* streamGoogleProviderRequest(params) {
    let currentRequest = params.request;
    for (let attempt = 0; attempt <= params.maxRetries; attempt++) {
        throwIfAborted(params.options.signal);
        const streamAbort = new AbortController();
        const detachAbort = params.options.signal ? forwardAbort(params.options.signal, streamAbort) : undefined;
        let invocation;
        let rawResponse = "";
        let stream;
        let pendingStream;
        let streamDrained = false;
        let sawTerminalEvent = false;
        let failed = false;
        let primaryError;
        try {
            const built = buildModelRequest(currentRequest, {
                providers: { [params.provider.id]: params.provider },
            });
            invocation = beginInvocation(params.options, params.provider, currentRequest.model, true, built, attempt + 1, currentRequest);
            const body = withGoogleAbortSignal(JSON.parse(invocation.requestBody), streamAbort.signal);
            yield {
                type: "request_started",
                ...(params.options.usageMode ? { attemptId: invocation.requestId } : {}),
                provider: params.provider.id,
                model: currentRequest.model,
                providerBaseUrl: normalizeProviderBaseUrl(params.provider.url),
                requestFingerprint: requestFingerprint(currentRequest),
                metadata: currentRequest.metadata,
            };
            throwIfAborted(params.options.signal);
            if (process.env.PILOTDECK_DUMP_REQUEST === "1") {
                const fs = await import("node:fs");
                const os = await import("node:os");
                const path = await import("node:path");
                const dumpPath = path.join(os.tmpdir(), `pilotdeck_request_${Date.now()}.json`);
                fs.writeFileSync(dumpPath, JSON.stringify(body, null, 2));
                console.log(`[model-debug] Request dumped to ${dumpPath} (model=${currentRequest.model})`);
            }
            // The Google SDK applies HttpOptions.timeout to the entire HTTP request.
            // Streaming uses a per-read idle watchdog below, so do not give the SDK
            // either the idle timeout or the provider's request timeout here.
            const client = (params.options.googleClientFactory ?? createGoogleClient)({
                ...invocation.provider,
                timeoutMs: undefined,
            });
            const streamIdleTimeoutMs = resolveStreamIdleTimeout(params.provider, params.options);
            const abortForIdleTimeout = (error) => streamAbort.abort(error);
            throwIfAborted(params.options.signal);
            markTransportSend(params.options);
            pendingStream = client.models.generateContentStream(body);
            stream = await withIdleTimeout(() => pendingStream, streamIdleTimeoutMs, params.options.signal, abortForIdleTimeout);
            const activeStream = stream;
            const state = createGoogleStreamState();
            const streamGuard = createStreamGuard(params.provider);
            while (true) {
                const { value: chunk, done } = await withIdleTimeout(() => activeStream.next(), streamIdleTimeoutMs, params.options.signal, abortForIdleTimeout);
                if (done) {
                    streamDrained = true;
                    break;
                }
                rawResponse += JSON.stringify(chunk);
                const normalized = normalizeGoogleStreamEvent(chunk, state)
                    .map(event => invocation ? annotateUsageEvent(event, params.options, invocation) : event);
                throwIfAborted(params.options.signal);
                streamGuard.checkDuration();
                for (const event of normalized) {
                    const terminalEvent = event.type === "message_end" || event.type === "error";
                    if (terminalEvent) {
                        sawTerminalEvent = true;
                    }
                    if (event.type === "error") {
                        throw new ModelProviderError(event.error);
                    }
                    streamGuard.observe(event);
                    params.checkpoint.onEvent(event);
                    yield event;
                    if (terminalEvent) {
                        finishInvocation(invocation, params.options, "success", rawResponse, undefined, undefined, event.type === "message_end");
                        return;
                    }
                }
            }
            streamGuard.checkDuration();
            if (!sawTerminalEvent && !state.ended) {
                throw new IncompleteStreamError();
            }
            finishInvocation(invocation, params.options, "success", rawResponse, undefined, undefined, true);
            return;
        }
        catch (error) {
            logCatch(params.options.signal?.aborted ? "debug" : "warn", "model.google.stream", error, { providerId: params.provider.id });
            failed = true;
            primaryError = params.options.signal?.aborted ? createAbortError(params.options.signal.reason) : error;
            throwIfGoogleAbort(error, params.options.signal);
            const providerError = toProviderError(params.provider, error);
            finishInvocation(invocation, params.options, "incomplete", rawResponse, undefined, error, false);
            const retryable = isRetryableGoogleStreamError(providerError, error);
            if (isProvenUnsent(error) &&
                attempt < params.maxRetries &&
                rawResponse.length === 0) {
                const delayMs = params.retryPolicy.decide({ provider: params.provider, kind: "stream", attempt }).delayMs;
                emitModelRetryProgress(params.options, "network_error", attempt, params.maxRetries, delayMs, params.provider, currentRequest.model);
                await delay(delayMs, params.options.signal);
                continue;
            }
            yield {
                type: "error",
                error: rawResponse.length === 0 && isProvenUnsent(error) ? { ...providerError.error, retryable: false }
                    : retryable ? streamInterruptionError(params.provider, providerError, params.checkpoint)
                        : unknownModelResult(providerError.error),
            };
            return;
        }
        finally {
            try {
                if (!stream && pendingStream) {
                    // SDK initialization can resolve after the idle watchdog rejects.
                    // Keep ownership until the late iterator has also been closed.
                    streamAbort.abort();
                    try {
                        stream = await pendingStream;
                    }
                    catch (error) {
                        logCatch("debug", "model.google.stream.late_initialization", error, { providerId: params.provider.id });
                    }
                }
                if (stream && !streamDrained) {
                    streamAbort.abort();
                    let next = await stream.return(undefined);
                    while (!next.done) {
                        for (const rawEvent of normalizeGoogleStreamEvent(next.value, createGoogleStreamState())) {
                            if (invocation)
                                annotateUsageEvent(rawEvent, params.options, invocation);
                        }
                        next = await stream.next();
                    }
                }
            }
            catch (error) {
                logCatch("error", "model.google.stream.cleanup", error, { providerId: params.provider.id });
                if (failed && error !== primaryError) {
                    throw new AggregateError([primaryError, error], "Google stream reading and cleanup failed.", { cause: primaryError });
                }
                throw error;
            }
            finally {
                finishInvocation(invocation, params.options, sawTerminalEvent ? "success" : "incomplete", rawResponse, undefined, undefined, sawTerminalEvent);
                detachAbort?.();
            }
        }
    }
}
function throwIfGoogleAbort(error, signal) {
    if (signal?.aborted) {
        throw createAbortError(signal.reason);
    }
    if (isAbortError(error)) {
        throw error;
    }
}
function isRetryableGoogleStreamError(providerError, raw) {
    return providerError.error.retryable || isRetryableStreamError(raw);
}
function withGoogleAbortSignal(body, signal) {
    if (!signal) {
        return body;
    }
    const config = body.config && typeof body.config === "object"
        ? { ...body.config, abortSignal: signal }
        : { abortSignal: signal };
    return { ...body, config };
}
function toProviderError(provider, error) {
    if (error instanceof ModelProviderError) {
        return error;
    }
    return new ModelProviderError(normalizeModelError(provider.id, provider.protocol, error, extractStatus(error)));
}
function streamInterruptionError(provider, error, checkpoint) {
    const providerError = toProviderError(provider, error).error;
    return {
        ...unknownModelResult(providerError),
        streamInterruption: checkpoint.interruption(),
    };
}
function terminalTransportError(provider, error) {
    if (isAbortError(error))
        throw error;
    if (error instanceof AggregateError)
        throw error;
    if (!(error instanceof ModelProviderError) && !isRetryableStreamError(error) && !(error instanceof SyntaxError))
        throw error;
    const normalized = toProviderError(provider, error).error;
    return new ModelProviderError(isProvenUnsent(error)
        ? { ...normalized, retryable: false }
        : unknownModelResult(normalized));
}
function terminalHttpError(error) {
    return error.status !== undefined && error.status >= 500
        || error.status === 408
        ? unknownModelResult(error) : { ...error, retryable: false };
}
function extractStatus(error) {
    if (!error || typeof error !== "object") {
        return undefined;
    }
    const record = error;
    const status = record.status ?? record.statusCode ?? record.code;
    if (typeof status === "number" && Number.isInteger(status)) {
        return status;
    }
    const response = record.response;
    if (response && typeof response === "object") {
        const responseStatus = response.status;
        if (typeof responseStatus === "number" && Number.isInteger(responseStatus)) {
            return responseStatus;
        }
    }
    return undefined;
}
function isRetryableStreamError(error) {
    if (isAbortError(error)) {
        return false;
    }
    if (error instanceof ModelProviderError) {
        return error.error.retryable || isPrematureStreamCloseMessage(error.error.message);
    }
    if (error instanceof StreamIdleTimeoutError) {
        return true;
    }
    if (error instanceof IncompleteStreamError) {
        return true;
    }
    if (error instanceof MaxStreamingDurationError) {
        return true;
    }
    if (error instanceof RepeatedStreamingChunkError) {
        return true;
    }
    if (error instanceof Error) {
        const msg = error.message.toLowerCase();
        return (msg.includes("network") ||
            msg.includes("econnreset") ||
            msg.includes("socket hang up") ||
            msg.includes("fetch failed") ||
            msg.includes("aborted") ||
            msg.includes("timeout") ||
            msg.includes("epipe") ||
            msg.includes("econnrefused") ||
            isPrematureStreamCloseMessage(error.message));
    }
    return false;
}
function emitModelRetryProgress(options, reason, attempt, maxAttempts, delayMs, provider, model) {
    options.onRetryProgress?.({
        reason,
        attempt: attempt + 1,
        maxAttempts,
        delayMs: Math.round(delayMs),
        provider: provider.id,
        model,
    });
}
function createStreamGuard(provider) {
    const startedAt = Date.now();
    const maxDurationMs = provider.retry?.maxStreamingDurationMs ?? LITELLM_STREAM_MAX_DURATION_MS;
    const repeatedChunkLimit = provider.retry?.repeatedChunkLimit ?? LITELLM_REPEATED_STREAMING_CHUNK_LIMIT;
    let lastText;
    let repeatedCount = 1;
    return {
        checkDuration() {
            if (maxDurationMs !== undefined && Date.now() - startedAt > maxDurationMs) {
                throw new MaxStreamingDurationError(maxDurationMs);
            }
        },
        observe(event) {
            this.checkDuration();
            if (event.type !== "text_delta" || typeof event.text !== "string" || event.text.length <= 2) {
                repeatedCount = 1;
                lastText = undefined;
                return;
            }
            if (event.text === lastText) {
                repeatedCount += 1;
            }
            else {
                lastText = event.text;
                repeatedCount = 1;
            }
            if (repeatedCount >= repeatedChunkLimit) {
                throw new RepeatedStreamingChunkError(event.text);
            }
        },
    };
}
function delay(ms, signal) {
    if (!signal) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    throwIfAborted(signal);
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            reject(createAbortError(signal.reason));
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
const DEFAULT_REQUEST_TIMEOUT_MS = LITELLM_COMPLETION_HTTP_FALLBACK_MS;
async function sendProviderRequest(provider, invocation, stream, transport, signal, options) {
    const controller = new AbortController();
    const detachAbort = signal ? forwardAbort(signal, controller) : undefined;
    const effectiveTimeoutMs = stream
        ? resolveStreamIdleTimeout(provider, options)
        : provider.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    const timeout = effectiveTimeoutMs
        ? setTimeout(() => controller.abort(new NetworkFetchError("network_timeout", stream
            ? `Stream idle timeout: no data received for ${effectiveTimeoutMs}ms`
            : `Model request timed out after ${effectiveTimeoutMs}ms.`)), effectiveTimeoutMs)
        : undefined;
    const finalBody = JSON.parse(invocation.requestBody);
    try {
        throwIfAborted(signal);
        const fetchOptions = {
            method: "POST",
            headers: buildProviderHeaders(provider, finalBody),
            body: invocation.requestBody,
            signal: controller.signal,
        };
        const endpoint = buildProviderChatEndpointCandidates({ protocol: provider.protocol, baseUrl: provider.url })[0];
        // Endpoint probing is also a POST resend; a response-shape mismatch is
        // not evidence that the first endpoint did not execute the request.
        markTransportSend(options);
        return await networkFetch(endpoint, fetchOptions, {
            signal: controller.signal,
            fetchImpl: transport === fetch ? undefined : transport,
            timeoutMs: effectiveTimeoutMs,
            retry: { maxRetries: 0 },
        });
    }
    catch (error) {
        logCatch(signal?.aborted ? "debug" : "warn", "model.provider.request", error, { providerId: provider.id });
        if (signal?.aborted) {
            throw createAbortError(signal.reason);
        }
        throw new ModelProviderError(normalizeModelError(provider.id, provider.protocol, error));
    }
    finally {
        if (timeout) {
            clearTimeout(timeout);
        }
        detachAbort?.();
    }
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
export function buildProviderHeaders(provider, body) {
    const headers = {
        "content-type": "application/json",
        ...provider.headers,
    };
    // Defensive trim: parseModelConfig already strips whitespace from
    // apiKey, but a programmatic caller could hand a ProviderConfig in
    // here that bypassed the parser. A stray space in the header value
    // (`Bearer  sk-...`) is silently rejected by most providers as
    // `invalid_token`, so guard at the wire boundary too.
    const apiKey = provider.apiKey.trim();
    if (provider.protocol === "anthropic") {
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = headers["anthropic-version"] ?? "2023-06-01";
        if (provider.speedMapping === "anthropic_speed" && isFastAnthropicRequest(body)) {
            appendAnthropicBeta(headers, "fast-mode-2026-02-01");
        }
    }
    else {
        headers.authorization = headers.authorization ?? `Bearer ${apiKey}`;
    }
    return headers;
}
function isFastAnthropicRequest(body) {
    return typeof body === "object" && body !== null
        && body.speed === "fast";
}
function appendAnthropicBeta(headers, beta) {
    const existingKey = Object.keys(headers).find((key) => key.toLowerCase() === "anthropic-beta");
    const key = existingKey ?? "anthropic-beta";
    const values = (headers[key] ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    if (!values.includes(beta))
        values.push(beta);
    headers[key] = values.join(", ");
}
function parseRawJson(text) {
    try {
        return JSON.parse(text);
    }
    catch (error) {
        logCatch("debug", "model.response.parse_raw_json", error);
        return text;
    }
}
const transportAccounting = Symbol("nativeTransportAccounting");
function transportAccountingScope(options) {
    const state = { sent: [], failed: false };
    let primaryError;
    return {
        options: { ...options, [transportAccounting]: state },
        failed(error) { state.failed = true; primaryError = error; },
        publish() {
            if (state.current?.auditStaged && !state.current.finished) {
                finishInvocation(state.current, options, "incomplete", undefined, undefined, primaryError);
            }
            const attempts = state.sent.map((attempt, index) => {
                const usage = attempt.usage && Object.values(attempt.usage).some(value => typeof value === "number" && Number.isFinite(value) && value >= 0) ? attempt.usage : undefined;
                const cost = usage?.nativeCost;
                const knownCost = typeof cost === "number" && Number.isFinite(cost) && cost >= 0;
                return { attemptId: attempt.requestId, provider: attempt.provider.id, model: attempt.model,
                    status: attempt.outcome === "aborted" ? "cancelled"
                        : attempt.outcome === "success" && !(state.failed && index === state.sent.length - 1) ? "completed"
                            : attempt.outcome === "incomplete" && !attempt.error && !state.failed ? "cancelled" : "failed",
                    usage, usageSource: usage ? "provider" : "unknown",
                    costUsd: knownCost ? cost : undefined, costSource: knownCost ? "provider_reported" : "unknown" };
            });
            try {
                options.onTransportAccounting?.(structuredClone(attempts));
            }
            catch (error) {
                logCatch("error", "model.transport_accounting.callback", error);
                if (state.failed)
                    throw new AggregateError([primaryError, error], "Model execution and accounting delivery failed.", { cause: primaryError });
                throw error;
            }
        },
    };
}
function markTransportSend(options) {
    throwIfAborted(options?.signal);
    const state = options?.[transportAccounting];
    if (state?.current)
        state.sent.push(state.current);
}
function annotateUsageEvent(event, options, invocation) {
    if (event.type !== "usage")
        return event;
    invocation.usage = options.usageMode
        ? applyCanonicalUsage(invocation.usage, event.usage, options.usageMode)
        : event.usage;
    if (!options.usageMode)
        return event;
    return { ...event, usageMode: options.usageMode, attemptId: invocation.requestId };
}
function* negotiatedResponseEvents(response, options, invocation) {
    // Complete-response usage is already stored once on the original attempt.
    for (const event of modelResponseEvents(response)) {
        yield options.usageMode && event.type === "usage"
            ? { ...event, usageMode: options.usageMode, attemptId: invocation.requestId }
            : event;
    }
}
function beginInvocation(options, provider, model, stream, body, attempt, canonical) {
    const invocation = options.invocation;
    const google = provider.protocol === "google";
    // Google extraBody belongs to SDK HttpOptions, not GenerateContentParameters.
    const capturedProvider = google ? { ...provider, extraBody: provider.extraBody
            ? JSON.parse(JSON.stringify(sanitizeProviderBody(provider.extraBody))) : undefined } : provider;
    const mergedBody = !google && provider.extraBody ? { ...body, ...provider.extraBody } : body;
    const requestBody = JSON.stringify(google ? mergedBody : sanitizeProviderBody(mergedBody));
    const observation = RuntimeObservation.current();
    const startedAt = new Date().toISOString();
    const state = {
        requestLogId: randomUUID(),
        requestId: randomUUID(),
        startedAt,
        requestBody,
        attempt,
        provider: capturedProvider,
        model,
        stream,
        finished: false,
    };
    const accounting = options[transportAccounting];
    if (accounting)
        accounting.current = state;
    if (!invocation)
        return state;
    const correlation = { ...(invocation.context.runtimeCorrelation ?? observation?.correlation),
        requestId: state.requestId, requestDomain: "provider", attempt, logicalCallId: invocation.context.logicalCallId };
    const mediaGaps = providerMediaGaps(canonical);
    const mappingReasons = ["provider_encoding_native_evidence_requires_query_validation",
        ...(google ? ["google_sdk_wire_unavailable"] : []), ...mediaGaps];
    const pointer = (key) => key.replace(/~/g, "~0").replace(/\//g, "~1");
    // References describe the persisted JSON boundary, which omits undefined keys.
    const input = JSON.parse(JSON.stringify(canonical));
    const configSnapshot = {
        protocol: provider.protocol, providerId: provider.id,
        model: validateModelRequest(canonical, { providers: { [provider.id]: provider } }).model, speedMapping: provider.speedMapping,
        // URL influences the Google-compatible OpenAI schema transformation.
        url: provider.url, extraBody: capturedProvider.extraBody,
    };
    const output = JSON.parse(requestBody);
    const fieldInputs = {
        model: ["model"], messages: ["messages", "systemPrompt", "cachePlan", "cacheBreakpoints"],
        input: ["messages"], contents: ["messages"], system: ["systemPrompt", "cachePlan", "cacheBreakpoints"],
        instructions: ["systemPrompt"], tools: ["tools", "outputSchema", "cachePlan"],
        tool_choice: ["toolChoice", "outputSchema"], max_tokens: ["maxOutputTokens"], max_output_tokens: ["maxOutputTokens"],
        stream: ["stream"], metadata: ["metadata"], response_format: ["outputSchema"], text: ["outputSchema"],
        service_tier: ["speed"], speed: ["speed"], reasoning: ["thinking"], reasoning_effort: ["thinking"],
        thinking: ["thinking"], reasoning_split: ["thinking"], output_config: ["thinking"], store: [],
        config: ["maxOutputTokens", "systemPrompt", "tools", "toolChoice", "thinking", "outputSchema"],
    };
    const edges = Object.keys(output).map(key => {
        const overridden = !google && Object.prototype.hasOwnProperty.call(provider.extraBody ?? {}, key);
        return { outputPath: `/${pointer(key)}`, relation: "transform",
            rule: overridden ? "provider.extraBody-top-level-override+sanitize/v1" : `${provider.protocol}-native-request-encoder/v1`,
            sources: overridden ? [{ kind: "config", path: `/extraBody/${pointer(key)}` }]
                : [...(fieldInputs[key] ?? Object.keys(input)).filter(name => Object.prototype.hasOwnProperty.call(input, name))
                        .map(name => ({ kind: "input", path: `/${pointer(name)}` })),
                    { kind: "config", path: "" }],
        };
    });
    observation?.record("request", "request.transformed", {
        transformation: "provider-encoding", mapping: mappingReasons.length ? "unavailable" : "complete",
        reasons: mappingReasons,
        request: { input, output },
        inputBoundary: "canonical-request",
        nativeEncoding: { producer: "streamModel.beginInvocation/v1", status: "complete", configSnapshot, edges,
            boundary: google ? "google-sdk-parameters" : "http-request-body",
            removedConfigPaths: [
                ...(Object.prototype.hasOwnProperty.call(provider.extraBody ?? {}, "temperature") ? ["/extraBody/temperature"] : []),
                ...(provider.extraBody?.generationConfig && typeof provider.extraBody.generationConfig === "object"
                    && Object.prototype.hasOwnProperty.call(provider.extraBody.generationConfig, "temperature") ? ["/extraBody/generationConfig/temperature"] : []),
            ],
            inputPaths: Object.keys(input).map(key => `/${pointer(key)}`),
            omittedInputPaths: Object.keys(input).filter(key => !Object.keys(output).some(outputKey => !(!google && Object.prototype.hasOwnProperty.call(provider.extraBody ?? {}, outputKey))
                && (fieldInputs[outputKey] ?? []).includes(key))).map(key => `/${pointer(key)}`),
            rule: "buildModelRequest+extraBody+sanitizeProviderBody+JSON.stringify/v1" },
        requestLogId: state.requestLogId, logicalCallId: invocation.context.logicalCallId,
        provider: provider.id, protocol: provider.protocol, model,
        outputBoundary: google ? "google-sdk-parameters" : "http-request-body",
        ...(google ? { sdkExtraBody: capturedProvider.extraBody, localAbortSignalExcluded: true } : {}),
    }, correlation);
    if (mediaGaps.length)
        observation?.record("request", "request.transformed", {
            transformation: "provider-media", mapping: "unavailable", reasons: mediaGaps, requestLogId: state.requestLogId,
        }, correlation);
    // This call is deliberately synchronous: a storage failure must prevent
    // the provider request from being sent.
    invocation.sink.stage({
        ...invocation.context,
        requestLogId: state.requestLogId,
        requestId: state.requestId,
        attempt,
        provider: provider.id,
        protocol: provider.protocol,
        model,
        stream,
        requestBody,
        requestBytes: Buffer.byteLength(requestBody),
        outcome: "success",
        responseComplete: false,
        startedAt,
        completedAt: startedAt,
    });
    state.auditStaged = true;
    observation?.record("request", "provider.attempt.started", {
        requestLogId: state.requestLogId, provider: provider.id, model, logicalCallId: invocation.context.logicalCallId,
    }, correlation);
    return state;
}
function providerMediaGaps(request) {
    const blocks = request.messages.flatMap(messageContent).flatMap(block => block.type === "tool_result" ? block.content : [block]);
    return [...(blocks.some(block => "source" in block && block.source === "url") ? ["remote_media_content_unavailable"] : []),
        ...(blocks.some(block => block.type === "media_reference") ? ["media_reference_unmaterialized"] : [])];
}
function finishInvocation(state, options, outcome, responseBody, httpStatus, error, responseComplete = false, responseBytes) {
    if (!state || state.finished)
        return;
    state.finished = true;
    const normalizedOutcome = options.signal?.aborted
        ? "aborted"
        : error instanceof StreamIdleTimeoutError
            ? "timeout"
            : outcome;
    state.outcome = normalizedOutcome;
    state.error = error;
    if (!options.invocation)
        return;
    const record = {
        ...options.invocation.context,
        requestLogId: state.requestLogId,
        requestId: state.requestId,
        attempt: state.attempt,
        provider: state.provider.id,
        protocol: state.provider.protocol,
        model: state.model,
        stream: state.stream,
        requestBody: state.requestBody,
        responseBody,
        requestBytes: Buffer.byteLength(state.requestBody),
        responseBytes: responseBody === undefined ? undefined : responseBytes ?? Buffer.byteLength(responseBody),
        httpStatus,
        outcome: normalizedOutcome,
        responseComplete,
        startedAt: state.startedAt,
        completedAt: new Date().toISOString(),
    };
    void options.invocation.sink.append(record).catch((appendError) => {
        // The provider outcome is already fixed, but losing its audit terminal is
        // operationally significant. Report only correlation fields, never bodies.
        const context = options.invocation?.context;
        logCatch("error", "model.invocation_audit.append", appendError, {
            sessionId: context?.sessionId,
            runId: context?.runId,
            invocationId: context?.logicalCallId,
        });
    });
}
const DEFAULT_STREAM_IDLE_TIMEOUT_MS = LITELLM_COMPLETION_HTTP_FALLBACK_MS;
class StreamIdleTimeoutError extends Error {
    constructor(idleMs) {
        super(`Stream idle timeout: no data received for ${idleMs}ms`);
        this.name = "StreamIdleTimeoutError";
    }
}
class IncompleteStreamError extends Error {
    constructor() {
        super("Network stream ended before provider completion sentinel.");
        this.name = "IncompleteStreamError";
    }
}
class MaxStreamingDurationError extends Error {
    constructor(durationMs) {
        super(`Stream exceeded max streaming duration of ${durationMs}ms`);
        this.name = "MaxStreamingDurationError";
    }
}
class RepeatedStreamingChunkError extends Error {
    constructor(chunk) {
        super(`The model is repeating the same chunk = ${chunk}.`);
        this.name = "RepeatedStreamingChunkError";
    }
}
async function* readServerSentEvents(body, signal, idleTimeoutMs, onChunk) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const effectiveIdleMs = idleTimeoutMs ?? DEFAULT_STREAM_IDLE_TIMEOUT_MS;
    let cancellation;
    let failed = false;
    let primaryError;
    const cancelReader = () => cancellation ??= reader.cancel(signal?.reason);
    const onAbort = () => {
        void cancelReader().catch((error) => { logCatch("debug", "model.sse.cancel", error); return undefined; });
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
        while (true) {
            throwIfAborted(signal);
            const readResult = await readWithIdleTimeout(reader, effectiveIdleMs, signal);
            throwIfAborted(signal);
            const { value, done } = readResult;
            if (done) {
                buffer += decoder.decode();
                break;
            }
            onChunk?.(value);
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split(/\n\n/);
            buffer = chunks.pop() ?? "";
            for (const chunk of chunks) {
                yield* parseServerSentEventChunk(chunk);
            }
        }
        if (buffer.trim().length > 0) {
            for (const event of parseServerSentEventChunk(buffer)) {
                yield event;
            }
        }
    }
    catch (error) {
        logCatch(signal?.aborted ? "debug" : "warn", "model.sse.read", error);
        failed = true;
        primaryError = error;
        throw error;
    }
    finally {
        signal?.removeEventListener("abort", onAbort);
        try {
            await cancelReader();
        }
        catch (error) {
            logCatch("error", "model.sse.cleanup", error);
            if (failed && error !== primaryError) {
                throw new AggregateError([primaryError, error], "Model stream reading and cleanup failed.", { cause: primaryError });
            }
            throw error;
        }
        finally {
            reader.releaseLock();
        }
    }
}
function* parseServerSentEventChunk(chunk) {
    const dataLines = chunk
        .split(/\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trim());
    for (const data of dataLines) {
        if (!data) {
            continue;
        }
        if (data === "[DONE]") {
            yield { type: "done" };
            continue;
        }
        yield { type: "data", data: JSON.parse(data) };
    }
}
/** 完整响应同样需要在读取 body 时响应取消和超时。 */
async function readCompleteResponseText(response, signal, timeoutMs) {
    throwIfAborted(signal);
    if (!response.body)
        throw new Error("Missing response body.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const deadline = Date.now() + timeoutMs;
    let text = "";
    let failed = false;
    let primaryError;
    try {
        while (true) {
            throwIfAborted(signal);
            const remaining = deadline - Date.now();
            if (remaining <= 0)
                throw new StreamIdleTimeoutError(timeoutMs);
            const { value, done } = await readWithIdleTimeout(reader, remaining, signal);
            throwIfAborted(signal);
            if (done)
                return text + decoder.decode();
            text += decoder.decode(value, { stream: true });
        }
    }
    catch (error) {
        logCatch(signal?.aborted ? "debug" : "warn", "model.complete_body.read", error);
        failed = true;
        primaryError = error;
        throw error;
    }
    finally {
        try {
            await reader.cancel();
        }
        catch (error) {
            logCatch("error", "model.complete_body.cleanup", error);
            if (failed) {
                const cleanupError = markModelCleanupFailure(error);
                const aggregate = new AggregateError([primaryError, cleanupError], "Model response reading and cleanup failed.", { cause: primaryError });
                markModelCleanupFailure(aggregate);
                throw aggregate;
            }
            throw markModelCleanupFailure(error);
        }
        finally {
            reader.releaseLock();
        }
    }
}
function readWithIdleTimeout(reader, idleMs, signal) {
    return withIdleTimeout(() => reader.read(), idleMs, signal);
}
function withIdleTimeout(operation, idleMs, signal, onIdleTimeout) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                const error = new StreamIdleTimeoutError(idleMs);
                onIdleTimeout?.(error);
                reject(error);
            }
        }, idleMs);
        if (typeof timer === "object" && "unref" in timer) {
            timer.unref();
        }
        const onAbort = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(createAbortError(signal?.reason));
            }
        };
        if (signal) {
            signal.addEventListener("abort", onAbort, { once: true });
        }
        operation().then((result) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                if (signal)
                    signal.removeEventListener("abort", onAbort);
                resolve(result);
            }
        }, (err) => {
            logCatch(signal?.aborted ? "debug" : "warn", "model.stream.idle_operation_rejection", err);
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                if (signal)
                    signal.removeEventListener("abort", onAbort);
                reject(err);
            }
        });
    });
}
export function resolveStreamIdleTimeout(provider, options) {
    if (typeof options?.streamTimeoutMs === "number" && options.streamTimeoutMs > 0) {
        return options.streamTimeoutMs;
    }
    const retry = provider.retry;
    if (retry && typeof retry.streamIdleTimeoutMs === "number" && retry.streamIdleTimeoutMs > 0) {
        return retry.streamIdleTimeoutMs;
    }
    return DEFAULT_STREAM_IDLE_TIMEOUT_MS;
}
function readOptionalPositiveEnvMs(name, multiplier) {
    const raw = process.env[name];
    if (raw === undefined || raw.trim() === "") {
        return undefined;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) {
        return undefined;
    }
    return value * multiplier;
}
function throwIfAborted(signal) {
    if (signal?.aborted) {
        throw createAbortError(signal.reason);
    }
}
function createAbortError(reason) {
    if (reason instanceof Error)
        return reason;
    const message = typeof reason === "string" && reason ? reason : "Operation aborted.";
    return new DOMException(message, "AbortError");
}
function isAbortError(error) {
    return error instanceof Error && (error.name === "AbortError" || error.message.toLowerCase().includes("aborted"));
}
