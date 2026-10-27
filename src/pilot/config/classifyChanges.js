export function diffConfigSnapshots(previous, next) {
    return diffValues(previous.config, next.config);
}
export function classifyConfigChanges(changedPaths) {
    const classes = new Set();
    for (const path of changedPaths) {
        classes.add(classifyPath(path));
    }
    return [...classes];
}
export function isRunPolicyOnlyChange(changedPaths) {
    return changedPaths.length > 0 && changedPaths.every(isRunPolicyPath);
}
function isRunPolicyPath(path) {
    return path === "runPolicy" || path.startsWith("runPolicy.");
}
function classifyPath(path) {
    if (path.startsWith("agent.") || path.startsWith("model.")) {
        return "next-request";
    }
    if (path === "extension.includeHookEvents") {
        return "runtime-live";
    }
    if (path.startsWith("extension.")) {
        return "next-runtime";
    }
    if (path.startsWith("router.")) {
        return classifyRouterPath(path);
    }
    if (path.startsWith("alwaysOn.")) {
        return "next-runtime";
    }
    if (path.startsWith("cron.")) {
        return "next-runtime";
    }
    if (path.startsWith("tools.")) {
        return "next-runtime";
    }
    if (path === "modules" || path.startsWith("modules.")) {
        return "restart-required";
    }
    if (path.startsWith("proxy.") || path === "proxy") {
        return "runtime-live";
    }
    if (isRunPolicyPath(path)) {
        return "next-request";
    }
    return "next-runtime";
}
function classifyRouterPath(path) {
    if (path.startsWith("router.scenarios.") ||
        path.startsWith("router.fallback.") ||
        path.startsWith("router.tokenSaver.tiers.") ||
        path === "router.zeroUsageRetry.maxAttempts" ||
        path === "router.zeroUsageRetry.enabled") {
        return "next-request";
    }
    if (path.startsWith("router.tokenSaver.judge")) {
        return "runtime-live";
    }
    if (path === "router.autoOrchestrate.skillExtensionId") {
        return "next-runtime";
    }
    if (path === "router.stats.enabled" ||
        path === "router.customRouter.extensionId") {
        return "restart-required";
    }
    return "next-runtime";
}
function diffValues(left, right, prefix = "") {
    if (Object.is(left, right)) {
        return [];
    }
    if (Array.isArray(left) && Array.isArray(right)) {
        if (left.length !== right.length) {
            return [prefix || "<root>"];
        }
        const changes = [];
        for (let i = 0; i < left.length; i++) {
            changes.push(...diffValues(left[i], right[i], `${prefix}[${i}]`));
        }
        return changes;
    }
    if (!isDiffableObject(left) || !isDiffableObject(right)) {
        return [prefix || "<root>"];
    }
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    const changes = [];
    for (const key of [...keys].sort()) {
        const path = prefix ? `${prefix}.${key}` : key;
        changes.push(...diffValues(left[key], right[key], path));
    }
    return changes;
}
function isDiffableObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
