import { normalizeAnthropicStreamEvent } from "../providers/anthropic/stream.js";
import { createAnthropicStreamState } from "../providers/anthropic/stream.js";
import { createGoogleStreamState, normalizeGoogleStreamEvent, } from "../providers/google/stream.js";
import { createOpenAIStreamState, normalizeOpenAIStreamEvent, } from "../providers/openai/stream.js";
import { createOpenAIResponsesStreamState, normalizeOpenAIResponsesStreamEvent, } from "../providers/openai-responses/stream.js";
export function createStreamNormalizerState(protocol) {
    if (protocol === "anthropic") {
        return { anthropic: createAnthropicStreamState() };
    }
    if (protocol === "google") {
        return { google: createGoogleStreamState() };
    }
    if (protocol === "openai-responses") {
        return { openaiResponses: createOpenAIResponsesStreamState() };
    }
    return { openai: createOpenAIStreamState() };
}
export function normalizeStreamEvent(protocol, raw, state) {
    if (protocol === "anthropic") {
        state.anthropic ??= createAnthropicStreamState();
        return normalizeAnthropicStreamEvent(raw, state.anthropic);
    }
    if (protocol === "google") {
        state.google ??= createGoogleStreamState();
        return normalizeGoogleStreamEvent(raw, state.google);
    }
    if (protocol === "openai-responses") {
        state.openaiResponses ??= createOpenAIResponsesStreamState();
        return normalizeOpenAIResponsesStreamEvent(raw, state.openaiResponses);
    }
    state.openai ??= createOpenAIStreamState();
    return normalizeOpenAIStreamEvent(raw, state.openai);
}
