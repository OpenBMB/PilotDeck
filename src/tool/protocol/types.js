import { parseAgentRunMode } from "../../agent/protocol/input.js";
import { isPermissionMode } from "../../permission/protocol/types.js";
/** Validate closed options at a ToolPort boundary without inspecting host service objects. */
export function assertPilotDeckToolContextOptions(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        throw new Error("Invalid tool context.");
    const context = value;
    const permission = context.permissionContext;
    if (!isPermissionMode(context.permissionMode) || !permission || typeof permission !== "object"
        || Array.isArray(permission) || !isPermissionMode(permission.mode)) {
        throw new Error("Invalid tool permission mode.");
    }
    if (context.runMode !== undefined && parseAgentRunMode(context.runMode) === undefined) {
        throw new Error("Invalid tool run mode.");
    }
    // Negative integer budgets retain the native applyResultSizeLimit opt-out.
    if (context.maxResultBytes !== undefined && (typeof context.maxResultBytes !== "number"
        || !Number.isSafeInteger(context.maxResultBytes)))
        throw new Error("Invalid tool result byte budget.");
}
