import { rejectNativeToolLoading } from "../protocol/toolLoading.js";
import { sanitizeProviderBody } from "../request/sanitizeProviderBody.js";
import { MODEL_RETRY_DEFAULTS, StreamRetryBudget } from "../config/retryDefaults.js";
import { normalizeModelError } from "../errors/normalizeModelError.js";
import { createGoogleClient, type GoogleClientFactory } from "../providers/google/client.js";
import { parseGoogleResponse } from "../providers/google/response.js";
import type { GoogleRequestBody } from "../providers/google/request.js";
import { buildModelRequest } from "../request/buildModelRequest.js";
import { validateModelRequest } from "../request/validateModelRequest.js";
import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  ModelConfig,
  ModelProtocol,
  ProviderConfig,
} from "../protocol/canonical.js";
import { ModelProviderError, parseRetryAfterHeader, type CanonicalModelError } from "../protocol/errors.js";
import { parseModelResponse } from "../response/parseModelResponse.js";
import { createStreamNormalizerState, normalizeStreamEvent } from "./normalizeStreamEvent.js";
import { createGoogleStreamState, normalizeGoogleStreamEvent } from "../providers/google/stream.js";
import { normalizeProviderBaseUrl } from "../normalizeProviderBaseUrl.js";
import { buildProviderChatEndpointCandidates, isExpectedProviderResponseShape } from "../providerEndpoint.js";
import { StreamingCheckpointManager } from "./StreamingCheckpoint.js";
import { buildLiteLLMContinuationRequest } from "./continuationRequest.js";
import { requestFingerprint } from "./requestFingerprint.js";
import { NetworkFetchError, networkFetch } from "../../network/fetch.js";
import { openCodeGoSession, providerHeaders } from "../../network/httpHeaders.js";
import { resolveCacheAffinity, type CacheAffinityContext } from "../cache/CacheAffinity.js";

export type ModelTransport = typeof fetch;

type StreamEndpointSelection = {
  budget: StreamRetryBudget;
  preferred?: string;
  omitUsageAt: Set<string>;
};

export type ModelRuntimeOptions = {
  cacheAffinity?: CacheAffinityContext;
  fetch?: ModelTransport;
  /** Local routing context only. Never send this value to a provider. */
  routingSessionId?: string;
  googleClientFactory?: GoogleClientFactory;
  signal?: AbortSignal;
  streamTimeoutMs?: number;
  retryBudget?: StreamRetryBudget;
  /** Per-call limit for short auxiliary completions. */
  requestMaxRetries?: number;
  /** Let Auto try a compatible alternate before replaying a pre-output failure. */
  preferFallbackBeforeOutput?: (error: CanonicalModelError) => boolean;
  onRetryProgress?: (progress: ModelStreamRetryProgress) => void;
};

export type ModelStreamRetryProgress = {
  reason: "network_error" | "server_error" | "rate_limit" | "overloaded" | "continuation";
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  provider: string;
  model: string;
};

export const LITELLM_DEFAULT_MAX_RETRIES = MODEL_RETRY_DEFAULTS.requestMaxRetries;
export const LITELLM_DEFAULT_REQUEST_TIMEOUT_MS = 6_000_000;
export const LITELLM_COMPLETION_HTTP_FALLBACK_MS = 600_000;
export const LITELLM_REPEATED_STREAMING_CHUNK_LIMIT = 100;
export const LITELLM_INITIAL_RETRY_DELAY_MS = MODEL_RETRY_DEFAULTS.baseDelayMs;
export const LITELLM_MAX_RETRY_DELAY_MS = MODEL_RETRY_DEFAULTS.maxDelayMs;
export const LITELLM_RETRY_JITTER = MODEL_RETRY_DEFAULTS.jitter;
export const LITELLM_HTTP_CONNECTOR_LIMIT = 1000;
export const LITELLM_HTTP_CONNECTOR_LIMIT_PER_HOST = 500;
export const LITELLM_HTTP_KEEPALIVE_TIMEOUT_MS = 120_000;
export const LITELLM_HTTP_TTL_DNS_CACHE_MS = 300_000;
export const LITELLM_HTTP_SO_KEEPALIVE = false;
export const LITELLM_HTTP_TCP_KEEPIDLE_SECONDS = 60;
export const LITELLM_HTTP_TCP_KEEPINTVL_SECONDS = 30;
export const LITELLM_HTTP_TCP_KEEPCNT = 5;
export const LITELLM_STREAM_MAX_DURATION_MS: number | undefined = readOptionalPositiveEnvMs(
  "LITELLM_MAX_STREAMING_DURATION_SECONDS",
  1000,
);

const DEFAULT_REQUEST_MAX_RETRIES = LITELLM_DEFAULT_MAX_RETRIES;

