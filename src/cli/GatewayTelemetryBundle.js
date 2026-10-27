import { logCaughtError } from "../composition/catchLogging.js";
import { TelemetryObserverRegistry, createObservingTelemetryClient, createTelemetryCollector, } from "../telemetry/index.js";
/**
 * Application-owned composition for live telemetry. Durable Session events
 * remain separate; this bundle only owns the observer carrier and a native
 * collector that it created itself.
 */
export class GatewayTelemetryBundle {
    observers;
    client;
    base;
    ownsBase;
    disposePromise;
    constructor(options) {
        this.observers = new TelemetryObserverRegistry({ observation: options.observation });
        this.ownsBase = options.telemetry === undefined;
        this.base = options.telemetry
            ?? (options.createCollector ?? createTelemetryCollector)({
                env: options.env,
                pilotHome: options.pilotHome,
            });
        this.client = createObservingTelemetryClient(this.base, this.observers);
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposePromise = this.disposeResources();
        return this.disposePromise;
    }
    async disposeResources() {
        const failures = [];
        try {
            await this.observers.dispose();
        }
        catch (error) {
            logCaughtError("cli/GatewayTelemetryBundle.GatewayTelemetryBundle.disposeResources:53", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            throw error;
        }
        if (this.ownsBase) {
            try {
                await this.base.shutdown();
            }
            catch (error) {
                logCaughtError("cli/GatewayTelemetryBundle.GatewayTelemetryBundle.disposeResources:59", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                failures.push(error);
            }
        }
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to dispose Gateway telemetry.");
        }
    }
}
