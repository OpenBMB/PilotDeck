import { parseAnthropicResponse } from "../providers/anthropic/response.js";
import { parseGoogleResponse } from "../providers/google/response.js";
import { parseOpenAIResponse } from "../providers/openai/response.js";
import { parseOpenAIResponsesResponse } from "../providers/openai-responses/response.js";
export function parseModelResponse(protocol, raw, providerId) {
    if (protocol === "anthropic") {
        return parseAnthropicResponse(raw);
    }
    if (protocol === "google") {
        return parseGoogleResponse(raw, providerId);
    }
    if (protocol === "openai-responses") {
        return parseOpenAIResponsesResponse(raw, providerId);
    }
    return parseOpenAIResponse(raw, providerId);
}