export async function complete(
  request: CanonicalModelRequest,
  config: ModelConfig,
  options: ModelRuntimeOptions = {},
) {
  const nonStreamingRequest = { ...request, stream: false };
  const { provider } = validateModelRequest(nonStreamingRequest, config);
  const goSession = openCodeGoSession(provider.url, options.routingSessionId ?? request.metadata?.sessionId);
  const maxRetries = options.requestMaxRetries ?? provider.retry?.requestMaxRetries ?? DEFAULT_REQUEST_MAX_RETRIES;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    throwIfAborted(options.signal);
    try {
      if (provider.protocol === "google") {
        const raw = await sendGoogleCompleteRequest(
          provider,
          nonStreamingRequest,
          options,
        );
        return parseGoogleResponse(raw, provider.id);
      }

      const body = buildModelRequest(nonStreamingRequest, config);
      const response = await sendProviderRequest(provider, nonStreamingRequest, config, body, options, goSession);
      if (!response.ok) {
        const raw = await readErrorBody(response, options.signal);
        const error = normalizeModelError(provider.id, provider.protocol, raw, response.status);
        error.retryAfterMs ??= parseRetryAfterHeader(response.headers.get("retry-after"));
        throw new ModelProviderError(error);
      }

      const raw = await response.json();
      return parseModelResponse(provider.protocol, raw, provider.id);
    } catch (error) {
      throwIfAborted(options.signal);
      if (attempt < maxRetries && isRetryableRequestError(error)) {
        const delayMs = calculateRetryDelay(provider, attempt, retryAfterMsForError(error));
        emitModelRetryProgress(options, retryReasonForThrownError(error), attempt, maxRetries, delayMs, provider, request.model);
        await delay(delayMs, options.signal);
        continue;
      }
      throw error;
    }
  }

  throw new Error("complete() exhausted all retry attempts without a result.");
}

const DEFAULT_STREAM_MAX_RETRIES = MODEL_RETRY_DEFAULTS.streamMaxRetries;

