import { stopAfterCompactionOverflow } from "../compaction/stopAfterCompactionOverflow.js";
import { classifyModelError, createModelRequestFailedStatus } from "../../status/agentLoopStatus.js";
import { JSON_SELF_CORRECT_PROMPT, OUTPUT_TOOL_CONTINUATION_PROMPT, addEmptyReasoningContentMarkers, isMissingReasoningContentError, modelErrorTarget, stripImagesFromMessages, stripTrailingErrorPair, truncateHeadKeepRatio } from "./modelRecoveryMessages.js";
import { isFatalCompactionError, logAutoCompactFailure } from "../compaction/compactionSupport.js";
import { resolveOutputTokenRetryBump } from "./outputTokenRetry.js";
/** 按原阶段顺序处理恢复；仅返回继续或终止说明。 */
export async function* modelErrorRecovery(env, frame) {
    let { messages, finalMessage } = frame;
    const { input, assembled, toolCalls, request, decision, routedMaxOutputTokens } = frame;
    const recovery = env.state;
    const ctx = env.contextCompaction;
    const emitStatus = env.emitStatus;
    const pushTransientSyntheticPrompt = (prompt, purpose) => { messages = env.appendPrompt(messages, prompt, purpose); };
    // 模型错误分支负责调用/结果配对、JSON 修正、上下文恢复和输出续写。
    if (assembled.error) {
        if (!recovery.attempted("reasoningContent") &&
            isMissingReasoningContentError(assembled.error)) {
            recovery.markAttempt("reasoningContent");
            messages = addEmptyReasoningContentMarkers(messages);
            yield {
                type: "turn_continued",
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                reason: "model_error",
            };
            return { type: "retry", messages, finalMessage };
        }
        if (env.config.jsonSelfCorrect &&
            assembled.error.code === "invalid_tool_arguments" &&
            recovery.count("json") < recovery.limit("json")) {
            recovery.increment("json");
            pushTransientSyntheticPrompt(JSON_SELF_CORRECT_PROMPT, "json_self_correct");
            yield {
                type: "turn_continued",
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                reason: "model_error",
            };
            return { type: "retry", messages, finalMessage };
        }
        // Reactive recovery: ask context runtime if it can recover from the
        // model error (e.g. `prompt_too_long` → truncate head and retry).
        // Single-shot per turn — see legacy parity §3.1 #8.
        let reactive = await env.tryReactiveRecover(input, assembled.error, messages, recovery.attempted("compact"));
        let compactFallback = false;
        // A skipped/failed compaction returns policy selection to the same owner.
        while (reactive) {
            if (reactive && reactive.type === "adjust_output_and_retry" && !recovery.attempted("outputRetry")) {
                recovery.markAttempt("outputRetry");
                const target = modelErrorTarget(assembled.error, decision.provider, decision.model);
                const previousOutput = env.modelState.currentMaxOutputTokens(target.provider, target.model);
                env.modelState.updateTokenCaps(target.provider, target.model, reactive.scope === "attempt"
                    ? { attemptMaxOutputTokens: reactive.maxOutputTokens }
                    : { hardMaxOutputTokens: reactive.maxOutputTokens });
                if (target.provider !== decision.provider || target.model !== decision.model) {
                    env.modelState.updateTokenCaps(decision.provider, decision.model, { attemptMaxOutputTokens: reactive.maxOutputTokens });
                }
                if (!compactFallback)
                    messages = stripTrailingErrorPair(messages);
                yield {
                    type: "token_cap_adjusted",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    provider: target.provider,
                    model: target.model,
                    cap: "output",
                    previous: previousOutput,
                    next: reactive.maxOutputTokens,
                    reason: reactive.reason,
                };
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            if (reactive && reactive.type === "compact_and_retry" && !recovery.attempted("compact")) {
                const target = modelErrorTarget(assembled.error, decision.provider, decision.model);
                const previousContext = env.modelState.currentMaxContextTokens(target.provider, target.model);
                if (reactive.maxContextTokens !== undefined) {
                    env.modelState.updateTokenCaps(target.provider, target.model, { maxContextTokens: reactive.maxContextTokens });
                    yield {
                        type: "token_cap_adjusted",
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        provider: target.provider,
                        model: target.model,
                        cap: "context",
                        previous: previousContext,
                        next: reactive.maxContextTokens,
                        reason: reactive.reason,
                    };
                }
                if (reactive.maxOutputTokens !== undefined) {
                    const previousOutput = env.modelState.currentMaxOutputTokens(target.provider, target.model);
                    env.modelState.updateTokenCaps(target.provider, target.model, { attemptMaxOutputTokens: reactive.maxOutputTokens });
                    if (target.provider !== decision.provider || target.model !== decision.model) {
                        env.modelState.updateTokenCaps(decision.provider, decision.model, { attemptMaxOutputTokens: reactive.maxOutputTokens });
                    }
                    yield {
                        type: "token_cap_adjusted",
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        provider: target.provider,
                        model: target.model,
                        cap: "output",
                        previous: previousOutput,
                        next: reactive.maxOutputTokens,
                        reason: reactive.reason,
                    };
                }
                messages = stripTrailingErrorPair(messages);
                let compacted = false;
                if (ctx?.tryAutoCompact) {
                    try {
                        const maxContextTokens = env.modelState.currentMaxContextTokens(target.provider, target.model);
                        const reservedOutputTokens = env.modelState.getReservedOutputTokens(target.provider, target.model);
                        const recoveryDecision = {
                            ...decision,
                            provider: target.provider,
                            model: target.model,
                        };
                        const compact = yield* env.eventPump.awaitCompactionWithEvents(ctx.tryAutoCompact({
                            sessionId: input.turn.sessionId,
                            turnId: input.turn.turnId,
                            messages,
                            abortSignal: input.execution?.abortSignal,
                            budgetStage: "recovery",
                            maxContextTokens,
                            reservedOutputTokens,
                            budgetRequest: await env.requests.createBudgetRequest(input, messages, {
                                decision: recoveryDecision,
                                baseRequest: { ...request, provider: target.provider, model: target.model },
                                maxContextTokens,
                                reservedOutputTokens,
                            }),
                            budgetPreparation: await env.requests.createBudgetPreparation(messages, input),
                            budgetCalibration: env.modelState.budgetCalibrationFor(target.provider, target.model),
                            budgetEvaluator: env.requests.createBudgetEvaluator(input, {
                                decision: recoveryDecision,
                                baseRequest: { ...request, provider: target.provider, model: target.model },
                                maxContextTokens,
                                reservedOutputTokens,
                            }),
                            allowFallbackOnFailure: true,
                        }));
                        if (compact.type === "compacted") {
                            compacted = true;
                            messages = compact.messages;
                            env.modelState.clearCalibration();
                            yield { type: "loop_compact", compact: compact };
                            if (compact.error) {
                                return yield* stopAfterCompactionOverflow(input, compact, messages, finalMessage, {
                                    lifecycle: env.lifecycle, emitStatus: env.emitStatus, now: env.now,
                                });
                            }
                        }
                    }
                    catch (error) {
                        logAutoCompactFailure("model-error-recovery", input.turn, error);
                        if (isFatalCompactionError(error))
                            throw error;
                    }
                }
                recovery.markAttempt("compact");
                if (!compacted) {
                    compactFallback = true;
                    reactive = await env.tryReactiveRecover(input, assembled.error, messages, true);
                    continue;
                }
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            if (reactive && reactive.type === "truncate_head_and_retry" && (!recovery.attempted("compact") || compactFallback)) {
                // Drop the failed assistant message + any synthetic tool_result we just
                // pushed so the retry doesn't carry a half-baked tool_call. Then apply
                // keepRatio so the cap is computed against valid history only.
                if (!compactFallback)
                    messages = stripTrailingErrorPair(messages);
                messages = truncateHeadKeepRatio(messages, reactive.keepRatio);
                env.modelState.clearCalibration();
                recovery.markAttempt("compact");
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            if (reactive && reactive.type === "strip_images_and_retry" && !recovery.attempted("imageStrip")) {
                recovery.markAttempt("imageStrip");
                if (!compactFallback)
                    messages = stripTrailingErrorPair(messages);
                messages = stripImagesFromMessages(messages);
                env.modelState.clearCalibration();
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            break;
        }
        // `max_output_reached`: output token limit hit (or truncated JSON
        // reclassified from invalid_tool_arguments when finishReason=length).
        //
        // Phase A — single-shot token doubling for explicit caps only.
        // Phase B — multi-turn continuation: keep the truncated assistant
        // message in context and inject a "resume" prompt so the model can
        // pick up where it was cut off (up to recovery.limit("output")).
        // Phase C — exhausted: fall through to error surfacing.
        if (assembled.error.code === "max_output_reached") {
            // Phase A
            if (!recovery.attempted("outputRetry")) {
                recovery.markAttempt("outputRetry");
                const nextMaxOutputTokens = resolveOutputTokenRetryBump({
                    currentMaxOutputTokens: env.modelState.currentMaxOutputTokens(decision.provider, decision.model),
                    modelMaxOutputTokens: routedMaxOutputTokens,
                });
                if (nextMaxOutputTokens !== undefined) {
                    messages = stripTrailingErrorPair(messages);
                    const previousOutput = env.modelState.currentMaxOutputTokens(decision.provider, decision.model);
                    env.modelState.updateTokenCaps(decision.provider, decision.model, { requestedMaxOutputTokens: nextMaxOutputTokens });
                    yield {
                        type: "token_cap_adjusted",
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        provider: decision.provider,
                        model: decision.model,
                        cap: "output",
                        previous: previousOutput,
                        next: nextMaxOutputTokens,
                        reason: "max-output-retry-bump",
                    };
                    yield {
                        type: "turn_continued",
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        reason: "model_error",
                    };
                    return { type: "retry", messages, finalMessage };
                }
            }
            // Phase B
            if (recovery.count("output") < recovery.limit("output")) {
                recovery.increment("output");
                pushTransientSyntheticPrompt(OUTPUT_TOOL_CONTINUATION_PROMPT, "max_output_recovery");
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            // Phase C: fall through to error surfacing
        }
        // Cross-provider fallback decisions are now owned by RouterRuntime
        // (see `runFallbackChain` + `zeroUsageRetry`); the loop only
        // classifies the surfaced error and falls through.
        const classified = classifyModelError(assembled.error);
        await env.lifecycle.dispatchLifecycle(input, "StopFailure", { error: assembled.error });
        yield { type: "stop_failure", sessionId: input.turn.sessionId, turnId: input.turn.turnId, error: typeof assembled.error === "string" ? assembled.error : JSON.stringify(assembled.error) };
        const result = env.termination({
            type: "error",
            stopReason: classified.stopReason,
            finalMessage,
            errors: [classified.error],
        });
        yield await emitStatus(createModelRequestFailedStatus({
            error: classified.error,
            modelError: assembled.error,
        }));
        return { type: "stop", messages, finalMessage, termination: result, captureErrored: true, failure: result.errors[0] };
    }
    return { type: "proceed", messages, finalMessage };
}
