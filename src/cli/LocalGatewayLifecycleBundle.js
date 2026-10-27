import { logCaughtError } from "../composition/catchLogging.js";
export class LocalGatewayLifecycleBundle {
    options;
    disposePromise;
    constructor(options) {
        this.options = options;
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposePromise = this.disposeResources();
        return this.disposePromise;
    }
    async disposeResources() {
        // Admission and watcher failures retain dependent resources for diagnosis.
        const stopResults = await Promise.allSettled([
            this.disposeStep("[pilotdeck] failed to dispose local Gateway:", () => this.options.gateway.disposeAsync
                ? this.options.gateway.disposeAsync("local_gateway_disposed")
                : this.options.gateway.dispose?.("local_gateway_disposed")),
            this.disposeStep("[pilotdeck] failed to stop config watching:", this.options.stopConfigWatching),
            this.disposeStep("[pilotdeck] failed to stop extension watching:", this.options.stopExtensionWatching),
            this.disposeStep("[pilotdeck] failed to dispose Gateway runtime refresh:", () => this.options.disposeRuntimeRefresh?.()),
        ]);
        this.requireSuccess(stopResults);
        await this.disposeStep("[pilotdeck] failed to drain Gateway startup:", () => this.options.drainStartup?.());
        const drains = await Promise.allSettled([this.disposeStep("[pilotdeck] failed to stop background subagents:", () => this.options.registry.stopBackgroundSubagents?.()), this.disposeStep("[pilotdeck] failed to dispose continuable subagents:", () => this.options.subagentManager.dispose("local_gateway_disposed"))]);
        this.requireSuccess(drains);
        await this.disposeStep("[pilotdeck] failed to dispose subagent providers:", () => this.options.subagentProviders.dispose());
        await this.disposeStep("[pilotdeck] failed to shut down session router:", () => this.options.router?.shutdown());
        await this.disposeStep("[pilotdeck] failed to dispose per-session MCP runtimes:", () => this.options.registry.disposeSessionMcpRuntimes());
        await this.disposeStep("[pilotdeck] failed to dispose project runtimes:", () => this.options.registry.disposeProjectRuntimes());
        await this.disposeStep("[pilotdeck] failed to dispose session execution provider:", () => this.options.sessionExecutionProvider?.dispose());
        await this.disposeStep("[pilotdeck] failed to dispose Gateway telemetry:", () => this.options.telemetry.dispose());
    }
    async disposeStep(message, dispose) {
        const observation = this.options.observation;
        const observe = (phase) => observation?.record("lifecycle", "gateway.shutdown", { entityChange: {
                entity: { type: "gateway.shutdown", id: message, owner: "LocalGatewayLifecycleBundle", scope: "process" }, action: "dispose", phase,
            } });
        observe("started");
        try {
            await dispose();
            observe("confirmed");
        }
        catch (error) {
            observe("result_unknown");
            logCaughtError("cli/LocalGatewayLifecycleBundle.ts:92", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.options.warn(message, error) });
            throw error;
        }
    }
    requireSuccess(results) {
        const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
        if (failures.length)
            throw new AggregateError(failures, "Local Gateway shutdown could not be confirmed.");
    }
}