export async function* streamModel(
  request: CanonicalModelRequest,
  config: ModelConfig,
  options: ModelRuntimeOptions = {},
): AsyncIterable<CanonicalModelEvent> {
  const streamingRequest = { ...request, stream: true };
  const { provider } = validateModelRequest(streamingRequest, config);
  const budget = options.retryBudget ?? new StreamRetryBudget();
  const providerLimit = Math.floor(provider.retry?.streamMaxRetries ?? DEFAULT_STREAM_MAX_RETRIES);
  budget.limit = budget.used === 0 ? providerLimit : Math.max(budget.used, Math.min(budget.limit, providerLimit));

  let currentRequest = streamingRequest;
  const checkpoint = new StreamingCheckpointManager();
  const takeRetry = (error: unknown) => {
    if (options.preferFallbackBeforeOutput && checkpoint.interruption().phase === "empty" &&
      options.preferFallbackBeforeOutput(streamInterruptionError(provider, error, checkpoint))) return false;
    return budget.take();
  };

  if (provider.protocol === "google") {
    yield* streamGoogleProviderRequest({
      request: currentRequest,
      provider,
      budget,
      takeRetry,
      checkpoint,
      options,
    });
    return;
  }

  const goSession = openCodeGoSession(provider.url, options.routingSessionId ?? request.metadata?.sessionId);
  const endpointSelection: StreamEndpointSelection = { budget, omitUsageAt: new Set() };
  while (true) {
    throwIfAborted(options.signal);
    yield {
      type: "request_started",
      provider: provider.id,
      model: currentRequest.model,
      providerBaseUrl: normalizeProviderBaseUrl(provider.url),
      requestFingerprint: requestFingerprint(currentRequest),
      metadata: currentRequest.metadata,
    };
    const body = buildModelRequest(currentRequest, config);
    if (process.env.PILOTDECK_DUMP_REQUEST === "1") {
      const fs = await import("node:fs");
      const os = await import("node:os");
      const path = await import("node:path");
      const dumpPath = path.join(os.tmpdir(), `pilotdeck_request_${Date.now()}.json`);
      fs.writeFileSync(dumpPath, JSON.stringify(body, null, 2));
      console.log(`[model-debug] Request dumped to ${dumpPath} (model=${currentRequest.model})`);
    }
    let response: Response;
    try {
      response = await sendProviderRequest(provider, currentRequest, config, body, options, goSession, endpointSelection);
    } catch (error) {
      throwIfAborted(options.signal);
      if (isRetryableStreamError(error) && takeRetry(error)) {
        const attempt = budget.used - 1;
        const delayMs = calculateRetryDelay(provider, attempt);
        emitModelRetryProgress(options, "network_error", attempt, budget.limit, delayMs, provider, currentRequest.model);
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
      throw toProviderError(provider, error);
    }

    if (!response.ok) {
      const raw = await readErrorBody(response, options.signal);
      const error = normalizeModelError(provider.id, provider.protocol, raw, response.status);
      if (error.retryAfterMs === undefined) {
        const headerMs = parseRetryAfterHeader(response.headers.get("retry-after"));
        if (headerMs !== undefined) {
          error.retryAfterMs = headerMs;
        }
      }
      if (error.retryable && takeRetry(new ModelProviderError(error))) {
        const attempt = budget.used - 1;
        const delayMs = calculateRetryDelay(provider, attempt, error.retryAfterMs);
        emitModelRetryProgress(options, retryReasonForError(error.code), attempt, budget.limit, delayMs, provider, currentRequest.model);
        await delay(delayMs, options.signal);
        continue;
      }
      if (error.retryable && checkpoint.interruption().phase !== "empty") {
        yield {
          type: "error",
          error: streamInterruptionError(provider, new ModelProviderError(error), checkpoint),
        };
        return;
      }
      yield { type: "error", error };
      return;
    }

    const state = createStreamNormalizerState(provider.protocol);
    let streamCompleted = false;
    let sawCompletionSentinel = false;

    const streamIdleTimeoutMs = resolveStreamIdleTimeout(provider, options);
    const streamGuard = createStreamGuard(provider);

    try {
      if (!response.body) throw new IncompleteStreamError();
      for await (const sseEvent of readServerSentEvents(response.body, options.signal, streamIdleTimeoutMs)) {
        streamGuard.checkDuration();
        if (sseEvent.type === "done") {
          sawCompletionSentinel = true;
          break;
        }
        for (const event of normalizeStreamEvent(provider.protocol, sseEvent.data, state)) {
          if (event.type === "message_end") {
            if (event.finishReason === "content_filter") {
              yield event;
              return;
            }
            const interruption = checkpoint.interruption();
            if (event.finishReason === "length" && interruption.activeToolCalls?.length) {
              throw new ModelProviderError({
                provider: provider.id, protocol: provider.protocol, code: "max_output_reached",
                message: "Output ended with incomplete tool arguments.", retryable: true, streamInterruption: interruption,
              });
            }
            sawCompletionSentinel = true;
          }
          if (event.type === "error") {
            throw new ModelProviderError(event.error);
          }
          streamGuard.observe(event);
          checkpoint.onEvent(event);
          yield event;
          throwIfAborted(options.signal);
        }
        // Chat Completions can still send usage after finish_reason. Responses
        // and Anthropic have protocol-specific terminal frames.
        if (provider.protocol === "openai-responses" && sawCompletionSentinel) break;
        if (provider.protocol === "anthropic" && sseEvent.data && typeof sseEvent.data === "object" &&
            "type" in sseEvent.data && sseEvent.data.type === "message_stop") {
          sawCompletionSentinel = true;
          break;
        }
      }
      streamGuard.checkDuration();
      if (!sawCompletionSentinel || checkpoint.interruption().activeToolCalls?.length) {
        throw new IncompleteStreamError();
      }
      streamCompleted = true;
    } catch (error) {
      throwIfAborted(options.signal);
      if (sawCompletionSentinel && !checkpoint.interruption().activeToolCalls?.length &&
          (error instanceof StreamIdleTimeoutError || error instanceof IncompleteStreamError ||
            (error instanceof NetworkFetchError && isRetryableStreamError(error)))) {
        // The provider already finished the message; only an optional trailer was lost.
        return;
      }
      const interruption = error instanceof ModelProviderError
        ? error.error.streamInterruption ?? checkpoint.interruption()
        : checkpoint.interruption();
      if (error instanceof ModelProviderError && (error.error.code === "invalid_tool_arguments" ||
        (error.error.code === "max_output_reached" && interruption.phase === "tool_call"))) {
        yield { type: "error", error: { ...error.error, streamInterruption: interruption } };
        return;
      }

      if (
        isRetryableStreamError(error) &&
        checkpoint.canContinueText() && budget.take()
      ) {
        currentRequest = buildLiteLLMContinuationRequest(currentRequest, checkpoint.get().partialText);
        const attempt = budget.used - 1;
        const delayMs = calculateRetryDelay(provider, attempt, retryAfterMsForError(error));
        emitModelRetryProgress(options, "continuation", attempt, budget.limit, delayMs, provider, currentRequest.model);
        await delay(delayMs, options.signal);
        continue;
      }

      if (
        isRetryableStreamError(error) &&
        checkpoint.interruption().phase === "empty" && takeRetry(error)
      ) {
        const attempt = budget.used - 1;
        const delayMs = calculateRetryDelay(provider, attempt, retryAfterMsForError(error));
        emitModelRetryProgress(options, retryReasonForThrownError(error), attempt, budget.limit, delayMs, provider, currentRequest.model);
        await delay(delayMs, options.signal);
        continue;
      }

      if (isRetryableStreamError(error)) {
        yield {
          type: "error",
          error: streamInterruptionError(provider, error, checkpoint),
        };
        return;
      }
      if (error instanceof ModelProviderError) {
        yield { type: "error", error: error.error };
        return;
      }
      throw error;
    }

    if (streamCompleted) {
      return;
    }
  }
}

async function sendGoogleCompleteRequest(
  provider: ProviderConfig,
  request: CanonicalModelRequest,
  options: ModelRuntimeOptions,
): Promise<unknown> {
  try {
    const body = withGoogleAbortSignal(buildModelRequest(request, {
      providers: { [provider.id]: provider },
    }) as Record<string, unknown>, options.signal);
    const client = (options.googleClientFactory ?? createGoogleClient)({
      ...provider,
      headers: providerHeaders(provider.headers),
    });
    return await client.models.generateContent(body as unknown as GoogleRequestBody);
  } catch (error) {
    throwIfGoogleAbort(error, options.signal);
    throw toProviderError(provider, error);
  }
}

async function* streamGoogleProviderRequest(params: {
  request: CanonicalModelRequest & { stream: boolean };
  provider: ProviderConfig;
  budget: StreamRetryBudget;
  takeRetry: (error: unknown) => boolean;
  checkpoint: StreamingCheckpointManager;
  options: ModelRuntimeOptions;
}): AsyncIterable<CanonicalModelEvent> {
  let currentRequest = params.request;

  while (true) {
    const attempt = params.budget.used;
    throwIfAborted(params.options.signal);
    yield {
      type: "request_started",
      provider: params.provider.id,
      model: currentRequest.model,
      providerBaseUrl: normalizeProviderBaseUrl(params.provider.url),
      requestFingerprint: requestFingerprint(currentRequest),
      metadata: currentRequest.metadata,
    };
    const streamAbort = new AbortController();
    const detachAbort = params.options.signal ? forwardAbort(params.options.signal, streamAbort) : undefined;
    let stream: AsyncGenerator<unknown> | undefined;
    const closeStream = () => {
      streamAbort.abort();
      detachAbort?.();
      if (stream) {
        void stream.return(undefined).catch(() => undefined);
        stream = undefined;
      }
    };
    try {
      const body = withGoogleAbortSignal(buildModelRequest(currentRequest, {
        providers: { [params.provider.id]: params.provider },
      }) as Record<string, unknown>, streamAbort.signal);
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
        ...params.provider,
        headers: providerHeaders(params.provider.headers),
        timeoutMs: undefined,
      });
      const streamIdleTimeoutMs = resolveStreamIdleTimeout(params.provider, params.options);
      const abortForIdleTimeout = (error: StreamIdleTimeoutError) => streamAbort.abort(error);
      const iterator = await withIdleTimeout(
        async () => {
          stream = await client.models.generateContentStream(body as unknown as GoogleRequestBody);
          const acquired = stream;
          if (streamAbort.signal.aborted) closeStream();
          return acquired;
        },
        streamIdleTimeoutMs,
        params.options.signal,
        abortForIdleTimeout,
      );
      const state = createGoogleStreamState();
      let sawTerminalEvent = false;
      const streamGuard = createStreamGuard(params.provider);

      while (true) {
        const { value: chunk, done } = await withIdleTimeout(
          () => iterator.next(),
          streamIdleTimeoutMs,
          params.options.signal,
          abortForIdleTimeout,
        );
        if (done) {
          break;
        }
        throwIfAborted(params.options.signal);
        streamGuard.checkDuration();
        for (const event of normalizeGoogleStreamEvent(chunk, state, params.provider.id)) {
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
          throwIfAborted(params.options.signal);
          if (terminalEvent) {
            return;
          }
        }
      }
      streamGuard.checkDuration();

      if (!sawTerminalEvent && !state.ended) {
        throw new IncompleteStreamError();
      }
      return;
    } catch (error) {
      closeStream();
      throwIfGoogleAbort(error, params.options.signal);
      const providerError = toProviderError(params.provider, error);
      if (providerError.error.code === "invalid_tool_arguments") {
        yield { type: "error", error: { ...providerError.error, streamInterruption: params.checkpoint.interruption() } };
        return;
      }
      const retryable = isRetryableGoogleStreamError(providerError, error);
      if (
        retryable &&
        params.checkpoint.canContinueText() && params.budget.take()
      ) {
        currentRequest = buildLiteLLMContinuationRequest(currentRequest, params.checkpoint.get().partialText);
        const delayMs = calculateRetryDelay(params.provider, attempt, providerError.error.retryAfterMs);
        emitModelRetryProgress(params.options, "continuation", attempt, params.budget.limit, delayMs, params.provider, currentRequest.model);
        await delay(delayMs, params.options.signal);
        continue;
      }

      if (
        retryable &&
        params.checkpoint.interruption().phase === "empty" && params.takeRetry(providerError)
      ) {
        const delayMs = calculateRetryDelay(params.provider, attempt, providerError.error.retryAfterMs);
        emitModelRetryProgress(params.options, retryReasonForError(providerError.error.code), attempt, params.budget.limit, delayMs, params.provider, currentRequest.model);
        await delay(delayMs, params.options.signal);
        continue;
      }

      yield {
        type: "error",
        error: retryable
          ? streamInterruptionError(params.provider, providerError, params.checkpoint)
          : providerError.error,
      };
      return;
    } finally {
      closeStream();
    }
  }
}

