import { logCaughtError } from "../composition/catchLogging.js";
/**
 * Temporary owner for the CLI server boot sequence.
 *
 * Before commit, it guarantees that a failed server/channel startup drains
 * automation, the local Gateway, and telemetry in dependency order. After
 * commit, the existing server shutdown bundle is the only lifecycle owner.
 */
export class PilotDeckServerBootstrapBundle {
    options;
    committed = false;
    rollbackPromise;
    constructor(options) {
        this.options = options;
    }
    async startAutomation() {
        try {
            await this.options.automation.start();
        }
        catch (error) {
            logCaughtError("cli/PilotDeckServerBootstrapBundle.PilotDeckServerBootstrapBundle.startAutomation:24", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            await this.rollback();
            throw error;
        }
    }
    async run(operation) {
        this.assertActive();
        try {
            return await operation();
        }
        catch (error) {
            logCaughtError("cli/PilotDeckServerBootstrapBundle.PilotDeckServerBootstrapBundle.run:34", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            await this.rollback();
            throw error;
        }
    }
    commit() {
        this.assertActive();
        this.committed = true;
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
        await this.cleanup("[pilotdeck] automation cleanup after server boot failure failed:", () => this.options.automation.stop());
        await this.cleanup("[pilotdeck] gateway cleanup after server boot failure failed:", this.options.disposeGateway);
        await this.cleanup("[pilotdeck] telemetry cleanup after server boot failure failed:", () => this.options.telemetry.shutdown());
    }
    async cleanup(message, dispose) {
        try {
            await dispose();
        }
        catch (error) {
            logCaughtError("cli/PilotDeckServerBootstrapBundle.ts:65", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.options.warn(message, error) });
        }
    }
    assertActive() {
        if (this.committed) {
            throw new Error("PilotDeck server bootstrap is already committed.");
        }
        if (this.rollbackPromise) {
            throw new Error("PilotDeck server bootstrap is rolling back.");
        }
    }
}
