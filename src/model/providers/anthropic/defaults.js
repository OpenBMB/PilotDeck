export const ANTHROPIC_DEFAULT_CAPABILITIES = {
    supportsToolUse: true,
    supportsStreaming: true,
    supportsParallelToolCalls: false,
    supportsThinking: true,
    supportsJsonSchema: true,
    supportsSystemPrompt: true,
    supportsPromptCache: true,
    maxContextTokens: 200000,
    maxOutputTokens: 32_768,
};
export const ANTHROPIC_DEFAULT_MULTIMODAL = {
    input: ["text", "image"],
    maxImagesPerRequest: 20,
    supportedImageMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
    imageDetail: "auto",
};
