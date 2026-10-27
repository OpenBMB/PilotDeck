import { logCaughtError } from "../composition/catchLogging.js";
/**
 * Composition owner for the project-runtime leases acquired while building one
 * Agent session. It owns cleanup ordering only: MCP, plugin and project
 * runtime providers retain their existing state and lifecycle owners.
 */
export class GatewaySessionResourceLeaseBundle {
    onCleanupFailure;
    leases = [];
    releasePromise;
    constructor(onCleanupFailure) {
        this.onCleanupFailure = onCleanupFailure;
    }
    add(name, release, options) {
        if (this.releasePromise) {
            throw new Error(`Cannot retain ${name}; Gateway session resources are releasing.`);
        }
        this.leases.push({ name, release, requiresConfirmedCleanup: options?.requiresConfirmedCleanup === true });
    }
    release() {
        if (this.releasePromise)
            return this.releasePromise;
        this.releasePromise = this.releaseAll();
        return this.releasePromise;
    }
    async releaseAll() {
        const failures = [];
        for (const lease of [...this.leases].reverse()) {
            if (lease.requiresConfirmedCleanup && failures.length) {
                failures.push(new Error(`Retained ${lease.name}; dependent resource cleanup is unconfirmed.`));
                continue;
            }
            try {
                await lease.release();
            }
            catch (error) {
                logCaughtError("cli/GatewaySessionResourceLeaseBundle.GatewaySessionResourceLeaseBundle.releaseAll:36", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                failures.push(new Error(`Failed to release ${lease.name}.`, { cause: error }));
            }
        }
        if (failures.length)
            this.onCleanupFailure?.(failures[0]);
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to release Gateway session resources.");
        }
    }
}
