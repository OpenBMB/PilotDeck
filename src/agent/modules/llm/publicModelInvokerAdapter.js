import { snapshotCanonicalModelRequest } from "../../../model/protocol/clone.js";
import { ModelRequestError } from "../../../model/protocol/errors.js";
import { invocationAccounting } from "../../../model/protocol/accounting.js";
import { copySupportedUsageModes, NATIVE_SUPPORTED_USAGE_MODES } from "../../../model/streaming/usageMode.js";
import { sameModelInvocationAccounting } from "../../../session/events/ModelInvocationSettlement.js";
import { modelInvocationIdentityFromContext } from "./accountingModelInvokerPort.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
export function createPublicModelInvokerPort(model, options) {
    const states = new WeakMap();
    let admitted;
    let preparing = false;
    const validate = (prepared, context) => {
        const state = states.get(prepared);
        const identity = modelInvocationIdentityFromContext(context);
        if (!state || JSON.stringify(state.identity) !== JSON.stringify(identity)
            || prepared.request !== state.request || prepared.provider !== state.request.provider
            || prepared.model !== state.request.model || prepared.usageMode !== state.usageMode) {
            throw new ModelRequestError("public_model_prepared_invalid", "Public model preparation is foreign or changed.");
        }
        return state;
    };
    const assertGeneration = (provider, generation) => {
        if (model.getProviderGeneration && (generation === undefined || model.getProviderGeneration(provider) !== generation)) {
            throw new ModelRequestError("prepared_provider_replaced", "Public model provider generation was replaced.");
        }
    };
    return {
        preparedUsageModes: NATIVE_SUPPORTED_USAGE_MODES,
        queryInvocationAccounting: options.settlementPort.query.bind(options.settlementPort),
        async consumeAccounting(accounting, context) {
            const identity = modelInvocationIdentityFromContext(context);
            if (!admitted || JSON.stringify(admitted.identity) !== JSON.stringify(identity) || !admitted.settlement) {
                throw new Error("Public accounting requires its original settled invocation.");
            }
            const confirmed = await admitted.settlement;
            if (!sameModelInvocationAccounting(confirmed, accounting))
                throw new Error("Public consumer accounting conflicts with its original settlement.");
            admitted.consumption ??= Promise.resolve().then(() => options.consumeAccounting(accounting, context));
            await admitted.consumption;
        },
        async prepare({ request, context, usageModes }) {
            const identity = modelInvocationIdentityFromContext(context);
            if (preparing)
                throw new ModelRequestError("public_model_already_started", "Public port belongs to one admitted invocation.");
            preparing = true;
            context.abortSignal?.throwIfAborted();
            if (!context.invocationLogSink || !context.workspaceId?.trim()) {
                throw new ModelRequestError("invocation_scope_required", "Public model requires the original audit sink and workspace.");
            }
            const prior = await options.settlementPort.query(identity);
            if (prior.state !== "unknown")
                throw new ModelRequestError("public_model_already_settled", "Public model invocation is already settled.");
            model.getCapabilities(request.provider, request.model);
            const generation = model.getProviderGeneration?.(request.provider);
            const allowed = copySupportedUsageModes(usageModes);
            if (usageModes !== undefined && !allowed)
                throw new ModelRequestError("model_usage_mode_unsupported", "Invalid public usage allowance.");
            const supported = copySupportedUsageModes(model.getSupportedUsageModes?.(request.provider, generation));
            const usageMode = allowed?.find(mode => supported?.includes(mode));
            assertGeneration(request.provider, generation);
            context.abortSignal?.throwIfAborted();
            const snapshot = snapshotCanonicalModelRequest(request);
            const prepared = { request: snapshot, provider: snapshot.provider, model: snapshot.model, ...(usageMode ? { usageMode } : {}) };
            admitted = { identity, request: snapshot, generation, usageMode, started: false, drained: false, factsFailed: false };
            states.set(prepared, admitted);
            return prepared;
        },
        async *stream({ prepared, context }) {
            const state = validate(prepared, context);
            if (options.purpose === "model_prepare")
                throw new ModelRequestError("public_model_prepare_only", "Public prepare operations cannot send a model request.");
            if (state.started || state.settlement)
                throw new ModelRequestError("public_model_already_started", "Public model capability has already been used.");
            assertGeneration(prepared.provider, state.generation);
            context.abortSignal?.throwIfAborted();
            state.started = true;
            const prior = await options.settlementPort.query(state.identity);
            if (prior.state !== "unknown")
                throw new ModelRequestError("public_model_already_settled", "Public model invocation is already settled.");
            assertGeneration(prepared.provider, state.generation);
            context.abortSignal?.throwIfAborted();
            let iterator;
            let providerFacts;
            let completed = false;
            const errors = [];
            try {
                iterator = model.stream(state.request, {
                    signal: context.abortSignal,
                    ...(state.usageMode ? { usageMode: state.usageMode } : {}),
                    ...(state.generation !== undefined ? { expectedProviderGeneration: state.generation } : {}),
                    ...(options.streamTimeoutMs !== undefined ? { streamTimeoutMs: options.streamTimeoutMs } : {}),
                    invocation: { sink: context.invocationLogSink, context: {
                            workspaceId: context.workspaceId, sessionId: context.sessionId, turnId: context.turnId,
                            runId: context.runId, logicalCallId: state.identity.invocationId, caller: "public_model",
                            purpose: options.purpose ?? "model_stream", runtimeCorrelation: context.runtimeCorrelation,
                            storageConfigVersion: context.storageConfigVersion,
                        } },
                    onTransportAccounting(attempts) {
                        const original = invocationAccounting(state.identity.invocationId, [...attempts]);
                        if (state.facts) {
                            // Compare provider facts before pricing; callbacks cannot create another M13 row.
                            if (!sameModelInvocationAccounting(original, providerFacts)) {
                                state.factsFailed = true;
                                state.factsError = new ModelRequestError("accounting_attempt_conflict", "Public transport accounting callbacks conflict.");
                                throw state.factsError;
                            }
                            return;
                        }
                        providerFacts = structuredClone(original);
                        state.facts = original;
                        try {
                            if (new Set(attempts.map(attempt => attempt.attemptId)).size !== attempts.length
                                || attempts.some(attempt => typeof attempt.attemptId !== "string" || !attempt.attemptId.trim())) {
                                throw new ModelRequestError("accounting_attempt_conflict", "Public transport attempt identities conflict.");
                            }
                            state.facts = invocationAccounting(state.identity.invocationId, attempts.map(attempt => options.observeAttempt(structuredClone(attempt), context)));
                            state.facts.completeness = { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 };
                            for (const attempt of state.facts.attempts) {
                                const knownUsage = attempt.usage && Object.values(attempt.usage).some(value => typeof value === "number" && Number.isFinite(value) && value >= 0);
                                if (attempt.usageSource === "unknown" || !knownUsage)
                                    state.facts.completeness.unknownUsageCount++;
                                if (attempt.costSource === "unknown" || attempt.costUsd === undefined)
                                    state.facts.completeness.unknownCostCount++;
                            }
                        }
                        catch (error) {
                            logLoopCatch("model:public-accounting-observe", error, "error", context);
                            state.factsFailed = true;
                            state.factsError = error;
                            throw error;
                        }
                    },
                })[Symbol.asyncIterator]();
                while (true) {
                    const next = await iterator.next();
                    if (next.done) {
                        completed = true;
                        break;
                    }
                    yield next.value;
                }
            }
            catch (error) {
                logLoopCatch("model:public-stream", error, context.abortSignal?.aborted ? "debug" : "error", context);
                errors.push(error);
            }
            finally {
                if (!completed && iterator) {
                    try {
                        let next = iterator.return ? await iterator.return() : await iterator.next();
                        while (!next.done)
                            next = await iterator.next();
                    }
                    catch (error) {
                        logLoopCatch("model:public-drain", error, "warn", context);
                        errors.push(error);
                    }
                }
                state.drained = true;
                const failures = [...new Set(errors)];
                if (failures.length === 1)
                    throw failures[0];
                if (failures.length > 1)
                    throw new AggregateError(failures, "Public model stream and cleanup failed.", { cause: failures[0] });
            }
        },
        async settleInvocation({ prepared, context }) {
            const state = validate(prepared, context);
            if (state.started && !state.drained)
                throw new Error("Public model must actually drain before settlement.");
            if (state.factsFailed)
                throw state.factsError;
            if (state.started && !state.facts)
                throw new Error("Public model transport accounting is unavailable.");
            state.settlement ??= (async () => {
                const accounting = state.facts ?? invocationAccounting(state.identity.invocationId, [], "attempts");
                await options.settlementPort.record(state.identity, structuredClone(accounting));
                const confirmed = await options.settlementPort.query(state.identity);
                if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
                    throw new Error("Public model original settlement was not confirmed.");
                }
                return structuredClone(confirmed.accounting);
            })();
            return state.settlement;
        },
    };
}
