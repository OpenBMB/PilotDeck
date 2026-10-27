import { logCaughtError } from "../composition/catchLogging.js";
export class PilotDeckServerShutdownBundle {
    options;
    stopPromise;
    constructor(options) {
        this.options = options;
    }
    stop() {
        if (this.stopPromise)
            return this.stopPromise;
        this.stopPromise = this.stopResources();
        return this.stopPromise;
    }
    async stopResources() {
        const failures = [];
        await this.stopStep(() => this.options.automation.stop(), failures);
        await this.stopStep(this.options.closeServer, failures);
        await this.stopStep(async () => {
            await this.options.flushChannelState();
            this.options.log(`[telemetry] shutdown snapshot ${JSON.stringify(this.options.telemetry.snapshot())}`);
        }, failures);
        await this.stopStep(() => this.options.disposeGateway(), failures);
        await this.stopStep(() => this.options.telemetry.shutdown(), failures);
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "PilotDeck server shutdown failed.");
        }
    }
    async stopStep(stop, failures) {
        try {
            await stop();
        }
        catch (error) {
            logCaughtError("cli/PilotDeckServerShutdownBundle.PilotDeckServerShutdownBundle.stopStep:50", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(error);
        }
    }
}
