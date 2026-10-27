export function matchHookCondition(condition, input) {
    if (!condition) {
        return true;
    }
    const parsed = /^([A-Za-z0-9_.:-]+)(?:\((.*)\))?$/.exec(condition.trim());
    if (!parsed) {
        return false;
    }
    const [, expectedTool, pattern] = parsed;
    if (expectedTool && input.toolName && !sameToolName(expectedTool, input.toolName)) {
        return false;
    }
    if (!pattern || pattern === "*") {
        return true;
    }
    return JSON.stringify(input.toolInput ?? {}).includes(pattern.replace(/\*/g, ""));
}
function sameToolName(left, right) {
    return normalizeToolName(left) === normalizeToolName(right);
}
function normalizeToolName(value) {
    return value.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
}
