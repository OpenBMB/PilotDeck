import {
  snapshotCanonicalModelRequest,
  ModelProviderError,
  type CanonicalModelEvent,
  type CanonicalModelError,
  type CanonicalModelRequest,
} from "../../../model/index.js";
import type {
  HostModelModuleMethod,
  ModelExecutionContext,
  ModelInvokerPort,
  ModuleCallRequest,
  ModuleResponse,
  PreparedModelInvocation,
} from "../protocol.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import type { ModelInvocationIdentity, ModelInvocationSettlementPort } from "../../../model/protocol/accounting.js";
import { assertUsageModeAgreement, modelInvocationIdentityFromContext } from "./accountingModelInvokerPort.js";
import type { CanonicalUsageMode } from "../../../model/protocol/canonical.js";

type ModelModuleCall = Omit<ModuleCallRequest, "kind" | "messageId" | "method"> & {
  idempotencyKey?: string;
  recordFailure?: boolean;
  abortSignal?: AbortSignal;
};

export type HostModelModuleClient = (request: ModelModuleCall) => Promise<ModuleResponse>;

export type HostModelInvokerPortOptions = {
  consumeAccounting?: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  settlementPort?: ModelInvocationSettlementPort;
  usageMode?: CanonicalUsageMode;
  preparedUsageModes?: readonly CanonicalUsageMode[];
  uuid?: () => string;
  /** A host must explicitly advertise prepare before the consumer calls it remotely. */
  methods?: readonly HostModelModuleMethod[];
  /** Receives an optional host-owned metadata snapshot returned with prepare. */
  onPreparedMetadata?: (metadata: unknown, prepared: PreparedModelInvocation) => void;
};

export type HostModelInvokerPort = ModelInvokerPort & Readonly<{
  /**
   * Materialize an already prepared invocation through the host routing
   * capability. The preparation id is transport-local and never reveals the
   * host's opaque routing state to the sidecar.
   */
  materializePreparedRequest?: (
    prepared: PreparedModelInvocation,
    request: CanonicalModelRequest,
    context?: ModelExecutionContext,
  ) => Promise<CanonicalModelRequest>;
}>;

const preparationIdSymbol = Symbol("pilotdeck.hostModelPreparationId");
const preparationCapabilitySymbol = Symbol("pilotdeck.hostModelPreparationCapability");

type PreparedInvocationWithIdentity = PreparedModelInvocation & {
  [preparationIdSymbol]?: string;
  [preparationCapabilitySymbol]?: object;
};

// Materialized canonical requests are immutable snapshots. Keep the host-only
// preparation association out-of-band so this adapter never mutates a request
// supplied by the caller or serialized across the module boundary.
const requestPreparationIds = new WeakMap<CanonicalModelRequest, string>();

export function readHostModelRequestPreparationId(request: CanonicalModelRequest): string | undefined {
  return requestPreparationIds.get(request);
}

function rememberRequestPreparationId(request: CanonicalModelRequest, preparationId: string): CanonicalModelRequest {
  requestPreparationIds.set(request, preparationId);
  return request;
}

