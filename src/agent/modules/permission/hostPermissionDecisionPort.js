/** PermissionDecisionPort consumer backed by a host-owned permission module. */
export function createHostPermissionDecisionPort(callModule, binding, options = {}) {
    const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
    return {
        async decide(tool, input, context, toolCallId) {
            const response = await callModule({
                ...binding,
                requestId: `permission-decide-${uuid()}`,
                module: "permission",
                payload: {
                    operation: "decide",
                    tool: serializeToolDescriptor(tool, input),
                    input,
                    context: serializePermissionContext(context),
                    toolCallId,
                },
            });
            if (!response.ok) {
                const failure = new Error(String(response.error?.message ?? response.code ?? "Permission module failed."));
                failure.code = response.code;
                throw failure;
            }
            const decision = response.payload?.decision;
            if (!isPermissionDecision(decision)) {
                const failure = new Error("Permission module response must contain a valid decision.");
                failure.code = "INVALID_PERMISSION_RESPONSE";
                throw failure;
            }
            return decision;
        },
    };
}
function serializeToolDescriptor(tool, input) {
    return {
        name: tool.name,
        description: tool.description,
        kind: tool.kind,
        ...(tool.requiredRuntimeCapabilities
            ? { requiredRuntimeCapabilities: [...tool.requiredRuntimeCapabilities] }
            : {}),
        inputSchema: tool.inputSchema,
        readOnly: tool.isReadOnly(input),
        requiresUserInteraction: tool.requiresUserInteraction?.(input) ?? false,
    };
}
function serializePermissionContext(context) {
    return {
        sessionId: context.sessionId,
        turnId: context.turnId,
        cwd: context.cwd,
        permissionMode: context.permissionMode,
        permissionContext: context.permissionContext,
        runMode: context.runMode,
        currentToolCallId: context.currentToolCallId,
    };
}
function isPermissionDecision(value) {
    if (!value || typeof value !== "object")
        return false;
    const decision = value;
    if (!decision.reason || typeof decision.reason !== "object")
        return false;
    if (decision.type === "allow")
        return true;
    if (decision.type === "deny" || decision.type === "cancel")
        return typeof decision.message === "string";
    if (decision.type === "ask")
        return Boolean(decision.request && typeof decision.request === "object");
    return false;
}