function throwIfGoogleAbort(error: unknown, signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw createAbortError(signal.reason);
  }
  if (isAbortError(error)) {
    throw error;
  }
}

function isRetryableGoogleStreamError(providerError: ModelProviderError, raw: unknown): boolean {
  if (providerError.error.status !== undefined) return providerError.error.retryable;
  return providerError.error.retryable || isRetryableStreamError(raw);
}

function withGoogleAbortSignal(body: Record<string, unknown>, signal: AbortSignal | undefined): Record<string, unknown> {
  if (!signal) {
    return body;
  }
  const config = body.config && typeof body.config === "object"
    ? { ...(body.config as Record<string, unknown>), abortSignal: signal }
    : { abortSignal: signal };
  return { ...body, config };
}

function toProviderError(provider: ProviderConfig, error: unknown): ModelProviderError {
  if (error instanceof ModelProviderError) {
    return error;
  }
  return new ModelProviderError(
    normalizeModelError(provider.id, provider.protocol, error, extractStatus(error)),
  );
}

function streamInterruptionError(
  provider: ProviderConfig,
  error: unknown,
  checkpoint: StreamingCheckpointManager,
): import("../protocol/errors.js").CanonicalModelError {
  const providerError = toProviderError(provider, error).error;
  return {
    ...providerError,
    provider: provider.id,
    retryable: true,
    streamInterruption: checkpoint.interruption(),
  };
}

function extractStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  const record = error as Record<string, unknown>;
  const status = record.status ?? record.statusCode ?? record.code;
  if (typeof status === "number" && Number.isInteger(status)) {
    return status;
  }
  const response = record.response;
  if (response && typeof response === "object") {
    const responseStatus = (response as Record<string, unknown>).status;
    if (typeof responseStatus === "number" && Number.isInteger(responseStatus)) {
      return responseStatus;
    }
  }
  return undefined;
}

function isRetryableRequestError(error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (error instanceof ModelProviderError) {
    return error.error.retryable;
  }
  if (error instanceof Error) {
    // Stream reads can fail directly with Undici errors, without passing
    // through networkFetch. Classify their structured cause chain as well.
    const normalized = normalizeModelError("", "openai", error);
    if (normalized.code !== "provider_error") return normalized.retryable;
    const msg = error.message.toLowerCase();
    return (
      msg.includes("network") ||
      msg.includes("econnreset") ||
      msg.includes("socket hang up") ||
      msg.includes("fetch failed") ||
      msg.includes("timeout") ||
      msg.includes("etimedout") ||
      msg.includes("epipe") ||
      msg.includes("econnrefused")
    );
  }
  return false;
}

function isRetryableStreamError(error: unknown): boolean {
  if (isAbortError(error)) {
    return false;
  }
  if (error instanceof ModelProviderError) {
    return error.error.retryable;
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
    return isRetryableRequestError(error);
  }
  return false;
}

function calculateRetryDelay(provider: ProviderConfig, attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined) {
    const maxDelayMs = provider.retry?.maxDelayMs ?? LITELLM_MAX_RETRY_DELAY_MS;
    return Math.min(retryAfterMs, maxDelayMs);
  }
  const baseDelayMs = provider.retry?.baseDelayMs ?? LITELLM_INITIAL_RETRY_DELAY_MS;
  const maxDelayMs = provider.retry?.maxDelayMs ?? LITELLM_MAX_RETRY_DELAY_MS;
  const jitter = provider.retry?.jitter ?? LITELLM_RETRY_JITTER;
  const deterministicDelay = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
  return Math.min(deterministicDelay * (1 + jitter * (2 * Math.random() - 1)), maxDelayMs);
}

function retryAfterMsForError(error: unknown): number | undefined {
  return error instanceof ModelProviderError ? error.error.retryAfterMs : undefined;
}

function retryReasonForThrownError(error: unknown): ModelStreamRetryProgress["reason"] {
  if (error instanceof ModelProviderError) {
    return retryReasonForError(error.error.code);
  }
  return "network_error";
}

function retryReasonForError(code: string): ModelStreamRetryProgress["reason"] {
  if (code === "rate_limit_error") return "rate_limit";
  if (code === "overloaded_error") return "overloaded";
  return code === "server_error" ? "server_error" : "network_error";
}

function emitModelRetryProgress(
  options: ModelRuntimeOptions,
  reason: ModelStreamRetryProgress["reason"],
  attempt: number,
  maxAttempts: number,
  delayMs: number,
  provider: ProviderConfig,
  model: string,
): void {
  options.onRetryProgress?.({
    reason,
    attempt: attempt + 1,
    maxAttempts,
    delayMs: Math.round(delayMs),
    provider: provider.id,
    model,
  });
}

type StreamGuard = {
  checkDuration: () => void;
  observe: (event: CanonicalModelEvent) => void;
};

