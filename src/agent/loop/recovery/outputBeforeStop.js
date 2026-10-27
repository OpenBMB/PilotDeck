import { createEmptyResponseStatus, createMaxOutputRecoveryExhaustedStatus } from "../../status/agentLoopStatus.js";
import { EMPTY_RESPONSE_RETRY_PROMPT, OUTPUT_TEXT_CONTINUATION_PROMPT, textFromMessage } from "./modelRecoveryMessages.js";
import { resolveEmptyOutputTokenRetryBump } from "./outputTokenRetry.js";
/** 按原阶段顺序处理恢复；仅返回继续或终止说明。 */
export async function* outputBeforeStop(env, frame) {
    let { messages, finalMessage } = frame;
    const { input, assembled, assistantMessage, request, decision, routedMaxOutputTokens } = frame;
    const recovery = env.state;
    const emitStatus = env.emitStatus;
    const pushTransientSyntheticPrompt = (prompt, purpose) => { messages = env.appendPrompt(messages, prompt, purpose); };
    const assistantText = textFromMessage(assistantMessage);
    // Global guard: empty assistant response (no text, no tool calls).
    // The model produced nothing visible — typically because extended
    // thinking consumed the entire output budget.
    if (assistantText.length === 0) {
        messages.pop();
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
            // Exhausted consecutive empty retries — surface a UI-only status
            // message instead of injecting diagnostic assistant text into the
            // model transcript.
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
        else if (!recovery.attempted("emptyRetry")) {
            // First occurrence: prompt the model to produce visible output.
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
        else {
            const status = createEmptyResponseStatus({
                provider: request.provider,
                model: request.model,
                attempts: 2,
            });
            yield await emitStatus(status);
        }
        // fall through to normal stop
    }
    // Pure-text output truncated by max_output_tokens: the model was
    // mid-sentence with no tool calls. Unlike tool-call truncation we
    // skip the "strip-and-retry-with-doubled-tokens" phase (Phase A)
    // because (a) the text already generated is valid and discarding it
    // wastes tokens, and (b) blindly doubling maxOutputTokens may
    // exceed the provider's model cap and trigger a 400 error.
    // Instead, keep the truncated assistant message in context and
    // inject a continuation prompt so the model resumes from the cut.
    if (assembled.finishReason === "length") {
        recovery.resetCount("empty");
        if (recovery.count("output") < recovery.limit("output")) {
            recovery.increment("output");
            pushTransientSyntheticPrompt(OUTPUT_TEXT_CONTINUATION_PROMPT, "max_output_recovery");
            yield {
                type: "turn_continued",
                sessionId: input.turn.sessionId,
                turnId: input.turn.turnId,
                reason: "model_error",
            };
            return { type: "retry", messages, finalMessage };
        }
        // Exhausted — fall through to normal completion with whatever
        // text was produced so far.
        const status = createMaxOutputRecoveryExhaustedStatus({ attempts: recovery.count("output") });
        yield await emitStatus(status);
    }
    return { type: "proceed", messages, finalMessage };
}
