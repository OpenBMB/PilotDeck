import { aggregateCanonicalUsage, applyCanonicalUsage } from "../../model/streaming/usageMode.js";
export function createZeroUsageState() {
    return {
        observedAnyText: false,
        observedFinish: false,
        observedError: false,
        observedUsageByAttempt: new Map(),
    };
}
export function observeEventForZeroUsage(state, event) {
    if (event.type === "text_delta" && event.text.length > 0) {
        state.observedAnyText = true;
    }
    else if (event.type === "tool_call_delta" && event.delta.length > 0) {
        state.observedAnyText = true;
    }
    else if (event.type === "tool_call_end") {
        state.observedAnyText = true;
    }
    else if (event.type === "message_end") {
        state.observedFinish = true;
    }
    else if (event.type === "usage") {
        if (event.usageMode && event.attemptId) {
            state.observedUsageByAttempt.set(event.attemptId, applyCanonicalUsage(state.observedUsageByAttempt.get(event.attemptId), event.usage, event.usageMode));
            state.observedUsage = aggregateCanonicalUsage(state.observedUsageByAttempt.values());
        }
        else {
            state.observedUsage = event.usage;
        }
    }
    else if (event.type === "error") {
        state.observedError = true;
    }
}
export function shouldRetryZeroUsage(state) {
    if (state.observedError) {
        return false;
    }
    if (!state.observedFinish) {
        return false;
    }
    if (state.observedAnyText) {
        return false;
    }
    const usage = state.observedUsage;
    if (!usage) {
        return true;
    }
    const total = totalTokens(usage);
    return total === 0;
}
function totalTokens(usage) {
    return ((usage.totalTokens ?? 0) +
        (usage.inputTokens ?? 0) +
        (usage.outputTokens ?? 0) +
        (usage.cacheReadTokens ?? 0) +
        (usage.cacheWriteTokens ?? 0));
}
