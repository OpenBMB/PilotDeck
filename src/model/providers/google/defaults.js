export const GOOGLE_DEFAULT_CAPABILITIES = {
    supportsToolUse: true,
    supportsStreaming: true,
    supportsParallelToolCalls: true,
    supportsThinking: true,
    supportsJsonSchema: true,
    supportsSystemPrompt: true,
    supportsPromptCache: false,
    maxContextTokens: 1_048_576,
    maxOutputTokens: 32_768,
};
export const GOOGLE_DEFAULT_MULTIMODAL = {
    input: ["text", "image", "audio", "pdf"],
    maxImagesPerRequest: 20,
    supportedImageMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
    imageDetail: "auto",
};