/** ModelInvokerPort consumer backed by a host-owned model module. */
export function createHostModelInvokerPort(
  callModule: HostModelModuleClient,
  options: HostModelInvokerPortOptions = {},
): HostModelInvokerPort {
  const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
  const preparationIds = new WeakMap<PreparedModelInvocation, string>();
  let preparationSequence = 0;
  const nextPreparationId = (): string => `prepared-${uuid()}-${++preparationSequence}`;
  const supportsRemotePrepare = options.methods?.includes("prepare") === true;
  const supportsPullStream = options.methods?.includes("stream_next") === true;
  const supportsCloseStream = options.methods?.includes("close_stream") === true;
  const supportsQueryAccounting = options.methods?.includes("query_invocation_accounting") === true;
  const supportsMaterialize = options.methods?.includes("materialize_prepared_request") === true;
  const preparationContexts = new WeakMap<object, { preparationId: string; context: ModelExecutionContext; provider: string; model: string; usageMode?: CanonicalUsageMode }>();
  const remember = (prepared: PreparedModelInvocation, preparationId: string, context?: ModelExecutionContext): void => {
    rememberPreparationId(prepared, preparationId, preparationIds);
    if (context) {
      const capability = {};
      preparationContexts.set(capability, { preparationId, context, provider: prepared.provider, model: prepared.model, usageMode: prepared.usageMode });
      Object.defineProperty(prepared, preparationCapabilitySymbol, { value: capability, enumerable: true });
    }
  };
  const requireBinding = (prepared: PreparedModelInvocation, execution?: ModelExecutionContext) => {
    const preparationId = readPreparationId(prepared, preparationIds);
    const capability = (prepared as PreparedInvocationWithIdentity)[preparationCapabilitySymbol];
    const binding = capability ? preparationContexts.get(capability) : undefined;
    if (!binding || binding.preparationId !== preparationId || binding.provider !== prepared.provider
      || binding.model !== prepared.model || binding.usageMode !== prepared.usageMode
      || prepared.request.provider !== binding.provider || prepared.request.model !== binding.model) {
      throw invalidModelResponse("Prepared invocation does not match its original host capability.");
    }
    if (execution) for (const key of ["sessionId", "turnId", "runId", "operationId", "invocationId"] as const) {
      if (binding.context[key] !== undefined && execution[key] !== binding.context[key]) throw invalidModelResponse("Prepared invocation context does not match its original scope.");
    }
    return binding;
  };
  return {
    ...(options.usageMode ? { usageMode: options.usageMode } : {}),
    ...(options.preparedUsageModes ? { preparedUsageModes: options.preparedUsageModes } : {}),
    ...(typeof options.consumeAccounting === "function"
      ? { consumeAccounting: options.consumeAccounting.bind(options) } : {}),
    ...(options.settlementPort ? {
      queryInvocationAccounting: options.settlementPort.query.bind(options.settlementPort),
    } : supportsQueryAccounting ? {
      async queryInvocationAccounting(identity: ModelInvocationIdentity) {
        const response = await callModule({
          runId: identity.runId,
          operationId: identity.operationId,
          requestId: `model-query-${uuid()}`,
          module: "model",
          payload: { operation: "query_invocation_accounting", identity },
        });
        assertModelResponse(response, "Model accounting query failed");
        const result = response.payload as { state?: unknown; accounting?: unknown } | undefined;
        if (result?.state === "unknown") return { state: "unknown" as const };
        if (result?.state === "settled" && result.accounting && typeof result.accounting === "object") {
          const accounting = result.accounting as import("../../../model/protocol/accounting.js").ModelInvocationAccounting;
          if (accounting.invocationId !== identity.invocationId || !Array.isArray(accounting.attempts)
            || typeof accounting.knownCostUsd !== "number" || !Number.isFinite(accounting.knownCostUsd) || accounting.knownCostUsd < 0) {
            throw invalidModelResponse("Model accounting query contains invalid accounting.");
          }
          return { state: "settled" as const, accounting: structuredClone(accounting) };
        }
        throw invalidModelResponse("Model accounting query response is invalid.");
      },
    } : {}),
    async prepare({ request, context, usageModes }): Promise<PreparedModelInvocation> {
      context = { ...context };
      const allowedModes = usageModes?.filter(mode => (mode === "snapshot" || mode === "delta")
        && (!options.preparedUsageModes || options.preparedUsageModes.includes(mode))) ?? [];
      const deadline = modelExecutionDeadline(context);
      try {
        const fallback: PreparedModelInvocation = {
          request: snapshotCanonicalModelRequest(request),
          provider: request.provider,
          model: request.model,
        };
        const preparationId = nextPreparationId();
        if (!supportsRemotePrepare) {
          remember(fallback, preparationId, context);
          return fallback;
        }
        const response = await callModule({
          runId: context.runId,
          operationId: context.operationId ?? context.turnId,
          idempotencyKey: context.idempotencyKey,
          requestId: `model-prepare-${uuid()}`,
          module: "model",
          abortSignal: deadline.signal,
          payload: {
            operation: "prepare",
            request: fallback.request,
            preparationId,
            ...(allowedModes.length ? { usageModes: allowedModes } : {}),
            context: serializeModelExecutionContext(context),
          },
        });
        deadline.signal?.throwIfAborted();
        const prepared = readPreparedInvocation(response, fallback);
        if (prepared.usageMode && ((!allowedModes.includes(prepared.usageMode) && prepared.usageMode !== options.usageMode) || (options.usageMode && options.usageMode !== prepared.usageMode))) {
          throw invalidModelResponse("Prepared invocation selected an unnegotiated usage mode.");
        }
        options.onPreparedMetadata?.(response.payload?.metadata, prepared);
        remember(prepared, preparationId, context);
        return prepared;
      } finally { deadline.dispose(); }
    },
    ...(supportsMaterialize ? {
      async materializePreparedRequest(
        prepared: PreparedModelInvocation,
        request: CanonicalModelRequest,
        execution?: ModelExecutionContext,
      ): Promise<CanonicalModelRequest> {
        const binding = requireBinding(prepared);
        const { preparationId } = binding;
        if (request.provider !== binding.provider || request.model !== binding.model) throw invalidModelResponse("Model materialization changed the prepared route.");
        let { context } = binding;
        if (execution) {
          for (const key of ["sessionId", "turnId", "runId", "operationId"] as const) {
            if (execution[key] !== undefined && context[key] !== undefined && execution[key] !== context[key]) {
              throw invalidModelResponse("Model materialization context does not match its prepared scope.");
            }
          }
          const signals = [context.abortSignal, execution.abortSignal].filter((signal): signal is AbortSignal => signal !== undefined);
          const originalDeadline = context.operationDeadline;
          const executionDeadline = execution.operationDeadline;
          if (executionDeadline && !Number.isFinite(Date.parse(executionDeadline))) {
            throw Object.assign(new Error("Model operation deadline is invalid."), { code: "INVALID_DEADLINE" });
          }
          context = {
            ...context,
            abortSignal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
            operationDeadline: originalDeadline && executionDeadline
              ? Date.parse(originalDeadline) <= Date.parse(executionDeadline) ? originalDeadline : executionDeadline
              : originalDeadline ?? executionDeadline,
          };
        }
        const deadline = modelExecutionDeadline(context);
        try {
          const response = await callModule({
            runId: context.runId,
            operationId: context.operationId ?? context.turnId,
            idempotencyKey: context.idempotencyKey,
            requestId: `model-materialize-${uuid()}`,
            module: "model",
            abortSignal: deadline.signal,
            payload: {
              operation: "materialize_prepared_request",
              preparationId,
              request: snapshotCanonicalModelRequest(request),
              context: serializeModelExecutionContext(context),
            },
          });
          deadline.signal?.throwIfAborted();
          assertModelResponse(response, "Model request materialization failed");
          const materialized = response.payload?.request;
          if (!materialized || typeof materialized !== "object") {
            throw invalidModelResponse("Model materialization response must contain a canonical request.");
          }
          return rememberRequestPreparationId(
            snapshotCanonicalModelRequest(materialized as CanonicalModelRequest),
            preparationId,
          );
        } finally { deadline.dispose(); }
      },
    } : {}),
    ...(options.methods?.includes("settle_invocation") ? {
      async settleInvocation({ prepared, context }: { prepared: PreparedModelInvocation; context: ModelExecutionContext }) {
        const { preparationId } = requireBinding(prepared, context);
        const response = await callModule({
          runId: context.runId, operationId: context.operationId ?? context.turnId,
          idempotencyKey: context.idempotencyKey,
          requestId: `model-settle-${preparationId}`, module: "model",
          payload: { operation: "settle_invocation", preparationId, context: serializeModelExecutionContext(context) },
        });
        assertModelResponse(response, "Model settlement failed");
        const accounting = response.payload?.accounting as import("../protocol.js").ModelInvocationAccounting | undefined;
        if (!accounting || typeof accounting.invocationId !== "string" || !Array.isArray(accounting.attempts)
          || !Number.isFinite(accounting.knownCostUsd) || accounting.knownCostUsd < 0) {
          throw invalidModelResponse("Model settlement response must contain invocation accounting.");
        }
        const result = structuredClone(accounting);
        if (options.settlementPort) {
          await options.settlementPort.record(modelInvocationIdentityFromContext(context), result);
        }
        return result;
      },
    } : {}),
    async *stream({ prepared, context }): AsyncIterable<CanonicalModelEvent> {
      const deadline = modelExecutionDeadline(context);
      context = { ...context, abortSignal: deadline.signal };
      try {
        let preparationId = readPreparationId(prepared, preparationIds);
        if (!preparationId) {
          if (supportsRemotePrepare || prepared.usageMode) throw invalidModelResponse("Model stream requires its original prepared capability.");
          preparationId = nextPreparationId();
          remember(prepared, preparationId, context);
        }
        const binding = requireBinding(prepared, context);
        const expectedUsageMode = binding.usageMode ?? options.usageMode;
        if (supportsPullStream) {
          let done = false;
          let primaryError: unknown;
          let hasPrimaryError = false;
          try {
            while (!done) {
              deadline.signal?.throwIfAborted();
              const response = await callModule({
                runId: context.runId,
                operationId: context.operationId ?? context.turnId,
                idempotencyKey: context.idempotencyKey,
                requestId: `model-stream-next-${uuid()}`,
                module: "model",
                abortSignal: context.abortSignal,
                payload: {
                  operation: "stream_next",
                  request: snapshotCanonicalModelRequest(prepared.request),
                  preparationId,
                  context: serializeModelExecutionContext(context),
                },
              });
              deadline.signal?.throwIfAborted();
              assertModelResponse(response, "Model stream failed");
              const events = response.payload?.events;
              if (!Array.isArray(events) || typeof response.payload?.done !== "boolean") {
                throw invalidModelResponse("Model stream_next response must contain events and done.");
              }
              for (const event of events) {
                const canonical = event as CanonicalModelEvent;
                if (expectedUsageMode && canonical.type === "usage") {
                  assertUsageModeAgreement(expectedUsageMode, canonical.usageMode, canonical.attemptId);
                }
                if (!expectedUsageMode && canonical.type === "usage" && canonical.usageMode !== undefined) throw invalidModelResponse("Producer emitted an unnegotiated usage mode.");
                yield canonical;
              }
              done = response.payload.done;
            }
          } catch (error) {
            primaryError = error;
            hasPrimaryError = true;
            logLoopCatch("model:host-stream", error, "error", { preparationId });
            throw error;
          } finally {
            if (!done && supportsCloseStream) {
              try {
                const response = await callModule({
                  runId: context.runId,
                  operationId: context.operationId ?? context.turnId,
                  idempotencyKey: context.idempotencyKey,
                  requestId: `model-close-stream-${uuid()}`,
                  module: "model",
                  recordFailure: false,
                  payload: { operation: "close_stream", preparationId, context: serializeModelExecutionContext(context) },
                });
                assertModelResponse(response, "Model stream close failed");
                if (response.payload?.closed !== true) {
                  throw invalidModelResponse("Model close_stream response must confirm closed.");
                }
              } catch (error) {
                logLoopCatch("model:host-stream-cleanup", error, "warn", { preparationId });
                if (hasPrimaryError) {
                  throw new AggregateError([primaryError, error], "Model stream and cleanup failed.", { cause: primaryError });
                }
                throw error;
              }
            }
          }
          return;
        }
        const response = await callModule({
          runId: context.runId,
          operationId: context.operationId ?? context.turnId,
          idempotencyKey: context.idempotencyKey,
          requestId: `model-${uuid()}`,
          module: "model",
          abortSignal: context.abortSignal,
          payload: {
            operation: "stream",
            request: prepared.request,
            preparationId,
            context: serializeModelExecutionContext(context),
          },
        });
        deadline.signal?.throwIfAborted();
        assertModelResponse(response, "Model module failed");
        const events = response.payload?.events;
        if (!Array.isArray(events)) {
          throw invalidModelResponse("Model module response must contain canonical events.");
        }
        for (const event of events) {
          const canonical = event as CanonicalModelEvent;
          if (expectedUsageMode && canonical.type === "usage") {
            assertUsageModeAgreement(expectedUsageMode, canonical.usageMode, canonical.attemptId);
          }
          if (!expectedUsageMode && canonical.type === "usage" && canonical.usageMode !== undefined) throw invalidModelResponse("Producer emitted an unnegotiated usage mode.");
          yield canonical;
        }
      } finally { deadline.dispose(); }
    },
  };
}

