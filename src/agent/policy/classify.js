export const COUNTED_TOOL_ERROR_CODES = new Set([
    "tool_execution_failed",
    "tool_unavailable",
    "setup_required",
]);
export function resolveToolUnit(toolName, limits) {
    if (Object.hasOwn(limits, toolName)) {
        return { unit: toolName, limit: limits[toolName] };
    }
    let match;
    for (const [unit, limit] of Object.entries(limits)) {
        if (!unit.endsWith("__") || !toolName.startsWith(unit))
            continue;
        if (!match || unit.length > match.unit.length)
            match = { unit, limit };
    }
    return match;
}
export function toolLabel(unit, labels) {
    if (labels && Object.hasOwn(labels, unit))
        return labels[unit];
    return unit;
}
export function isCountedToolFailure(result) {
    return result.type === "error" && COUNTED_TOOL_ERROR_CODES.has(result.error.code);
}
