import { logCaughtError } from "../composition/catchLogging.js";
/**
 * Owns resources only while a local Gateway is being constructed. Once boot
 * succeeds, ownership transfers to LocalGatewayLifecycleBundle. Watchers are
 * stopped before provider cleanup so no boot-time callback can create or
 * invalidate state during rollback.
 */
export class LocalGatewayBootstrapBundle {
    cleanups = [];
    watcherStops = [];
    committed = false;
    rollbackPromise;
    own(name, dispose) {
        this.assertMutable();
        this.cleanups.push({ name, dispose });
    }
    ownWatcher(name, stop) {
        this.assertMutable();
        this.watcherStops.push({ name, dispose: stop });
    }
    commit() {
        this.assertMutable();
        this.committed = true;
        this.cleanups.length = 0;
        this.watcherStops.length = 0;
    }
    rollback() {
        if (this.committed)
            return Promise.resolve();
        if (this.rollbackPromise)
            return this.rollbackPromise;
        this.rollbackPromise = this.rollbackResources();
        return this.rollbackPromise;
    }
    async rollbackResources() {
        const failures = [];
        for (const cleanup of this.watcherStops) {
            await this.runCleanup(cleanup, failures);
        }
        for (const cleanup of [...this.cleanups].reverse()) {
            await this.runCleanup(cleanup, failures);
        }
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to roll back local Gateway bootstrap.");
        }
    }
    async runCleanup(cleanup, failures) {
        try {
            await cleanup.dispose();
        }
        catch (error) {
            logCaughtError("cli/LocalGatewayBootstrapBundle.LocalGatewayBootstrapBundle.runCleanup:59", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(new Error(`Failed to roll back ${cleanup.name}.`, { cause: error }));
        }
    }
    assertMutable() {
        if (this.committed) {
            throw new Error("Local Gateway bootstrap is already committed.");
        }
        if (this.rollbackPromise) {
            throw new Error("Local Gateway bootstrap is rolling back.");
        }
    }
}
