export const OPENAI_DEFAULT_CAPABILITIES = {
    supportsToolUse: true,
    supportsStreaming: true,
    supportsParallelToolCalls: true,
    supportsThinking: true,
    supportsJsonSchema: true,
    supportsSystemPrompt: true,
    supportsPromptCache: false,
    maxContextTokens: 128000,
    maxOutputTokens: 32_768,
};
export const OPENAI_DEFAULT_MULTIMODAL = {
    input: ["text", "image"],
    maxImagesPerRequest: 20,
    supportedImageMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
    imageDetail: "auto",
};
