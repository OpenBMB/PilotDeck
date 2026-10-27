import { logCaughtError } from "../composition/catchLogging.js";
import { listCommands } from "../gateway/dialog/commands.js";
/**
 * Gateway consumer for one frozen extension command contribution generation.
 * PluginRuntime remains the generation and lease owner; this bundle only
 * projects that generation into a read-only command-list response.
 */
export class GatewayCommandCatalogBundle {
    options;
    providers;
    warn;
    constructor(options) {
        this.options = options;
        this.providers = { listCommands, ...options.providers };
        this.warn = options.warn ?? ((message, error) => console.warn(message, error));
    }
    async commandsList(input) {
        const projectKey = await this.options.resolveProjectKey(input.projectKey);
        const runtime = this.options.resolveRuntime(projectKey);
        await runtime.pluginRuntime.refresh();
        const lease = runtime.pluginRuntime.acquireCommandCatalog();
        let releaseBinding;
        try {
            releaseBinding = this.options.retainBinding?.(projectKey, runtime, lease.contributions);
            return await this.providers.listCommands({ ...input, projectKey }, this.options.pilotHome, lease.contributions.commands);
        }
        finally {
            await this.release(lease, releaseBinding);
        }
    }
    async release(lease, releaseBinding) {
        try {
            await lease.release();
            await releaseBinding?.();
        }
        catch (error) {
            // A retired plugin disposer belongs to this short-lived catalog consumer.
            // Preserve the built response but retain the diagnostic for operators.
            logCaughtError("cli/GatewayCommandCatalogBundle.ts:68", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.warn("[pilotdeck] failed to release extension command catalog lease:", error) });
        }
    }
}