function createStreamGuard(provider: ProviderConfig): StreamGuard {
  const startedAt = Date.now();
  const maxDurationMs = provider.retry?.maxStreamingDurationMs ?? LITELLM_STREAM_MAX_DURATION_MS;
  const repeatedChunkLimit = provider.retry?.repeatedChunkLimit ?? LITELLM_REPEATED_STREAMING_CHUNK_LIMIT;
  let lastText: string | undefined;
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
      } else {
        lastText = event.text;
        repeatedCount = 1;
      }
      if (repeatedCount >= repeatedChunkLimit) {
        throw new RepeatedStreamingChunkError(event.text);
      }
    },
  };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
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

function usesNativeToolLoading(body: ReturnType<typeof buildModelRequest>): boolean {
  return ("input" in body && (body.input.some(item => "type" in item && item.type === "additional_tools")
    || !!body.tools?.some(tool => tool.type === "tool_search")))
    || ("messages" in body && !!body.tools?.some(tool => "defer_loading" in tool && tool.defer_loading));
}

// Gateways may echo the entire input under a validation error. Match the
// diagnostic fields of a single error, never tool names in the echoed body.
function rejectsToolLoading(error: unknown): boolean {
  if (Array.isArray(error)) return error.some(rejectsToolLoading);
  if (error && typeof error === "object") {
    const { error: nested, detail, message, msg, type, param, code, loc } = error as Record<string, unknown>;
    return rejectsToolLoading(nested) || rejectsToolLoading(detail)
      || rejectsToolLoading([message, msg, type, param, code, loc].join(" "));
  }
  return typeof error === "string"
    && /\b(additional_tools|defer_loading|tool_addition|tool_reference|tool_search(?:_call|_output)?)\b/i.test(error)
    && /unknown|unrecognized|unexpected|unsupported|not (support(?:ed)?|allowed|permitted)|extra_forbidden|union_tag_invalid|invalid (?:value|type)/i.test(error);
}

