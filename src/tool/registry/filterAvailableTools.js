import { logCatch } from "../catchLogging.js";
import { ToolRegistry } from "./ToolRegistry.js";
export async function filterAvailableTools(registry, context) {
    const filtered = new ToolRegistry();
    const unavailable = [];
    for (const { diagnostic, aliases } of registry.listUnavailableEntries()) {
        filtered.markUnavailable(diagnostic, aliases);
        unavailable.push(diagnostic);
    }
    const checkCache = new Map();
    for (const tool of registry.listAll()) {
        const availability = await resolveToolAvailability(tool, context, checkCache);
        if (availability.ok) {
            filtered.register(tool);
            if (registry.isHidden(tool.name))
                filtered.hide(tool.name);
            continue;
        }
        const diagnostic = {
            toolName: tool.name,
            code: availability.code,
            reason: availability.reason,
        };
        unavailable.push(diagnostic);
        const marked = diagnostic;
        filtered.markUnavailable(marked, tool.aliases);
    }
    return { registry: filtered, unavailable };
}
async function resolveToolAvailability(tool, context, cache) {
    const check = tool.checkAvailability;
    if (!check) {
        return { ok: true };
    }
    let promise = cache.get(check);
    if (!promise) {
        promise = Promise.resolve()
            .then(() => check(context))
            .catch((error) => {
            logCatch("warn", "tool.registry.filterAvailableTools.resolveToolAvailability.catch67", error);
            return ({
                ok: false,
                code: "failed_check",
                reason: error instanceof Error ? error.message : String(error),
            });
        });
        cache.set(check, promise);
    }
    return promise;
}