function assertModelResponse(response: ModuleResponse, fallback: string): void {
  if (response.ok) return;
  throw moduleFailure(response, fallback);
}

function invalidModelResponse(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: "INVALID_MODEL_RESPONSE" });
}

function rememberPreparationId(
  prepared: PreparedModelInvocation,
  preparationId: string,
  preparationIds: WeakMap<PreparedModelInvocation, string>,
): void {
  preparationIds.set(prepared, preparationId);
  // AgentLoop may replace a prepared invocation with an object spread after
  // applying token caps. Enumerable symbols survive that local copy but are
  // not serialized into a host module payload.
  Object.defineProperty(prepared, preparationIdSymbol, {
    value: preparationId,
    enumerable: true,
  });
}

function readPreparationId(
  prepared: PreparedModelInvocation,
  preparationIds: WeakMap<PreparedModelInvocation, string>,
): string | undefined {
  return (prepared as PreparedInvocationWithIdentity)[preparationIdSymbol]
    ?? preparationIds.get(prepared);
}

function readPreparedInvocation(
  response: ModuleResponse,
  fallback: PreparedModelInvocation,
): PreparedModelInvocation {
  if (!response.ok) throw moduleFailure(response, "Model prepare failed");
  const projection = response.payload?.prepared;
  if (!projection || typeof projection !== "object") {
    const failure = new Error("Model prepare response must contain a prepared invocation.") as Error & { code?: string };
    failure.code = "INVALID_MODEL_PREPARATION";
    throw failure;
  }
  const value = projection as Record<string, unknown>;
  if (value.usageMode !== undefined && value.usageMode !== "snapshot" && value.usageMode !== "delta") {
    throw invalidModelResponse("Model prepare response contains an invalid usage mode.");
  }
  if (typeof value.provider !== "string" || typeof value.model !== "string" || !value.request || typeof value.request !== "object") {
    const failure = new Error("Model prepare response contains an invalid prepared invocation.") as Error & { code?: string };
    failure.code = "INVALID_MODEL_PREPARATION";
    throw failure;
  }
  return {
    request: snapshotCanonicalModelRequest(value.request as CanonicalModelRequest),
    provider: value.provider,
    model: value.model,
    ...(value.usageMode ? { usageMode: value.usageMode } : {}),
    ...(positiveInteger(value.maxContextTokens) ? { maxContextTokens: positiveInteger(value.maxContextTokens) } : {}),
    ...(positiveInteger(value.maxOutputTokens) ? { maxOutputTokens: positiveInteger(value.maxOutputTokens) } : {}),
  };
}

