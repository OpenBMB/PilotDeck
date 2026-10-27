export function isToolResultRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function isToolResultCount(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export function isToolResultImage(value) {
    return isToolResultRecord(value) && typeof value.mimeType === "string" && typeof value.data === "string"
        && (value.bytes === undefined || isToolResultCount(value.bytes))
        && (value.detail === undefined || value.detail === "auto" || value.detail === "low" || value.detail === "high");
}
