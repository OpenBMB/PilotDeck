/** Apply turn-owned user choices without replacing application policy rules. */
export function applyAgentPermissionOverrides(config, input) {
    if (input.permissionMode) {
        if (input.permissionMode === "plan" && config.permissionMode !== "plan") {
            config.permissionModeBeforePlan = input.basePermissionMode ?? config.permissionMode;
        }
        config.permissionMode = input.permissionMode;
        config.permissionContext.mode = input.permissionMode;
    }
    if (!input.permissionRules)
        return;
    replaceUserRules(config.permissionContext.rules.allow, input.permissionRules.allow);
    replaceUserRules(config.permissionContext.rules.deny, input.permissionRules.deny);
    replaceUserRules(config.permissionContext.rules.ask, input.permissionRules.ask);
}
export function replaceUserRules(target, incoming) {
    const nonUserRules = target.filter((rule) => rule.source !== "user");
    // Turn input represents an end-user override. It cannot introduce a rule
    // with application-owned provenance into the live permission policy.
    const userRules = (incoming ?? []).filter((rule) => rule.source === "user");
    target.splice(0, target.length, ...nonUserRules, ...userRules);
}
