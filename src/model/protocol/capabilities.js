export const DEFAULT_MODEL_CAPABILITIES = {
    supportsToolUse: false,
    supportsStreaming: true,
    supportsParallelToolCalls: false,
    supportsThinking: true,
    supportsJsonSchema: false,
    supportsSystemPrompt: true,
    supportsPromptCache: false,
    maxContextTokens: 8192,
    maxOutputTokens: 32_768,
};
export function mergeCapabilities(defaults, overrides) {
    return {
        ...defaults,
        ...(overrides ?? {}),
    };
}