async function sendProviderRequest(
  provider: ProviderConfig,
  request: CanonicalModelRequest,
  config: ModelConfig,
  body: ReturnType<typeof buildModelRequest>,
  options: ModelRuntimeOptions,
  goSession: string | undefined,
  endpointSelection?: StreamEndpointSelection,
): Promise<Response> {
  const { signal, fetch: transport = fetch } = options;
  const stream = !!request.stream;
  const controller = new AbortController();
  // Cancellation must still reach the body after this function returns its headers.
  const requestSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const effectiveTimeoutMs = stream
    ? resolveStreamIdleTimeout(provider, options)
    : provider.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const timeout = effectiveTimeoutMs
    ? setTimeout(() => controller.abort(new NetworkFetchError(
      "network_timeout",
      stream
        ? `Stream idle timeout: no data received for ${effectiveTimeoutMs}ms`
        : `Model request timed out after ${effectiveTimeoutMs}ms.`,
    )), effectiveTimeoutMs)
    : undefined;

  const prepareBody = (payload: typeof body) => sanitizeProviderBody({ ...payload, ...provider.extraBody });
  try {
    const finalBody = prepareBody(body);
    const affinity = await resolveCacheAffinity(provider, finalBody, options.cacheAffinity, request.model);
    // Apply the same request-scoped patch to every wire variant, never the canonical request.
    const serialize = (payload: Record<string, unknown>) =>
      JSON.stringify(affinity?.body ? { ...payload, ...affinity.body } : payload);
    const toolFallback = request.tools?.some(tool => tool.isToolDirectory) && usesNativeToolLoading(body)
      ? () => {
        rejectNativeToolLoading(provider, request.model);
        return serialize(prepareBody(buildModelRequest(request, config)));
      } : undefined;
    const headers = buildProviderHeaders(provider, finalBody);
    if (affinity?.header) headers[affinity.header[0]] = affinity.header[1];
    if (goSession) headers["x-opencode-session"] ??= goSession;
    const fetchOptions: RequestInit = {
      method: "POST",
      headers,
      ...((affinity || goSession) && { redirect: "error" }),
      body: serialize(finalBody),
      signal: requestSignal,
    };
    let usageFallbackBody: string | undefined;
    if (provider.protocol === "openai" && stream && finalBody.stream_options !== undefined
      && provider.extraBody?.stream_options === undefined) {
      const { stream_options: _usageOptions, ...fallbackBody } = finalBody;
      usageFallbackBody = serialize(fallbackBody);
    }
    return await sendWithEndpointFallback(provider, stream, transport, fetchOptions, effectiveTimeoutMs, usageFallbackBody, endpointSelection, toolFallback);
  } catch (error) {
    if (signal?.aborted) {
      throw createAbortError(signal.reason);
    }
    throw new ModelProviderError(normalizeModelError(provider.id, provider.protocol, error));
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

async function rejectsStreamUsageOption(response: Response): Promise<boolean> {
  if (response.status !== 400 && response.status !== 422) return false;
  const raw = await readErrorBody(response.clone());
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  return /\b(stream_options|include_usage)\b/i.test(text)
    && /\b(unknown|unrecognized|unexpected|unsupported)\b|not\s+(supported|allowed|permitted)|extra_forbidden/i.test(text);
}

function forwardAbort(source: AbortSignal, target: AbortController): () => void {
  if (source.aborted) {
    target.abort(source.reason);
    return () => {};
  }

  const onAbort = () => target.abort(source.reason);
  source.addEventListener("abort", onAbort, { once: true });
  return () => source.removeEventListener("abort", onAbort);
}

async function sendWithEndpointFallback(
  provider: ProviderConfig,
  stream: boolean,
  transport: ModelTransport,
  fetchOptions: RequestInit,
  timeoutMs: number,
  usageFallbackBody?: string,
  selection?: StreamEndpointSelection,
  toolFallback?: () => string,
): Promise<Response> {
  const endpoints = buildProviderChatEndpointCandidates({ protocol: provider.protocol, baseUrl: provider.url });
  if (selection?.preferred && endpoints.includes(selection.preferred)) {
    endpoints.splice(endpoints.indexOf(selection.preferred), 1);
    endpoints.unshift(selection.preferred);
  }
  // Explicit zero disables provider-error retries. Endpoint
  // and request-format discovery still work for older compatible gateways.
  const canNegotiate = () => !selection ||
    (selection.budget.limit === 0 && selection.budget.used === 0) || selection.budget.take();
  const networkOptions = {
    signal: fetchOptions.signal instanceof AbortSignal ? fetchOptions.signal : undefined,
    fetchImpl: transport === fetch ? undefined : transport,
    timeoutMs,
    streamResponse: stream,
    retry: { maxRetries: 0, retryOnPost: true },
  };
  let lastResponse: Response | undefined;
  const dispatch = (endpoint: string, body = fetchOptions.body) => {
    return networkFetch(endpoint, { ...fetchOptions, body }, networkOptions);
  };
  for (const endpoint of endpoints) {
    if (lastResponse) {
      if (!canNegotiate()) return lastResponse;
      void lastResponse.body?.cancel().catch(() => undefined);
    }
    const omitUsage = selection?.omitUsageAt.has(endpoint) === true;
    let response = await dispatch(endpoint, omitUsage ? usageFallbackBody : fetchOptions.body);
    if (!omitUsage && usageFallbackBody !== undefined && await rejectsStreamUsageOption(response) && canNegotiate()) {
      selection?.omitUsageAt.add(endpoint);
      void response.body?.cancel().catch(() => undefined);
      // Retry an explicit parameter rejection at this endpoint before trying
      // another address, which could otherwise hide the rejection with a 404.
      response = await dispatch(endpoint, usageFallbackBody);
    }
    // A 400 can also trigger URL discovery. Negotiate the format on the
    // responding endpoint before another URL can mask this error with a 404.
    if (toolFallback && (response.status === 400 || response.status === 422)
      && rejectsToolLoading(await readErrorBody(response.clone(), networkOptions.signal))) {
      if (!canNegotiate()) return response;
      void response.body?.cancel().catch(() => undefined);
      fetchOptions.body = toolFallback();
      toolFallback = undefined;
      response = await dispatch(endpoint);
    }
    if (await shouldUseEndpointResponse(provider, response, stream, endpoints.length)) {
      if (selection) selection.preferred = endpoint;
      return response;
    }
    lastResponse = response;
  }
  return lastResponse as Response;
}

function isEndpointFallbackStatus(status: number): boolean {
  return status === 400 || status === 404 || status === 405;
}

async function shouldUseEndpointResponse(
  provider: ProviderConfig,
  response: Response,
  stream: boolean,
  endpointCount: number,
): Promise<boolean> {
  if (!response.ok) return endpointCount === 1 || !isEndpointFallbackStatus(response.status);
  if (stream || endpointCount === 1) return true;
  try {
    const body = await response.clone().json();
    return isExpectedProviderResponseShape(provider.protocol, body);
  } catch {
    return false;
  }
}

export function buildProviderHeaders(provider: ProviderConfig, body?: unknown): Record<string, string> {
  const headers = providerHeaders(provider.headers, { "content-type": "application/json" });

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
  } else {
    headers.authorization = headers.authorization ?? `Bearer ${apiKey}`;
  }

  return headers;
}

function isFastAnthropicRequest(body: unknown): boolean {
  return typeof body === "object" && body !== null
    && (body as { speed?: unknown }).speed === "fast";
}

function appendAnthropicBeta(headers: Record<string, string>, beta: string): void {
  const existingKey = Object.keys(headers).find((key) => key.toLowerCase() === "anthropic-beta");
  const key = existingKey ?? "anthropic-beta";
  const values = (headers[key] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!values.includes(beta)) values.push(beta);
  headers[key] = values.join(", ");
}

async function readErrorBody(response: Response, signal?: AbortSignal): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throwIfAborted(signal);
    // Status headers still determine retryability when a proxy drops its diagnostic body.
    if (error instanceof NetworkFetchError && error.code !== "network_abort") return undefined;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const DEFAULT_STREAM_IDLE_TIMEOUT_MS = MODEL_RETRY_DEFAULTS.streamIdleTimeoutMs;

class StreamIdleTimeoutError extends Error {
  constructor(idleMs: number) {
    super(`Stream idle timeout: no data received for ${idleMs}ms`);
    this.name = "StreamIdleTimeoutError";
  }
}

class IncompleteStreamError extends Error {
  constructor(message = "Network stream ended before provider completion sentinel.") {
    super(message);
    this.name = "IncompleteStreamError";
  }
}

class MaxStreamingDurationError extends Error {
  constructor(durationMs: number) {
    super(`Stream exceeded max streaming duration of ${durationMs}ms`);
    this.name = "MaxStreamingDurationError";
  }
}

class RepeatedStreamingChunkError extends Error {
  constructor(chunk: string) {
    super(`The model is repeating the same chunk = ${chunk}.`);
    this.name = "RepeatedStreamingChunkError";
  }
}

type ServerSentEvent =
  | { type: "data"; data: unknown }
  | { type: "done" };

async function* readServerSentEvents(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
  idleTimeoutMs?: number,
): AsyncIterable<ServerSentEvent> {
  throwIfAborted(signal);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let trailingCR = false;
  const effectiveIdleMs = idleTimeoutMs ?? DEFAULT_STREAM_IDLE_TIMEOUT_MS;
  const cancelReader = () => {
    reader.cancel(signal?.reason).catch(() => undefined);
  };

  signal?.addEventListener("abort", cancelReader, { once: true });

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

      let text = decoder.decode(value, { stream: true });
      if (!text) continue;
      if (trailingCR && text.startsWith("\n")) text = text.slice(1);
      trailingCR = text.endsWith("\r");
      // SSE accepts CR, LF and CRLF, including CRLF split across reads.
      let scanFrom = Math.max(0, buffer.length - 1);
      buffer += text.replace(/\r\n?/g, "\n");
      let end: number;
      while ((end = buffer.indexOf("\n\n", scanFrom)) !== -1) {
        const chunk = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        scanFrom = 0;
        yield* parseServerSentEventChunk(chunk);
      }
    }

    if (buffer.trim().length > 0) {
      for (const event of parseServerSentEventChunk(buffer)) {
        yield event;
      }
    }
  } finally {
    signal?.removeEventListener("abort", cancelReader);
    cancelReader();
    reader.releaseLock();
  }
}

