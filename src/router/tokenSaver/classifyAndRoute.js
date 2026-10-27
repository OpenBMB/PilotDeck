import { ModelProviderError, ModelRequestError } from "../../model/index.js";
import { sameModelInvocationAccounting } from "../../session/events/ModelInvocationSettlement.js";
import { modelInvocationIdentityFromContext } from "../../agent/modules/llm/accountingModelInvokerPort.js";
import { randomUUID } from "node:crypto";
import { extractLastUserMessage } from "./extractLastUserMessage.js";
import { generateJudgePrompt } from "./generateJudgePrompt.js";
import { parseTier } from "./parseTier.js";
import { logCatch } from "../../telemetry/catchLog.js";
import { setTimeout as delay } from "node:timers/promises";
function directJudgeInvoker(value) {
    if (typeof value.prepare !== "function" || typeof value.stream !== "function" || typeof value.settleInvocation !== "function") {
        return undefined;
    }
    return value;
}
function judgeExecutionContext(input) {
    const execution = input.execution;
    if (!execution || [execution.sessionId, execution.turnId, execution.runId, execution.operationId, execution.invocationId]
        .some(value => typeof value !== "string" || value.trim().length === 0)) {
        throw Object.assign(new Error("The direct token-saver judge requires the parent model execution identity."), {
            code: "JUDGE_EXECUTION_CONTEXT_REQUIRED",
        });
    }
    if (execution.sessionId !== input.sessionId) {
        throw Object.assign(new Error("The direct token-saver judge execution session does not match the router session."), {
            code: "JUDGE_EXECUTION_CONTEXT_MISMATCH",
        });
    }
    return execution;
}
async function completeDirectJudge(initialInvoker, request, input, judgeAbortSignal) {
    const parent = judgeExecutionContext(input);
    const invocationId = `${parent.invocationId}:judge:${randomUUID()}`;
    const signals = [parent.abortSignal, judgeAbortSignal].filter((signal) => signal !== undefined);
    const execution = {
        ...parent,
        invocationId,
        idempotencyKey: parent.idempotencyKey ? `${parent.idempotencyKey}:${invocationId}` : undefined,
        abortSignal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
    };
    let scope;
    let invoker = initialInvoker;
    if (input.judgeRuntime.forExecution) {
        if (!input.resolveJudgeAccounting || !input.observeJudgeAttempt) {
            throw Object.assign(new Error("Native judge requires the original accounting owner and observer."), { code: "JUDGE_ACCOUNTING_OWNER_REQUIRED" });
        }
        const owner = input.resolveJudgeAccounting(execution);
        if (typeof owner?.settlementPort?.record !== "function" || typeof owner.settlementPort.query !== "function"
            || typeof owner.consumeAccounting !== "function") {
            throw Object.assign(new Error("Native judge requires settlement, query and consumer capabilities."), { code: "JUDGE_ACCOUNTING_OWNER_REQUIRED" });
        }
        scope = { ...owner, observeAttempt(attempt, child) {
                if (["sessionId", "turnId", "runId", "operationId", "invocationId"].some(key => child[key] !== execution[key])) {
                    throw Object.assign(new Error("Judge attempt observer received a foreign child."), { code: "JUDGE_EXECUTION_CONTEXT_MISMATCH" });
                }
                input.observeJudgeAttempt(attempt, execution);
            } };
        invoker = input.judgeRuntime.forExecution(execution, scope);
    }
    if (!invoker)
        throw Object.assign(new Error("Prepared judge is unavailable."), { code: "JUDGE_ACCOUNTING_OWNER_REQUIRED" });
    const prepared = await invoker.prepare({ request, context: execution });
    const events = [];
    const errors = [];
    let iterator;
    let completed = false;
    try {
        iterator = invoker.stream({ prepared, context: execution })[Symbol.asyncIterator]();
        while (true) {
            execution.abortSignal?.throwIfAborted();
            const next = await iterator.next();
            if (next.done) {
                completed = true;
                break;
            }
            events.push(next.value);
        }
    }
    catch (error) {
        logCatch(execution.abortSignal?.aborted ? "debug" : "warn", "router.judge.direct.stream", error, {
            sessionId: execution.sessionId,
            runId: execution.runId,
            operationId: execution.operationId,
            invocationId,
        });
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
                logCatch("warn", "router.judge.direct.drain", error, {
                    sessionId: execution.sessionId,
                    runId: execution.runId,
                    operationId: execution.operationId,
                    invocationId,
                });
                errors.push(error);
            }
        }
        try {
            const accounting = await invoker.settleInvocation({ prepared, context: execution });
            if (!accounting || accounting.invocationId !== invocationId) {
                throw Object.assign(new Error("The direct token-saver judge did not return matching invocation accounting."), {
                    code: "JUDGE_ACCOUNTING_UNAVAILABLE",
                });
            }
            if (scope) {
                const confirmed = await scope.settlementPort.query(modelInvocationIdentityFromContext(execution));
                if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
                    throw Object.assign(new Error("Judge accounting is not confirmed by its original owner."), { code: "JUDGE_ACCOUNTING_UNCONFIRMED" });
                }
                await scope.consumeAccounting(accounting, execution);
            }
        }
        catch (error) {
            logCatch("error", "router.judge.direct.settlement", error, {
                sessionId: execution.sessionId,
                runId: execution.runId,
                operationId: execution.operationId,
                invocationId,
            });
            errors.push(error);
        }
    }
    const failures = [...new Set(errors)];
    if (failures.length === 1)
        throw failures[0];
    if (failures.length > 1) {
        throw new AggregateError(failures, "Judge invocation and settlement failed.", { cause: failures[0] });
    }
    const content = events.flatMap(event => event.type === "text_delta" ? [{ type: "text", text: event.text }] : []);
    let finishReason = "stop";
    for (let index = events.length - 1; index >= 0; index--) {
        const event = events[index];
        if (event?.type === "message_end") {
            finishReason = event.finishReason;
            break;
        }
    }
    return { role: "assistant", content, finishReason };
}
export async function classifyAndRoute(input) {
    input = { ...input };
    input.abortSignal?.throwIfAborted();
    const { config } = input;
    if (!config.enabled) {
        return undefined;
    }
    const defaultTier = config.tiers[config.defaultTier];
    if (!defaultTier) {
        return undefined;
    }
    const userMessage = extractLastUserMessage(input.messages);
    if (!userMessage) {
        return {
            tier: config.defaultTier,
            selection: defaultTier.model,
            resolvedFrom: "default",
        };
    }
    const knownTiers = Object.keys(config.tiers);
    const prompt = generateJudgePrompt({ userMessage, config, previousTier: input.previousTier });
    const judgeRequest = {
        provider: config.judge.provider,
        model: config.judge.model,
        messages: [
            {
                role: "user",
                content: [{ type: "text", text: prompt }],
            },
        ],
        maxOutputTokens: 256,
        thinking: { enabled: false },
        stream: false,
    };
    const timeoutMs = Math.max(500, config.judgeTimeoutMs ?? 5_000);
    const maxAttempts = 3;
    const direct = directJudgeInvoker(input.judgeRuntime);
    if (direct || input.judgeRuntime.forExecution) {
        // Missing parent identity is a caller contract failure, not a model error:
        // reject before the retry loop so no judge request can be admitted.
        judgeExecutionContext(input);
        if (input.judgeRuntime.forExecution && (!input.resolveJudgeAccounting || !input.observeJudgeAttempt)) {
            throw Object.assign(new Error("Native judge requires the original accounting owner and observer."), { code: "JUDGE_ACCOUNTING_OWNER_REQUIRED" });
        }
    }
    input.telemetry?.trackFeatureLoopStage({
        module: "router",
        ownerModule: "router",
        executionKind: "router_judge",
        phase: "judge",
        loopStage: "module_event",
        outcome: "success",
        sessionId: input.sessionId,
        metadata: {
            event: "judge_enabled",
            provider: config.judge.provider,
            model: config.judge.model,
        },
    });
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        input.abortSignal?.throwIfAborted();
        if (attempt > 1) {
            await delay(1_000, undefined, { signal: input.abortSignal });
        }
        input.abortSignal?.throwIfAborted();
        let timeout;
        let timedOut = false;
        let judgeRequestPromise;
        const judgeAbortController = new AbortController();
        const forwardAbort = () => judgeAbortController.abort(input.abortSignal?.reason);
        input.abortSignal?.addEventListener("abort", forwardAbort, { once: true });
        if (input.abortSignal?.aborted) {
            forwardAbort();
        }
        try {
            input.telemetry?.trackFeatureLoopStage({
                module: "router",
                ownerModule: "router",
                executionKind: "router_judge",
                phase: "judge",
                loopStage: "model_request",
                outcome: "success",
                sessionId: input.sessionId,
                metadata: {
                    event: "request_started",
                    attempt,
                    provider: config.judge.provider,
                    model: config.judge.model,
                },
            });
            judgeAbortController.signal.throwIfAborted();
            if (direct || input.judgeRuntime.forExecution) {
                judgeRequestPromise = completeDirectJudge(direct, judgeRequest, input, judgeAbortController.signal);
            }
            else if (input.judgeRuntime.complete) {
                judgeRequestPromise = input.judgeRuntime.complete(judgeRequest, {
                    signal: judgeAbortController.signal,
                });
            }
            else {
                throw Object.assign(new Error("Token-saver routing requires a complete or prepared judge invocation provider."), {
                    code: "JUDGE_INVOKER_UNAVAILABLE",
                });
            }
            const response = await Promise.race([
                judgeRequestPromise,
                new Promise((_, reject) => {
                    timeout = setTimeout(() => {
                        timedOut = true;
                        const timeoutError = new TokenSaverTimeoutError();
                        judgeAbortController.abort(timeoutError);
                        reject(timeoutError);
                    }, timeoutMs);
                }),
            ]);
            input.abortSignal?.throwIfAborted();
            console.log(`[token-saver] Judge raw content blocks (attempt ${attempt}):`, JSON.stringify(response.content).slice(0, 500), `| finishReason=${response.finishReason}`);
            const text = response.content
                .filter((block) => block.type === "text")
                .map((block) => block.text)
                .join("");
            if (!text) {
                if (attempt < maxAttempts) {
                    continue;
                }
                input.telemetry?.trackFeatureLoopStage({
                    module: "router",
                    ownerModule: "router",
                    executionKind: "router_judge",
                    phase: "judge",
                    loopStage: "model_response",
                    outcome: "failed",
                    errorCategory: "runtime_error",
                    sessionId: input.sessionId,
                    metadata: {
                        event: "parse_failed",
                        attempt,
                        provider: config.judge.provider,
                        model: config.judge.model,
                    },
                });
                console.warn("[token-saver] Judge returned empty after retries");
                return {
                    tier: config.defaultTier,
                    selection: defaultTier.model,
                    resolvedFrom: "fallback",
                    failureReason: "parse_error",
                    failure: { reason: "parse_error", attempts: attempt },
                };
            }
            const tier = parseTier(text, knownTiers);
            if (!tier) {
                if (attempt < maxAttempts) {
                    continue;
                }
                input.telemetry?.trackFeatureLoopStage({
                    module: "router",
                    ownerModule: "router",
                    executionKind: "router_judge",
                    phase: "judge",
                    loopStage: "model_response",
                    outcome: "failed",
                    errorCategory: "runtime_error",
                    sessionId: input.sessionId,
                    metadata: {
                        event: "parse_failed",
                        attempt,
                        provider: config.judge.provider,
                        model: config.judge.model,
                    },
                });
                console.warn("[token-saver] parseTier failed. Judge text:", JSON.stringify(text).slice(0, 300));
                return {
                    tier: config.defaultTier,
                    selection: defaultTier.model,
                    resolvedFrom: "fallback",
                    failureReason: "parse_error",
                    failure: { reason: "parse_error", attempts: attempt },
                };
            }
            const selection = config.tiers[tier]?.model;
            if (!selection) {
                input.telemetry?.trackFeatureLoopStage({
                    module: "router",
                    ownerModule: "router",
                    executionKind: "router_judge",
                    phase: "judge",
                    loopStage: "model_response",
                    outcome: "failed",
                    errorCategory: "runtime_error",
                    sessionId: input.sessionId,
                    metadata: {
                        event: "parse_failed",
                        attempt,
                        tier,
                        provider: config.judge.provider,
                        model: config.judge.model,
                    },
                });
                return {
                    tier: config.defaultTier,
                    selection: defaultTier.model,
                    resolvedFrom: "fallback",
                    failureReason: "parse_error",
                    failure: { reason: "parse_error", attempts: attempt },
                };
            }
            input.telemetry?.trackFeatureLoopStage({
                module: "router",
                ownerModule: "router",
                executionKind: "router_judge",
                phase: "judge",
                loopStage: "model_response",
                outcome: "success",
                sessionId: input.sessionId,
                metadata: {
                    event: "request_succeeded",
                    attempt,
                    tier,
                    provider: config.judge.provider,
                    model: config.judge.model,
                },
            });
            return { tier, selection, resolvedFrom: "judge" };
        }
        catch (error) {
            if (timedOut && judgeRequestPromise) {
                try {
                    await judgeRequestPromise;
                }
                catch (cleanupError) {
                    logCatch("warn", "router.judge.cleanup", cleanupError, { sessionId: input.sessionId, runId: input.execution?.runId, operationId: input.execution?.operationId });
                    if (cleanupError !== error) {
                        error = new AggregateError([error, cleanupError], "Judge timed out and request cleanup failed.", { cause: error });
                    }
                }
            }
            logCatch(input.abortSignal?.aborted ? "debug" : "warn", "router.judge.request", error, { sessionId: input.sessionId, runId: input.execution?.runId, operationId: input.execution?.operationId });
            if (input.judgeRuntime.forExecution)
                throw error;
            if (input.abortSignal?.aborted) {
                throw error;
            }
            const failure = timedOut ? new TokenSaverTimeoutError() : error;
            if (attempt < maxAttempts && shouldRetryJudgeFailure(failure)) {
                continue;
            }
            const didTimeout = failure instanceof TokenSaverTimeoutError;
            input.telemetry?.trackError(error, {
                module: "router",
                ownerModule: "router",
                executionKind: "router_judge",
                phase: "judge",
                loopStage: "model_request",
                errorCategory: didTimeout ? "runtime_error" : "model_request_error",
                sessionId: input.sessionId,
                code: didTimeout ? "judge_timeout" : "judge_model_error",
                metadata: {
                    event: didTimeout ? "timeout" : "request_failed",
                    attempt,
                    provider: config.judge.provider,
                    model: config.judge.model,
                },
            });
            return {
                tier: config.defaultTier,
                selection: defaultTier.model,
                resolvedFrom: "fallback",
                failureReason: didTimeout ? "timeout" : "model_error",
                failure: describeFailure(failure, attempt),
            };
        }
        finally {
            if (timeout) {
                clearTimeout(timeout);
            }
            input.abortSignal?.removeEventListener("abort", forwardAbort);
        }
    }
    return {
        tier: config.defaultTier,
        selection: defaultTier.model,
        resolvedFrom: "fallback",
        failureReason: "parse_error",
        failure: { reason: "parse_error", attempts: maxAttempts },
    };
}
class TokenSaverTimeoutError extends Error {
    name = "TokenSaverTimeoutError";
}
function describeFailure(error, attempts) {
    if (error instanceof TokenSaverTimeoutError) {
        return { reason: "timeout", attempts, code: "judge_timeout" };
    }
    const modelError = error instanceof ModelProviderError
        ? error.error
        : error instanceof ModelRequestError
            ? { code: error.code, message: error.message }
            : error instanceof Error
                ? { message: error.message }
                : undefined;
    return {
        reason: "model_error",
        attempts,
        ...(modelError?.code ? { code: modelError.code } : {}),
        ...(modelError?.message ? { message: sanitizeFailureMessage(modelError.message) } : {}),
    };
}
function shouldRetryJudgeFailure(error) {
    const contractError = (candidate) => {
        if (candidate instanceof AggregateError)
            return candidate.errors.some(contractError);
        if (!candidate || typeof candidate !== "object")
            return false;
        const code = candidate.code;
        return code === "JUDGE_ACCOUNTING_UNAVAILABLE"
            || code === "JUDGE_EXECUTION_CONTEXT_REQUIRED"
            || code === "JUDGE_EXECUTION_CONTEXT_MISMATCH"
            || code === "JUDGE_INVOKER_UNAVAILABLE";
    };
    if (contractError(error))
        return false;
    if (error instanceof TokenSaverTimeoutError || error instanceof ModelRequestError) {
        return false;
    }
    if (error instanceof ModelProviderError) {
        return error.error.retryable;
    }
    return true;
}
function sanitizeFailureMessage(message) {
    return message
        .replace(/\b(authorization\s*[:=]\s*bearer\s+|bearer\s+)[^\s,;]+/gi, "$1<redacted>")
        .replace(/\b(api[_-]?key|token|secret|password)\s*[:=]\s*[^\s,;]+/gi, "$1=<redacted>")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 300);
}
const SHORT_CONTINUATION_MAX_CHARS = 30;
const CONTINUATION_PATTERNS = [
    /^(go|ok|yes|y|sure|do it|proceed|continue|next|done|start|run|好|好的|继续|开始|可以|行|嗯|对|是的|没问题|来吧|冲|走|执行|开搞|干|上)$/i,
];
/**
 * Detect short acknowledgment / continuation messages that should inherit the
 * previous turn's tier rather than being re-classified by the judge. Small LLMs
 * reliably mis-classify these as "simple" because they match the "confirmations"
 * tier description.
 */
export function isShortContinuation(message) {
    const trimmed = message.trim();
    if (trimmed.length > SHORT_CONTINUATION_MAX_CHARS) {
        return false;
    }
    return CONTINUATION_PATTERNS.some((pattern) => pattern.test(trimmed));
}
