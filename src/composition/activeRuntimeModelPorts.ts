/** Bind the public model callback to the already selected project generation. */
import type { ModelRuntime } from "../model/ModelRuntime.js";
import type { CanonicalMessage, CanonicalModelEvent, CanonicalModelRequest, ModelConfig } from "../model/protocol/canonical.js";
import { ModelRequestError } from "../model/protocol/errors.js";
import { validateModelRequest } from "../model/request/validateModelRequest.js";
import type { ModelCatalogListResult } from "../gateway/protocol/types.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../agent/modules/protocol.js";
import type { PublicHostPrincipal } from "./nativeHostCapabilityProvider.js";
import { logCaughtError } from "./catchLogging.js";
import { snapshotCanonicalModelRequest } from "../model/index.js";

export type PublicModelAdmission = Readonly<{
  projectRoot: string;
  profileId: string;
  requestId: string;
  operation: "model_prepare" | "model_stream";
  principal: Pick<PublicHostPrincipal, "pilotDeckUserId" | "tenantId" | "actorUserId" | "agentId">;
  signal?: AbortSignal;
}>;

export type PublicModelOperationScope = Readonly<{
  execution: ModelExecutionContext;
  modelPort: ModelInvokerPort;
}>;

export type WithPublicModelOperation = <T>(
  input: PublicModelAdmission,
  run: (scope: PublicModelOperationScope) => Promise<T>,
) => Promise<T>;

type Input = {
  requestId?: unknown;
  modelId?: unknown;
  request?: unknown;
  budget?: unknown;
  signal?: AbortSignal;
  principal?: PublicHostPrincipal;
  profileId?: string;
};

/** A single-consumer body whose return interrupts a pending next before awaiting cleanup. */
function lazyPublicModelBody(
  run: (signal: AbortSignal, emit: (event: CanonicalModelEvent) => Promise<boolean>, cancel: () => void) => Promise<void>,
  parent?: AbortSignal,
  correlation: Readonly<Record<string, string>> = {},
): AsyncIterableIterator<CanonicalModelEvent> {
  const controller = new AbortController();
  const signal = parent ? AbortSignal.any([parent, controller.signal]) : controller.signal;
  let stopped = false, ended = false;
  let pending: Promise<void> | undefined;
  let event: CanonicalModelEvent | undefined;
  let consumed: (() => void) | undefined;
  let changed: (() => void) | undefined;
  let tail = Promise.resolve();
  const wake = () => { changed?.(); changed = undefined; };
  const start = () => {
    signal.addEventListener("abort", stop, { once: true });
    pending ??= (async () => {
      try {
        await run(signal, async value => {
          if (stopped) return false;
          event = value;
          const acknowledgement = new Promise<void>(resolve => { consumed = resolve; });
          wake();
          await acknowledgement;
          return !stopped;
        }, stop);
      } finally { ended = true; signal.removeEventListener("abort", stop); wake(); }
    })();
    void pending.catch(error => logCaughtError("host.publicModel.body", error, signal.aborted ? "debug" : "warn", correlation));
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    controller.abort();
    event = undefined;
    consumed?.(); consumed = undefined;
    wake();
  };
  return {
    [Symbol.asyncIterator]() { return this; },
    next() {
      const next = tail.then(async (): Promise<IteratorResult<CanonicalModelEvent>> => {
        consumed?.(); consumed = undefined;
        if (!stopped) signal.throwIfAborted();
        if (!stopped) start();
        while (!event && !ended && pending) await new Promise<void>(resolve => { changed = resolve; });
        if (event && !stopped) { const value = event; event = undefined; return { done: false, value }; }
        await pending;
        return { done: true, value: undefined };
      });
      tail = next.then(() => undefined, error => { logCaughtError("host.publicModel.next", error, signal.aborted ? "debug" : "warn", correlation); });
      return next;
    },
    async return() { stop(); signal.removeEventListener("abort", stop); await pending; return { done: true, value: undefined }; },
    async throw(error) {
      stop(); signal.removeEventListener("abort", stop);
      try { await pending; }
      catch (cleanupError) {
        logCaughtError("host.publicModel.throwCleanup", cleanupError, "warn", correlation);
        if (cleanupError !== error) throw new AggregateError([error, cleanupError], "Public model body and cleanup failed.", { cause: error });
      }
      throw error;
    },
  };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ModelRequestError("invalid_request", "request must be an object");
  }
  return value as Record<string, unknown>;
}

