import { logCaughtError } from "../composition/catchLogging.js";
/**
 * Application-owned, generation-scoped memory maintenance coordinator.
 *
 * The WeakMap intentionally keys by the exact published runtime object: a
 * reload may replace a project while old sessions drain, and maintenance
 * requests must never transfer between those two provider generations.
 */
export class ProjectMemoryMaintenanceController {
    options;
    states = new WeakMap();
    onDiagnostic;
    constructor(options) {
        this.options = options;
        this.onDiagnostic = options.onDiagnostic ?? ((message, error) => {
            // eslint-disable-next-line no-console
            console.warn(message, error instanceof Error ? error.message : error ?? "");
        });
    }
    schedule(projectKey) {
        this.scheduleRuntime(this.options.resolveRuntime(projectKey));
    }
    scheduleRuntime(runtime) {
        const service = runtime.memoryService;
        if (!service || runtime.memoryMaintenanceSignal?.aborted)
            return;
        let state = this.states.get(runtime);
        if (!state) {
            state = { requested: false };
            this.states.set(runtime, state);
            const capturedState = state;
            runtime.memoryMaintenanceSignal?.addEventListener("abort", () => {
                capturedState.requested = false;
            }, { once: true });
        }
        state.requested = true;
        if (state.inFlight)
            return;
        this.run(runtime, service, state);
    }
    run(runtime, service, state) {
        state.inFlight = (async () => {
            while (state.requested && !runtime.memoryMaintenanceSignal?.aborted) {
                state.requested = false;
                try {
                    if (runtime.withIndependentMemoryOperation) {
                        await runtime.withIndependentMemoryOperation({
                            projectRoot: runtime.projectRoot,
                            reason: "scheduled",
                            signal: runtime.memoryMaintenanceSignal,
                        }, (scope) => service.runDueScheduledMaintenance("scheduled", scope));
                    }
                    else {
                        if (runtime.memoryMaintenanceRequiresScope) {
                            throw new Error("Native memory maintenance requires independent operation admission.");
                        }
                        await service.runDueScheduledMaintenance("scheduled");
                    }
                    this.options.telemetry.trackFeatureLoopStage({
                        module: "memory",
                        ownerModule: "memory",
                        executionKind: "memory",
                        phase: "maintenance",
                        loopStage: "module_event",
                        outcome: "success",
                        metadata: {
                            phase: "maintenance_completed",
                        },
                    });
                }
                catch (error) {
                    logCaughtError("cli/ProjectMemoryMaintenanceController.ts:96", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.onDiagnostic(`[pilotdeck] memory maintenance failed for project ${runtime.projectRoot}:`, error) });
                    this.options.telemetry.trackError(error, {
                        module: "memory",
                        ownerModule: "memory",
                        executionKind: "memory",
                        phase: "maintenance",
                        loopStage: "loop_end",
                        errorCategory: "loop_error",
                        code: error instanceof Error ? error.name : "UnknownError",
                    });
                }
            }
        })().finally(() => {
            state.inFlight = undefined;
            // A request can arrive after the loop observes an empty queue but before
            // this settlement callback. Resume the same runtime generation directly.
            if (state.requested && !runtime.memoryMaintenanceSignal?.aborted)
                this.run(runtime, service, state);
        });
    }
}
