import { buildAnthropicRequest } from "../providers/anthropic/request.js";
import { buildGoogleRequest } from "../providers/google/request.js";
import { buildOpenAIRequest } from "../providers/openai/request.js";
import { buildOpenAIResponsesRequest, } from "../providers/openai-responses/request.js";
import { validateModelRequest } from "./validateModelRequest.js";
export function buildModelRequest(request, config) {
    const { provider, model } = validateModelRequest(request, config);
    if (provider.protocol === "anthropic") {
        return buildAnthropicRequest(request, model, provider);
    }
    if (provider.protocol === "google") {
        return buildGoogleRequest(request, model);
    }
    if (provider.protocol === "openai-responses") {
        return buildOpenAIResponsesRequest(request, model, provider);
    }
    return buildOpenAIRequest(request, model, provider);
}
