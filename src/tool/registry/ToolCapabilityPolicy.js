export function createToolCapabilityPolicy(options) {
    const allowedTools = new Set(options.allowedTools);
    const allowAll = allowedTools.has("*");
    const disallowedTools = new Set(options.disallowedTools ?? []);
    const runtimeCapabilities = new Set(options.runtimeCapabilities ?? []);
    return {
        evaluate(tool) {
            if (disallowedTools.has(tool.name)) {
                return { allowed: false, reason: "tool_not_allowed" };
            }
            if (!allowAll && !allowedTools.has(tool.name)) {
                return { allowed: false, reason: "tool_not_allowed" };
            }
            for (const capability of tool.requiredRuntimeCapabilities ?? []) {
                if (!runtimeCapabilities.has(capability)) {
                    return {
                        allowed: false,
                        reason: "missing_runtime_capability",
                        capability,
                    };
                }
            }
            return { allowed: true };
        },
    };
}