function moduleFailure(response: ModuleResponse, fallback: string): Error & { code?: string; retryable?: boolean; retryAfterMs?: number } {
  const canonical = response.error?.canonical;
  if (isCanonicalModelError(canonical)) {
    return new ModelProviderError(canonical) as Error & { code?: string; retryable?: boolean; retryAfterMs?: number };
  }
  const failure = new Error(
    String(response.error?.message ?? response.code ?? fallback),
  ) as Error & { code?: string; retryable?: boolean; retryAfterMs?: number };
  failure.code = response.code;
  if (typeof response.error?.retryable === "boolean") failure.retryable = response.error.retryable;
  if (typeof response.error?.retryAfterMs === "number") failure.retryAfterMs = response.error.retryAfterMs;
  return failure;
}

function isCanonicalModelError(value: unknown): value is CanonicalModelError {
  return !!value
    && typeof value === "object"
    && typeof (value as { code?: unknown }).code === "string"
    && typeof (value as { message?: unknown }).message === "string";
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function serializeModelExecutionContext(context: ModelExecutionContext): Record<string, unknown> {
  // Audit sinks are host-local capabilities. Never attempt to clone or send
  // them through a sidecar module payload; the sidecar host owns its sink.
  const {
    abortSignal: _abortSignal,
    invocationLogSink: _invocationLogSink,
    ...serializable
  } = context;
  return serializable;
}
