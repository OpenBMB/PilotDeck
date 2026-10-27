import { ModelConfigError } from "../protocol/errors.js";
const adapters = {
    anthropic: { protocol: "anthropic", name: "Anthropic Messages API" },
    google: { protocol: "google", name: "Google Gemini API" },
    openai: { protocol: "openai", name: "OpenAI Chat Completions API" },
    "openai-responses": { protocol: "openai-responses", name: "OpenAI Responses API" },
};
export const ModelProviderRegistry = {
    get(protocol) {
        const adapter = adapters[protocol];
        if (!adapter) {
            throw new ModelConfigError("unsupported_protocol", `Unsupported model protocol ${protocol}.`);
        }
        return adapter;
    },
    list() {
        return Object.values(adapters);
    },
};
