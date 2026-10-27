import { createEmptyResponseStatus, createToolCallRecoveryExhaustedStatus } from "../../status/agentLoopStatus.js";
import { EMPTY_RESPONSE_RETRY_PROMPT, OUTPUT_TEXT_CONTINUATION_PROMPT, OUTPUT_TOOL_CONTINUATION_PROMPT, textFromMessage } from "./modelRecoveryMessages.js";
import { agentError } from "../../protocol/errors.js";
import { resolveEmptyOutputTokenRetryBump, resolveOutputTokenRetryBump } from "./outputTokenRetry.js";
/** 按原阶段顺序处理恢复；仅返回继续或终止说明。 */
export async function* outputBeforeCommit(env, frame, largeFileRepair) {
    let { messages, finalMessage } = frame;
    const { input, assembled, assistantMessage, toolCalls, request, decision, routedMaxOutputTokens } = frame;
    const recovery = env.state;
    const emitStatus = env.emitStatus;
    const pushTransientSyntheticPrompt = (prompt, purpose) => { messages = env.appendPrompt(messages, prompt, purpose); };
    // When jsonrepair silently "fixed" truncated JSON and the response
    // was cut by max_tokens, the tool call arguments are likely incomplete
    // (e.g. half-written file content). Apply the same recovery as
    // max_output_reached: token doubling → continuation prompt → give up.
    //
    // This gate intentionally runs before durable assistant emission. The
    // recovered response should replace the dirty repaired/truncated message,
    // not leave an unmatched tool_call in the transcript.
    if (assembled.hasRepairedToolCalls && (assembled.finishReason === "length" || assembled.finishReason === "tool_call" || assembled.finishReason === "stop")) {
        console.warn(`[AgentLoop] Blocking ${toolCalls.length} repaired-but-truncated tool call(s) — entering max_output recovery`);
        const largeFileDecision = largeFileRepair?.recoverFromRepairedTruncation(toolCalls);
        if (largeFileDecision) {
            return yield* env.applyRepairDecision(input, messages, finalMessage, largeFileDecision, largeFileRepair.recommendedMaxOutputTokens, { stripCurrentAssistant: false });
        }
        // Phase A: token doubling (if not yet attempted)
        if (!recovery.attempted("outputRetry")) {
            recovery.markAttempt("outputRetry");
            const nextMaxOutputTokens = resolveOutputTokenRetryBump({
                currentMaxOutputTokens: env.modelState.currentMaxOutputTokens(decision.provider, decision.model),
                modelMaxOutputTokens: routedMaxOutputTokens,
            });
            if (nextMaxOutputTokens !== undefined) {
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
        // Phase B: continuation recovery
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
        // Phase C: exhausted. Do not execute repaired/truncated calls; the
        // arguments may be syntactically repaired while semantically partial.
        const result = env.termination({
            type: "error",
            stopReason: "model_error",
            finalMessage,
            includeStructuredOutput: true,
            errors: [agentError("agent_model_error", "Recovered tool call still looked repaired/truncated after max-output recovery was exhausted.")],
        });
        yield await emitStatus(createToolCallRecoveryExhaustedStatus({
            error: result.errors[0],
            attempts: recovery.count("output"),
            reason: "repaired_truncated_tool_calls",
        }));
        return { type: "stop", messages, finalMessage, termination: result, captureErrored: true, failure: result.errors[0] };
    }
    // 持久化前处理纯思考/空输出；恢复耗尽时沿用现有 success 结果并单独发送状态。
    if (!assembled.error && toolCalls.length === 0 && textFromMessage(assistantMessage).length === 0) {
        if (recovery.count("output") > 0) {
            recovery.increment("empty");
            if (recovery.count("empty") < recovery.limit("empty")
                && recovery.count("output") < recovery.limit("output")) {
                recovery.increment("output");
                if (assembled.finishReason === "length") {
                    const previousMaxOutputTokens = env.modelState.currentMaxOutputTokens(decision.provider, decision.model);
                    const nextMaxOutputTokens = resolveEmptyOutputTokenRetryBump({
                        currentMaxOutputTokens: previousMaxOutputTokens,
                        modelMaxOutputTokens: routedMaxOutputTokens,
                    });
                    if (nextMaxOutputTokens !== undefined && nextMaxOutputTokens !== previousMaxOutputTokens) {
                        env.modelState.updateTokenCaps(decision.provider, decision.model, { requestedMaxOutputTokens: nextMaxOutputTokens });
                        yield {
                            type: "empty_output_recovery",
                            sessionId: input.turn.sessionId,
                            turnId: input.turn.turnId,
                            provider: decision.provider,
                            model: decision.model,
                            finishReason: assembled.finishReason,
                            previousMaxOutputTokens,
                            nextMaxOutputTokens,
                        };
                    }
                }
                pushTransientSyntheticPrompt(OUTPUT_TEXT_CONTINUATION_PROMPT, "max_output_recovery");
                yield {
                    type: "turn_continued",
                    sessionId: input.turn.sessionId,
                    turnId: input.turn.turnId,
                    reason: "model_error",
                };
                return { type: "retry", messages, finalMessage };
            }
            finalMessage = messages.filter((m) => m.role === "assistant").at(-1);
            const status = createEmptyResponseStatus({
                provider: request.provider,
                model: request.model,
                attempts: recovery.count("empty"),
            });
            yield await emitStatus(status);
            const result = env.termination({
                type: "success",
                stopReason: "completed",
                finalMessage,
            });
            return { type: "stop", messages, finalMessage, termination: result, captureErrored: true };
        }
        if (!recovery.attempted("emptyRetry")) {
            recovery.markAttempt("emptyRetry");
            recovery.increment("output");
            if (assembled.finishReason === "length") {
                const previousMaxOutputTokens = env.modelState.currentMaxOutputTokens(decision.provider, decision.model);
                const nextMaxOutputTokens = resolveEmptyOutputTokenRetryBump({
                    currentMaxOutputTokens: previousMaxOutputTokens,
                    modelMaxOutputTokens: routedMaxOutputTokens,
                });
                if (nextMaxOutputTokens !== undefined && nextMaxOutputTokens !== previousMaxOutputTokens) {
                    env.modelState.updateTokenCaps(decision.provider, decision.model, { requestedMaxOutputTokens: nextMaxOutputTokens });
                    yield {
                        type: "empty_output_recovery",
                        sessionId: input.turn.sessionId,
                        turnId: input.turn.turnId,
                        provider: decision.provider,
                        model: decision.model,
                        finishReason: assembled.finishReason,
                        previousMaxOutputTokens,
                        nextMaxOutputTokens,
                    };
                }
            }
            pushTransientSyntheticPrompt(EMPTY_RESPONSE_RETRY_PROMPT, "empty_response_retry");
            yield {
                type: "turn_continued",
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                reason: "model_error",
            };
            return { type: "retry", messages, finalMessage };
        }
        const status = createEmptyResponseStatus({
            provider: request.provider,
            model: request.model,
            attempts: 2,
        });
        yield await emitStatus(status);
        const result = env.termination({
            type: "success",
            stopReason: "completed",
            finalMessage: messages.filter((m) => m.role === "assistant").at(-1),
        });
        return { type: "stop", messages, finalMessage, termination: result, captureErrored: true };
    }
    return { type: "proceed", messages, finalMessage };
}
