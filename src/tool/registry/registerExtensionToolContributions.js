import { logCatch } from "../catchLogging.js";
import { ToolRegistry, } from "./ToolRegistry.js";
/**
 * Registers one frozen extension generation in a session-owned registry.
 *
 * ToolRegistry remains the sole model-schema source. This adapter only adds
 * selected definitions to that registry and returns its exact registration
 * handles, so a failed contribution set can be rolled back without mutating
 * the project registry or another Agent scope.
 */
export function registerExtensionToolContributions(registry, extension) {
    const contributions = extension.listToolContributions?.() ?? [];
    const ordered = contributions
        .slice()
        .sort((left, right) => left.tool.name.localeCompare(right.tool.name) || (left.namespace ?? "").localeCompare(right.namespace ?? ""));
    const registrations = [];
    try {
        for (const contribution of ordered) {
            const name = contribution.tool.name;
            if (registry.has(name) || registry.getUnavailable(name)) {
                throw new Error(`Extension tool "${name}" from ${contribution.namespace ?? "an unnamed extension"} conflicts with an existing tool or unavailable capability.`);
            }
            registrations.push(registry.register(contribution.tool));
        }
        return registrations;
    }
    catch (error) {
        logCatch("warn", "tool.registry.registerExtensionToolContributions.registerExtensionToolContributions.catch37", error);
        for (const registration of registrations.reverse())
            registration.dispose();
        throw error;
    }
}
/**
 * Preflight extension tools against the same availability contract used by
 * builtin tools, then register the available definitions in the final
 * session registry. No intermediate registry owns the resulting handles.
 */
export async function registerAvailableExtensionToolContributions(registry, extension, context) {
    const contributions = orderedContributions(extension);
    preflightContributions(registry, contributions);
    const unavailable = [];
    const available = [];
    const checks = new Map();
    for (const contribution of contributions) {
        const availability = await resolveAvailability(contribution.tool, context, checks);
        if (availability.ok) {
            available.push(contribution);
        }
        else {
            unavailable.push({
                diagnostic: {
                    toolName: contribution.tool.name,
                    code: availability.code,
                    reason: availability.reason,
                },
                aliases: contribution.tool.aliases ?? [],
            });
        }
    }
    const registrations = [];
    try {
        for (const contribution of available)
            registrations.push(registry.register(contribution.tool));
    }
    catch (error) {
        logCatch("warn", "tool.registry.registerExtensionToolContributions.registerAvailableExtensionToolContributions.catch83", error);
        for (const registration of registrations.reverse())
            registration.dispose();
        throw error;
    }
    for (const entry of unavailable)
        registry.markUnavailable(entry.diagnostic, entry.aliases);
    return { registrations, unavailable: unavailable.map((entry) => entry.diagnostic) };
}
function orderedContributions(extension) {
    return (extension.listToolContributions?.() ?? [])
        .slice()
        .sort((left, right) => left.tool.name.localeCompare(right.tool.name) || (left.namespace ?? "").localeCompare(right.namespace ?? ""));
}
function preflightContributions(registry, contributions) {
    const staged = new ToolRegistry();
    for (const contribution of contributions) {
        const names = [contribution.tool.name, ...(contribution.tool.aliases ?? [])];
        for (const name of names) {
            if (registry.has(name) || registry.getUnavailable(name)) {
                throw new Error(`Extension tool "${name}" from ${contribution.namespace ?? "an unnamed extension"} conflicts with an existing tool or unavailable capability.`);
            }
        }
        // Validate collisions among the frozen extension generation before any
        // real session registration is mutated.
        staged.register(contribution.tool);
    }
}
async function resolveAvailability(tool, context, checks) {
    if (!tool.checkAvailability)
        return { ok: true };
    let pending = checks.get(tool.checkAvailability);
    if (!pending) {
        pending = Promise.resolve()
            .then(() => tool.checkAvailability(context))
            .catch((error) => {
            logCatch("warn", "tool.registry.registerExtensionToolContributions.resolveAvailability.catch125", error);
            return ({
                ok: false,
                code: "failed_check",
                reason: error instanceof Error ? error.message : String(error),
            });
        });
        checks.set(tool.checkAvailability, pending);
    }
    return pending;
}
