import { snapshotCanonicalModelRequest, ModelProviderError, } from "../../../model/index.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import { assertUsageModeAgreement, modelInvocationIdentityFromContext } from "./accountingModelInvokerPort.js";
const preparationIdSymbol = Symbol("pilotdeck.hostModelPreparationId");
const preparationCapabilitySymbol = Symbol("pilotdeck.hostModelPreparationCapability");
// Materialized canonical requests are immutable snapshots. Keep the host-only
// preparation association out-of-band so this adapter never mutates a request
// supplied by the caller or serialized across the module boundary.
const requestPreparationIds = new WeakMap();
export function readHostModelRequestPreparationId(request) {
    return requestPreparationIds.get(request);
}
function rememberRequestPreparationId(request, preparationId) {
    requestPreparationIds.set(request, preparationId);
    return request;
}
/** ModelInvokerPort consumer backed by a host-owned model module. */
export function createHostModelInvokerPort(callModule, options = {}) {
    const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
    const preparationIds = new WeakMap();
    let preparationSequence = 0;
    const nextPreparationId = () => `prepared-${uuid()}-${++preparationSequence}`;
    const supportsRemotePrepare = options.methods?.includes("prepare") === true;
    const supportsPullStream = options.methods?.includes("stream_next") === true;
    const supportsCloseStream = options.methods?.includes("close_stream") === true;
    const supportsQueryAccounting = options.methods?.includes("query_invocation_accounting") === true;
    const supportsMaterialize = options.methods?.includes("materialize_prepared_request") === true;
    const preparationContexts = new WeakMap();
    const remember = (prepared, preparationId, context) => {
        rememberPreparationId(prepared, preparationId, preparationIds);
        if (context) {
            const capability = {};
            preparationContexts.set(capability, { preparationId, context, provider: prepared.provider, model: prepared.model, usageMode: prepared.usageMode });
            Object.defineProperty(prepared, preparationCapabilitySymbol, { value: capability, enumerable: true });
        }
    };
    const requireBinding = (prepared, execution) => {
        const preparationId = readPreparationId(prepared, preparationIds);
        const capability = prepared[preparationCapabilitySymbol];
        const binding = capability ? preparationContexts.get(capability) : undefined;
        if (!binding || binding.preparationId !== preparationId || binding.provider !== prepared.provider
            || binding.model !== prepared.model || binding.usageMode !== prepared.usageMode
            || prepared.request.provider !== binding.provider || prepared.request.model !== binding.model) {
            throw invalidModelResponse("Prepared invocation does not match its original host capability.");
        }
        if (execution)
            for (const key of ["sessionId", "turnId", "runId", "operationId", "invocationId"]) {
                if (binding.context[key] !== undefined && execution[key] !== binding.context[key])
                    throw invalidModelResponse("Prepared invocation context does not match its original scope.");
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
            async queryInvocationAccounting(identity) {
                const response = await callModule({
                    runId: identity.runId,
                    operationId: identity.operationId,
                    requestId: `model-query-${uuid()}`,
                    module: "model",
                    payload: { operation: "query_invocation_accounting", identity },
                });
                assertModelResponse(response, "Model accounting query failed");
                const result = response.payload;
                if (result?.state === "unknown")
                    return { state: "unknown" };
                if (result?.state === "settled" && result.accounting && typeof result.accounting === "object") {
                    const accounting = result.accounting;
                    if (accounting.invocationId !== identity.invocationId || !Array.isArray(accounting.attempts)
                        || typeof accounting.knownCostUsd !== "number" || !Number.isFinite(accounting.knownCostUsd) || accounting.knownCostUsd < 0) {
                        throw invalidModelResponse("Model accounting query contains invalid accounting.");
                    }
                    return { state: "settled", accounting: structuredClone(accounting) };
                }
                throw invalidModelResponse("Model accounting query response is invalid.");
            },
        } : {}),
        async prepare({ request, context, usageModes }) {
            context = { ...context };
            const allowedModes = usageModes?.filter(mode => (mode === "snapshot" || mode === "delta")
                && (!options.preparedUsageModes || options.preparedUsageModes.includes(mode))) ?? [];
            const deadline = modelExecutionDeadline(context);
            try {
                const fallback = {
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
            }
            finally {
                deadline.dispose();
            }
        },
        ...(supportsMaterialize ? {
            async materializePreparedRequest(prepared, request, execution) {
                const binding = requireBinding(prepared);
                const { preparationId } = binding;
                if (request.provider !== binding.provider || request.model !== binding.model)
                    throw invalidModelResponse("Model materialization changed the prepared route.");
                let { context } = binding;
                if (execution) {
                    for (const key of ["sessionId", "turnId", "runId", "operationId"]) {
                        if (execution[key] !== undefined && context[key] !== undefined && execution[key] !== context[key]) {
                            throw invalidModelResponse("Model materialization context does not match its prepared scope.");
                        }
                    }
                    const signals = [context.abortSignal, execution.abortSignal].filter((signal) => signal !== undefined);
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
                    return rememberRequestPreparationId(snapshotCanonicalModelRequest(materialized), preparationId);
                }
                finally {
                    deadline.dispose();
                }
            },
        } : {}),
        ...(options.methods?.includes("settle_invocation") ? {
            async settleInvocation({ prepared, context }) {
                const { preparationId } = requireBinding(prepared, context);
                const response = await callModule({
                    runId: context.runId, operationId: context.operationId ?? context.turnId,
                    idempotencyKey: context.idempotencyKey,
                    requestId: `model-settle-${preparationId}`, module: "model",
                    payload: { operation: "settle_invocation", preparationId, context: serializeModelExecutionContext(context) },
                });
                assertModelResponse(response, "Model settlement failed");
                const accounting = response.payload?.accounting;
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
        async *stream({ prepared, context }) {
            const deadline = modelExecutionDeadline(context);
            context = { ...context, abortSignal: deadline.signal };
            try {
                let preparationId = readPreparationId(prepared, preparationIds);
                if (!preparationId) {
                    if (supportsRemotePrepare || prepared.usageMode)
                        throw invalidModelResponse("Model stream requires its original prepared capability.");
                    preparationId = nextPreparationId();
                    remember(prepared, preparationId, context);
                }
                const binding = requireBinding(prepared, context);
                const expectedUsageMode = binding.usageMode ?? options.usageMode;
                if (supportsPullStream) {
                    let done = false;
                    let primaryError;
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
                                const canonical = event;
                                if (expectedUsageMode && canonical.type === "usage") {
                                    assertUsageModeAgreement(expectedUsageMode, canonical.usageMode, canonical.attemptId);
                                }
                                if (!expectedUsageMode && canonical.type === "usage" && canonical.usageMode !== undefined)
                                    throw invalidModelResponse("Producer emitted an unnegotiated usage mode.");
                                yield canonical;
                            }
                            done = response.payload.done;
                        }
                    }
                    catch (error) {
                        primaryError = error;
                        hasPrimaryError = true;
                        logLoopCatch("model:host-stream", error, "error", { preparationId });
                        throw error;
                    }
                    finally {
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
                            }
                            catch (error) {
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
                    const canonical = event;
                    if (expectedUsageMode && canonical.type === "usage") {
                        assertUsageModeAgreement(expectedUsageMode, canonical.usageMode, canonical.attemptId);
                    }
                    if (!expectedUsageMode && canonical.type === "usage" && canonical.usageMode !== undefined)
                        throw invalidModelResponse("Producer emitted an unnegotiated usage mode.");
                    yield canonical;
                }
            }
            finally {
                deadline.dispose();
            }
        },
    };
}
function assertModelResponse(response, fallback) {
    if (response.ok)
        return;
    throw moduleFailure(response, fallback);
}
function invalidModelResponse(message) {
    return Object.assign(new Error(message), { code: "INVALID_MODEL_RESPONSE" });
}
function rememberPreparationId(prepared, preparationId, preparationIds) {
    preparationIds.set(prepared, preparationId);
    // AgentLoop may replace a prepared invocation with an object spread after
    // applying token caps. Enumerable symbols survive that local copy but are
    // not serialized into a host module payload.
    Object.defineProperty(prepared, preparationIdSymbol, {
        value: preparationId,
        enumerable: true,
    });
}
function readPreparationId(prepared, preparationIds) {
    return prepared[preparationIdSymbol]
        ?? preparationIds.get(prepared);
}
function readPreparedInvocation(response, fallback) {
    if (!response.ok)
        throw moduleFailure(response, "Model prepare failed");
    const projection = response.payload?.prepared;
    if (!projection || typeof projection !== "object") {
        const failure = new Error("Model prepare response must contain a prepared invocation.");
        failure.code = "INVALID_MODEL_PREPARATION";
        throw failure;
    }
    const value = projection;
    if (value.usageMode !== undefined && value.usageMode !== "snapshot" && value.usageMode !== "delta") {
        throw invalidModelResponse("Model prepare response contains an invalid usage mode.");
    }
    if (typeof value.provider !== "string" || typeof value.model !== "string" || !value.request || typeof value.request !== "object") {
        const failure = new Error("Model prepare response contains an invalid prepared invocation.");
        failure.code = "INVALID_MODEL_PREPARATION";
        throw failure;
    }
    return {
        request: snapshotCanonicalModelRequest(value.request),
        provider: value.provider,
        model: value.model,
        ...(value.usageMode ? { usageMode: value.usageMode } : {}),
        ...(positiveInteger(value.maxContextTokens) ? { maxContextTokens: positiveInteger(value.maxContextTokens) } : {}),
        ...(positiveInteger(value.maxOutputTokens) ? { maxOutputTokens: positiveInteger(value.maxOutputTokens) } : {}),
    };
}
function moduleFailure(response, fallback) {
    const canonical = response.error?.canonical;
    if (isCanonicalModelError(canonical)) {
        return new ModelProviderError(canonical);
    }
    const failure = new Error(String(response.error?.message ?? response.code ?? fallback));
    failure.code = response.code;
    if (typeof response.error?.retryable === "boolean")
        failure.retryable = response.error.retryable;
    if (typeof response.error?.retryAfterMs === "number")
        failure.retryAfterMs = response.error.retryAfterMs;
    return failure;
}
function isCanonicalModelError(value) {
    return !!value
        && typeof value === "object"
        && typeof value.code === "string"
        && typeof value.message === "string";
}
function positiveInteger(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
function serializeModelExecutionContext(context) {
    // Audit sinks are host-local capabilities. Never attempt to clone or send
    // them through a sidecar module payload; the sidecar host owns its sink.
    const { abortSignal: _abortSignal, invocationLogSink: _invocationLogSink, ...serializable } = context;
    return serializable;
}