function* parseServerSentEventChunk(chunk: string): Iterable<ServerSentEvent> {
  const dataLines = chunk
    .split(/\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice("data:".length).trim());

  if (dataLines.length > 1) {
    // Standard SSE joins data fields with a newline. Some compatible servers
    // omit blank lines between independent JSON frames, handled below.
    try {
      const frame = JSON.parse(dataLines.join("\n"));
      yield { type: "data", data: frame };
      return;
    } catch {
      // Try the legacy one-frame-per-line form.
    }
  }
  for (const data of dataLines) {
    if (!data) {
      continue;
    }
    if (data === "[DONE]") {
      yield { type: "done" };
      continue;
    }
    let frame: unknown;
    try {
      frame = JSON.parse(data);
    } catch {
      throw new IncompleteStreamError("The provider sent an incomplete or invalid JSON stream event.");
    }
    yield { type: "data", data: frame };
  }
}

function readWithIdleTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  idleMs: number,
  signal?: AbortSignal,
): Promise<ReadableStreamReadResult<Uint8Array>> {
  return withIdleTimeout(() => reader.read(), idleMs, signal);
}

async function withIdleTimeout<T>(
  operation: () => Promise<T>,
  idleMs: number,
  signal?: AbortSignal,
  onIdleTimeout?: (error: StreamIdleTimeoutError) => void,
): Promise<T> {
  throwIfAborted(signal);
  let rejectWait!: (reason: Error) => void;
  const interrupted = new Promise<never>((_, reject) => { rejectWait = reject; });
  const onAbort = () => rejectWait(createAbortError(signal?.reason));
  signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    const error = new StreamIdleTimeoutError(idleMs);
    rejectWait(error);
    onIdleTimeout?.(error);
  }, idleMs);
  timer.unref?.();
  try {
    return await Promise.race([interrupted, operation()]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function resolveStreamIdleTimeout(provider: ProviderConfig, options?: ModelRuntimeOptions): number {
  if (typeof options?.streamTimeoutMs === "number" && options.streamTimeoutMs > 0) {
    return options.streamTimeoutMs;
  }
  const retry = provider.retry;
  if (retry && typeof retry.streamIdleTimeoutMs === "number" && retry.streamIdleTimeoutMs > 0) {
    return retry.streamIdleTimeoutMs;
  }
  return DEFAULT_STREAM_IDLE_TIMEOUT_MS;
}

function readOptionalPositiveEnvMs(name: string, multiplier: number): number | undefined {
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

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError(signal.reason);
  }
}

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) return reason;
  const message = typeof reason === "string" && reason ? reason : "Operation aborted.";
  return new DOMException(message, "AbortError");
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
