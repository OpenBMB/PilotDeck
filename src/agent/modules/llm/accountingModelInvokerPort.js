import { randomUUID } from "node:crypto";
import { countTokens } from "../../../context/index.js";
import { invocationAccounting, } from "../../../model/protocol/accounting.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
import { applyCanonicalUsage } from "../../../model/streaming/usageMode.js";
export function assertUsageModeAgreement(expected, actual, attemptId) {
    if (actual !== expected) {
        throw Object.assign(new Error(`Model usage mode mismatch: consumer selected ${expected}, producer emitted ${actual ?? "legacy"}.`), {
            code: "MODEL_USAGE_MODE_MISMATCH",
        });
    }
    if (typeof attemptId !== "string" || attemptId.trim().length === 0) {
        throw Object.assign(new Error("Negotiated model usage events require a non-empty original attemptId."), {
            code: "MODEL_USAGE_ATTEMPT_REQUIRED",
        });
    }
}
export function modelInvocationIdentityFromContext(context) {
    const values = {
        sessionId: context.sessionId,
        turnId: context.turnId,
        runId: context.runId,
        operationId: context.operationId,
        invocationId: context.invocationId,
    };
    if (Object.values(values).some(value => typeof value !== "string" || value.trim().length === 0)) {
        throw Object.assign(new Error("Model settlement requires the original five-field identity."), {
            code: "MODEL_SETTLEMENT_IDENTITY_REQUIRED",
        });
    }
    return values;
}
/** 旧端口和直连模型的单次账单适配；状态随 prepared 生命周期释放。 */
export function withInvocationAccounting(delegate, estimate, settlementPort) {
    const preparedUsageSymbol = Symbol("pilotdeck.accountingPreparedUsage");
    const snapshots = new WeakMap();
    const modes = new WeakMap();
    return {
        ...delegate,
        ...(typeof delegate.consumeAccounting === "function"
            ? { consumeAccounting: delegate.consumeAccounting.bind(delegate) } : {}),
        ...(typeof settlementPort?.query === "function"
            ? { queryInvocationAccounting: settlementPort.query.bind(settlementPort) }
            : typeof delegate.queryInvocationAccounting === "function"
                ? { queryInvocationAccounting: delegate.queryInvocationAccounting.bind(delegate) } : {}),
        async prepare(input) {
            const prepared = { ...await delegate.prepare(input) };
            if (prepared.usageMode && delegate.usageMode && prepared.usageMode !== delegate.usageMode) {
                throw Object.assign(new Error("Prepared and fixed usage modes conflict."), { code: "MODEL_USAGE_MODE_MISMATCH" });
            }
            if (prepared.usageMode && input.usageModes !== undefined && !input.usageModes.includes(prepared.usageMode)) {
                throw Object.assign(new Error("Prepared usage mode is outside the consumer allowance."), { code: "MODEL_USAGE_MODE_MISMATCH" });
            }
            const capability = {};
            modes.set(capability, prepared.usageMode);
            Object.defineProperty(prepared, preparedUsageSymbol, { value: capability, enumerable: true });
            return prepared;
        },
        validateSelection: delegate.validateSelection?.bind(delegate),
        async *stream(input) {
            const capability = input.prepared[preparedUsageSymbol];
            if (capability ? !modes.has(capability) || modes.get(capability) !== input.prepared.usageMode : input.prepared.usageMode !== undefined) {
                throw Object.assign(new Error("Prepared usage capability is foreign or changed."), { code: "MODEL_USAGE_MODE_MISMATCH" });
            }
            const expectedUsageMode = (capability ? modes.get(capability) : undefined) ?? delegate.usageMode;
            const id = input.context.invocationId ?? `${input.context.runId}:${randomUUID()}`;
            input.context.invocationId = id;
            const deadline = modelExecutionDeadline(input.context);
            input = { ...input, context: { ...input.context, abortSignal: deadline.signal } };
            try {
                let usage;
                const usageByAttempt = new Map();
                const attemptDetails = new Map();
                let currentAttemptId;
                let provider = input.prepared.provider, model = input.prepared.model;
                let failed = false;
                let completed = false;
                let primaryFailed = false;
                let primaryError;
                let iterator;
                const content = [];
                const observe = (event) => {
                    if (event.type === "request_started") {
                        provider = event.provider;
                        model = event.model;
                        if (expectedUsageMode && event.attemptId) {
                            currentAttemptId = event.attemptId;
                            const previous = attemptDetails.get(event.attemptId);
                            attemptDetails.set(event.attemptId, previous
                                ? { ...previous, provider: event.provider, model: event.model }
                                : { provider: event.provider, model: event.model, failed: false, completed: false });
                        }
                    }
                    if (event.type === "usage") {
                        if (expectedUsageMode) {
                            assertUsageModeAgreement(expectedUsageMode, event.usageMode, event.attemptId);
                            const attemptId = event.attemptId;
                            currentAttemptId = attemptId;
                            usageByAttempt.set(attemptId, applyCanonicalUsage(usageByAttempt.get(attemptId), event.usage, expectedUsageMode));
                            usage = applyCanonicalUsage(usage, event.usage, expectedUsageMode);
                            if (!attemptDetails.has(attemptId))
                                attemptDetails.set(attemptId, { provider, model, failed: false, completed: false });
                        }
                        else {
                            usage = event.usage;
                        }
                    }
                    if (event.type === "error") {
                        failed = true;
                        if (currentAttemptId) {
                            const detail = attemptDetails.get(currentAttemptId);
                            if (detail)
                                detail.failed = true;
                        }
                    }
                    if (event.type === "message_end" && currentAttemptId) {
                        const detail = attemptDetails.get(currentAttemptId);
                        if (detail)
                            detail.completed = true;
                    }
                    if (event.type === "text_delta" || event.type === "thinking_delta")
                        content.push(event.text);
                    if (event.type === "tool_call_end")
                        content.push(JSON.stringify(event.toolCall.input ?? {}));
                };
                try {
                    iterator = delegate.stream(input)[Symbol.asyncIterator]();
                    while (true) {
                        deadline.signal?.throwIfAborted();
                        const next = await iterator.next();
                        if (next.done) {
                            completed = true;
                            break;
                        }
                        const event = next.value;
                        observe(event);
                        deadline.signal?.throwIfAborted();
                        yield event;
                    }
                }
                catch (error) {
                    failed = true;
                    primaryFailed = true;
                    primaryError = error;
                    logLoopCatch("model:accounting-stream", error, deadline.signal?.aborted ? "debug" : "error", { sessionId: input.context.sessionId, runId: input.context.runId, operationId: input.context.operationId, invocationId: id });
                    throw error;
                }
                finally {
                    const finalizationErrors = [];
                    if (!completed && iterator?.return) {
                        try {
                            let next = await iterator.return();
                            while (!next.done) {
                                observe(next.value);
                                next = await iterator.next();
                            }
                        }
                        catch (error) {
                            failed = true;
                            finalizationErrors.push(error);
                            logLoopCatch("model:accounting-iterator-cleanup", error, "warn", { invocationId: id });
                        }
                    }
                    try {
                        const native = await delegate.settleInvocation?.(input);
                        let accounting = native;
                        if (!accounting) {
                            const reported = usage && Object.values(usage).some(v => typeof v === "number" && Number.isFinite(v) && v >= 0);
                            // Request framing precedes sending; only observed output supports a fallback estimate.
                            const estimated = !reported && content.some(part => part.length > 0);
                            if (estimated) {
                                const inputTokens = countTokens(JSON.stringify(input.prepared.request.messages));
                                const outputTokens = countTokens(content.join("\n"));
                                usage = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
                            }
                            else if (!reported)
                                usage = undefined;
                            const providerCost = usage?.nativeCost;
                            const nativeCost = typeof providerCost === "number" && Number.isFinite(providerCost) && providerCost >= 0;
                            let cost = nativeCost ? providerCost : undefined;
                            if (!nativeCost && usage) {
                                try {
                                    cost = await estimate?.(usage, provider, model);
                                }
                                catch (error) {
                                    finalizationErrors.push(error);
                                    logLoopCatch("model:accounting-cost-estimate", error, "warn", { invocationId: id });
                                }
                            }
                            const costUsd = typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? cost : undefined;
                            if (expectedUsageMode) {
                                const attempts = [];
                                for (const [attemptId, detail] of attemptDetails.entries()) {
                                    const attemptUsage = usageByAttempt.get(attemptId);
                                    const attemptCost = attemptUsage?.nativeCost;
                                    const attemptHasCost = typeof attemptCost === "number" && Number.isFinite(attemptCost) && attemptCost >= 0;
                                    let attemptCostUsd = attemptHasCost ? attemptCost : undefined;
                                    let attemptCostSource = attemptHasCost ? "provider_reported" : "unknown";
                                    if (!attemptHasCost && attemptUsage) {
                                        try {
                                            const estimatedAttemptCost = await estimate?.(attemptUsage, detail.provider, detail.model);
                                            if (typeof estimatedAttemptCost === "number" && Number.isFinite(estimatedAttemptCost) && estimatedAttemptCost >= 0) {
                                                attemptCostUsd = estimatedAttemptCost;
                                                attemptCostSource = "compatibility_estimate";
                                            }
                                        }
                                        catch (error) {
                                            finalizationErrors.push(error);
                                            logLoopCatch("model:accounting-cost-estimate", error, "warn", { invocationId: id, attemptId });
                                        }
                                    }
                                    attempts.push({
                                        attemptId, provider: detail.provider, model: detail.model,
                                        status: detail.failed ? "failed" : detail.completed ? "completed"
                                            : "cancelled",
                                        usage: attemptUsage,
                                        usageSource: attemptUsage ? "provider" : "unknown",
                                        costUsd: attemptCostUsd,
                                        costSource: attemptCostSource,
                                    });
                                }
                                accounting = invocationAccounting(id, attempts, "attempts");
                            }
                            else {
                                accounting = invocationAccounting(id, [{ attemptId: `${id}:single`, provider, model,
                                        status: input.context.abortSignal?.aborted ? "cancelled" : failed ? "failed" : completed ? "completed" : "cancelled",
                                        usage, usageSource: reported ? "provider" : estimated ? "estimated" : "unknown", costUsd,
                                        costSource: nativeCost ? "provider_reported" : costUsd === undefined ? "unknown" : "compatibility_estimate",
                                    }], "single_attempt_estimate");
                            }
                        }
                        let entries = snapshots.get(input.prepared);
                        if (!entries) {
                            entries = new Map();
                            snapshots.set(input.prepared, entries);
                        }
                        if (!entries.has(id))
                            entries.set(id, accounting);
                        if (settlementPort) {
                            const identity = modelInvocationIdentityFromContext(input.context);
                            await settlementPort.record(identity, structuredClone(accounting));
                        }
                    }
                    catch (error) {
                        finalizationErrors.push(error);
                        logLoopCatch("model:accounting-settlement", error, "error", { invocationId: id });
                    }
                    if (finalizationErrors.length > 0) {
                        const errors = [...new Set(primaryFailed ? [primaryError, ...finalizationErrors] : finalizationErrors)];
                        if (errors.length === 1)
                            throw errors[0];
                        throw new AggregateError(errors, "Model invocation and finalization failed.", { cause: errors[0] });
                    }
                }
            }
            finally {
                deadline.dispose();
            }
        },
        async settleInvocation({ prepared, context }) {
            const result = snapshots.get(prepared)?.get(context.invocationId);
            if (!result)
                throw new Error("Model invocation must be closed before settlement.");
            return structuredClone(result);
        },
    };
}
