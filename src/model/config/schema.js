export function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function isModelProtocol(value) {
    return value === "anthropic" || value === "openai" || value === "openai-responses" || value === "google";
}
