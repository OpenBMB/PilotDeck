export const NATIVE_SUPPORTED_USAGE_MODES = Object.freeze(["snapshot", "delta"]);
/** Copy explicit declarations; malformed or missing declarations stay unknown. */
export function copySupportedUsageModes(value) {
    if (!Array.isArray(value) || !Array.from(value).every(mode => mode === "snapshot" || mode === "delta"))
        return undefined;
    return Object.freeze([...new Set(value)]);
}
export function applyCanonicalUsage(previous, next, mode) {
    if (mode === "delta")
        return addUsage(previous ?? {}, next);
    return inheritUsage(previous ?? {}, next);
}
export function aggregateCanonicalUsage(values) {
    let result;
    for (const value of values)
        result = addUsage(result ?? {}, value);
    return result && Object.values(result).some(value => value !== undefined) ? result : undefined;
}
function inheritUsage(previous, next) {
    return {
        inputTokens: next.inputTokens ?? previous.inputTokens,
        outputTokens: next.outputTokens ?? previous.outputTokens,
        cacheReadTokens: next.cacheReadTokens ?? previous.cacheReadTokens,
        cacheWriteTokens: next.cacheWriteTokens ?? previous.cacheWriteTokens,
        totalTokens: next.totalTokens ?? previous.totalTokens,
        nativeCost: next.nativeCost ?? previous.nativeCost,
    };
}
function addUsage(previous, next) {
    return {
        inputTokens: add(previous.inputTokens, next.inputTokens),
        outputTokens: add(previous.outputTokens, next.outputTokens),
        cacheReadTokens: add(previous.cacheReadTokens, next.cacheReadTokens),
        cacheWriteTokens: add(previous.cacheWriteTokens, next.cacheWriteTokens),
        totalTokens: add(previous.totalTokens, next.totalTokens),
        nativeCost: add(previous.nativeCost, next.nativeCost),
    };
}
function add(previous, next) {
    if (previous === undefined && next === undefined)
        return undefined;
    return (previous ?? 0) + (next ?? 0);
}
