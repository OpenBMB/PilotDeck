import { TokenAccountingRuntime } from "../context/index.js";
import { createNativeRouterProviderHealthPort, createRegistryRouterModelInvocationPort, createRouterRuntime, } from "../router/index.js";
/**
 * Project-scoped Router composition. It consumes existing model and extension
 * providers but owns RouterRuntime shutdown; provider registries and plugin
 * generations retain their separate lifecycle owners.
 */
export class ProjectRouterRuntimeBundle {
    options;
    router;
    staged = false;
    disposePromise;
    constructor(options) {
        this.options = options;
    }
    stage() {
        if (this.staged) {
            throw new Error("ProjectRouterRuntimeBundle.stage called more than once.");
        }
        if (this.disposePromise) {
            throw new Error("ProjectRouterRuntimeBundle is already disposing.");
        }
        this.staged = true;
        const tokenAccounting = new TokenAccountingRuntime({
            modelConfig: this.options.snapshot.config.model,
        });
        const providerHealth = this.options.createProviderHealth?.({
            now: () => this.options.now().getTime(),
        }) ?? createNativeRouterProviderHealthPort({
            now: () => this.options.now().getTime(),
        });
        const router = createRouterRuntime(this.options.createRouterConfig(this.options.snapshot), {
            ...(this.options.useModelRuntime
                ? { modelRuntime: this.options.model }
                : { modelInvoker: createRegistryRouterModelInvocationPort(this.options.modelProviders) }),
            now: this.options.now,
            customRouterRegistry: this.options.customRouterRegistry,
            loadSkillPrompt: (extensionId) => this.options.extensions.loadSkillPrompt(extensionId),
            events: this.options.createRouterEventBus(),
            telemetry: this.options.telemetry,
            entityObservationSink: this.options.entityObservationSink,
            entityObservationScope: this.options.entityObservationScope,
            ...(this.options.sessionState ? { sessionState: this.options.sessionState } : {}),
            providerHealth,
            ...(this.options.isModelAllowed ? { isModelAllowed: this.options.isModelAllowed } : {}),
            ...(this.options.assertModelAllowed ? { assertModelAllowed: this.options.assertModelAllowed } : {}),
            ...(this.options.judgeInvoker ? { judgeInvoker: this.options.judgeInvoker } : {}),
        });
        this.router = router;
        return { tokenAccounting, router };
    }
    dispose() {
        return this.disposePromise ??= this.router?.shutdown() ?? Promise.resolve();
    }
}