function positive(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new ModelRequestError("invalid_budget", `${field} must be a positive integer`);
  }
  return Number(value);
}

const CANONICAL_CONTENT_TYPES = new Set([
  "text",
  "thinking",
  "image",
  "pdf",
  "audio",
  "tool_call",
  "tool_result",
  "tool_result_reference",
  "media_reference",
]);

/**
 * Validate the public model boundary before the request reaches a provider.
 *
 * The internal request builders intentionally tolerate incomplete historical
 * messages, but a public model call must not silently turn a malformed user
 * message into an empty provider `messages` array.  Keep this check at the
 * public Port so internal replay/compatibility paths retain their behaviour.
 */
function validatePublicMessages(value: unknown): asserts value is CanonicalMessage[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ModelRequestError("invalid_request", "messages must be a non-empty array");
  }
  for (const [messageIndex, rawMessage] of value.entries()) {
    if (!rawMessage || typeof rawMessage !== "object" || Array.isArray(rawMessage)) {
      throw new ModelRequestError("invalid_request", `messages[${messageIndex}] must be an object`);
    }
    const message = rawMessage as Record<string, unknown>;
    if (message.role !== "user" && message.role !== "assistant") {
      throw new ModelRequestError("invalid_request", `messages[${messageIndex}].role must be user or assistant`);
    }
    const content = message.content;
    if (!Array.isArray(content) || content.length === 0) {
      throw new ModelRequestError(
        "invalid_request",
        `messages[${messageIndex}].content must be a non-empty canonical block array`,
      );
    }
    for (const [blockIndex, rawBlock] of content.entries()) {
      if (!rawBlock || typeof rawBlock !== "object" || Array.isArray(rawBlock)
        || typeof (rawBlock as Record<string, unknown>).type !== "string"
        || !CANONICAL_CONTENT_TYPES.has((rawBlock as Record<string, unknown>).type as string)) {
        throw new ModelRequestError(
          "invalid_request",
          `messages[${messageIndex}].content[${blockIndex}] must be a canonical content block`,
        );
      }
    }
  }
}

