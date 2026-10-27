import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { AlwaysOnError } from "../protocol/errors.js";
/**
 * Picks the first applicable provider in priority order. The registry never
 * reads a "preferred strategy" from configuration; selection is purely
 * automatic per `02-pilotdeck-always-on-rewrite-plan.md` §9.
 */
export class WorkspaceProviderRegistry {
    providers = [];
    add(provider) {
        this.providers.push(provider);
        this.providers.sort((a, b) => a.priority - b.priority);
    }
    list() {
        return this.providers;
    }
    async resolve(projectRoot) {
        for (const provider of this.providers) {
            try {
                if (await provider.isApplicable(projectRoot)) {
                    return provider;
                }
            }
            catch (caughtError) {
                logCaughtError("src/always-on/workspace/WorkspaceProviderRegistry.ts:28 WorkspaceProviderRegistry.resolve", caughtError, {});
                // ignore: try the next provider.
            }
        }
        throw new AlwaysOnError("workspace_unavailable", `no workspace provider applicable for ${projectRoot}.`);
    }
    async prepare(input) {
        const provider = await this.resolve(input.projectRoot);
        const handle = await provider.prepare(input);
        return { handle, provider };
    }
    findById(id) {
        return this.providers.find((entry) => entry.id === id);
    }
}