/** No alias or provider inference: selection must be a single available catalog entry. */
export function createActiveRuntimeModelPorts(runtime: {
  config: ModelConfig;
  model: ModelRuntime;
  catalog: () => Promise<ModelCatalogListResult>;
  withLease?: <T>(signal: AbortSignal | undefined, run: (signal: AbortSignal) => Promise<T>) => Promise<T>;
  publicModel?: {
    projectRoot: string;
    operation: (timeoutMs?: number) => WithPublicModelOperation;
    stream: (scope: PublicModelOperationScope, request: CanonicalModelRequest, timeoutMs?: number) => AsyncIterable<CanonicalModelEvent>;
    prepare: (scope: PublicModelOperationScope, request: CanonicalModelRequest) => Promise<void>;
  };
}) {
  const withLease = runtime.withLease ?? (async (_signal, run) => run(_signal ?? new AbortController().signal));
  async function prepare(input: Input) {
    const request = object(input.request);
    const budget = input.budget === undefined ? {} : object(input.budget);
    const requested = input.modelId ?? request.model;
    if (typeof requested !== "string" || !requested.trim()) {
      throw new ModelRequestError("invalid_request", "modelId is required");
    }
    if (typeof input.requestId !== "string" || !input.requestId.trim()) {
      throw new ModelRequestError("invalid_request", "requestId is required");
    }
    const catalog = await runtime.catalog();
    const matches = catalog.items.filter(item => item.id === requested && item.available);
    if (matches.length !== 1) {
      throw new ModelRequestError(matches.length ? "model_id_ambiguous" : "model_not_available",
        `Selected model ${requested} is not a single available catalog entry`);
    }
    const selected = matches[0]!;
    if (request.model !== undefined && request.model !== selected.model && request.model !== selected.id) {
      throw new ModelRequestError("model_selection_mismatch", "request model differs from selected model");
    }
    if (request.provider !== undefined && request.provider !== selected.provider) {
      throw new ModelRequestError("model_selection_mismatch", "provider differs from selected model");
    }
    const maxOutputTokens = positive(budget.maxOutputTokens, "maxOutputTokens");
    const timeoutMs = positive(budget.timeoutMs, "timeoutMs");
    const maxInputTokens = positive(budget.maxInputTokens, "maxInputTokens");
    if (maxInputTokens !== undefined) {
      throw new ModelRequestError("unsupported_budget", "maxInputTokens needs measured prompt tokens");
    }
    const cap = runtime.model.getCapabilities(selected.provider, selected.model);
    const output = maxOutputTokens ?? (typeof request.maxOutputTokens === "number" ? request.maxOutputTokens : undefined);
    if (output !== undefined && (!Number.isSafeInteger(output) || output <= 0 || output > cap.maxOutputTokens)) {
      throw new ModelRequestError("invalid_budget", "maxOutputTokens exceeds selected model limit");
    }
    if (typeof request.maxOutputTokens === "number" && maxOutputTokens !== undefined && request.maxOutputTokens > maxOutputTokens) {
      throw new ModelRequestError("invalid_budget", "request maxOutputTokens exceeds budget");
    }
    const canonical = {
      ...request,
      provider: selected.provider,
      model: selected.model,
      ...(output !== undefined ? { maxOutputTokens: output } : {}),
    } as CanonicalModelRequest;
    validatePublicMessages(canonical.messages);
    validateModelRequest(canonical, runtime.config);
    return {
      requestId: input.requestId,
      selection: { requestedModelId: requested, selectedModelId: selected.model, providerId: selected.provider },
      request: snapshotCanonicalModelRequest(canonical),
      timeoutMs,
    };
  }
  return {
    prepare: async (input: Input) => {
      const prepared = await withLease(input.signal, async signal => {
        if (!runtime.publicModel) return prepare(input);
        const admission = publicAdmission(input, runtime.publicModel.projectRoot, "model_prepare", signal);
        return runtime.publicModel.operation()(admission, async scope => {
          const validated = await prepare(input);
          await runtime.publicModel!.prepare(scope, validated.request);
          return validated;
        });
      });
      const { timeoutMs: _timeoutMs, ...body } = prepared;
      return body;
    },
    stream: async (input: Input) => {
      const prepared = await withLease(input.signal, () => prepare(input));
      const publicModel = runtime.publicModel;
      const admission = publicModel ? publicAdmission(input, publicModel.projectRoot, "model_stream",
        input.signal ?? new AbortController().signal) : undefined;
      const body = publicModel ? lazyPublicModelBody(async (signal, emit, cancel) => {
        await withLease(signal, async leasedSignal => {
          leasedSignal.addEventListener("abort", cancel, { once: true });
          try {
            leasedSignal.throwIfAborted();
            await publicModel.operation(prepared.timeoutMs)({ ...admission!, signal: leasedSignal }, async scope => {
              for await (const event of publicModel.stream(scope, { ...prepared.request, stream: true }, prepared.timeoutMs)) {
                if (!await emit(event)) break;
              }
            });
          } finally { leasedSignal.removeEventListener("abort", cancel); }
        });
      }, input.signal, { requestId: prepared.requestId, profileId: admission!.profileId }) : runtime.model.stream({ ...prepared.request, stream: true },
        { signal: input.signal, ...(prepared.timeoutMs ? { streamTimeoutMs: prepared.timeoutMs } : {}) });
      return {
        status: 200,
        headers: {
          "content-type": "application/x-ndjson",
          "x-pilotdeck-model-id": prepared.selection.selectedModelId,
          "x-pilotdeck-provider-id": prepared.selection.providerId,
        },
        body,
      };
    },
  };
}

function publicAdmission(input: Input, projectRoot: string, operation: PublicModelAdmission["operation"], signal: AbortSignal): PublicModelAdmission {
  if (typeof input.requestId !== "string" || !input.requestId.trim()) throw new ModelRequestError("invalid_request", "requestId is required");
  if (!input.principal || !input.profileId) {
    throw new ModelRequestError("public_model_scope_required", "Public model operation requires its host profile, request and principal.");
  }
  const { pilotDeckUserId, tenantId, actorUserId, agentId } = input.principal;
  return { projectRoot, profileId: input.profileId, requestId: input.requestId, operation, signal,
    principal: { pilotDeckUserId, tenantId, actorUserId, ...(agentId !== undefined ? { agentId } : {}) } };
}
