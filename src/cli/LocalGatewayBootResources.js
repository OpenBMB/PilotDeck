import { LocalGatewayBootstrapBundle } from "./LocalGatewayBootstrapBundle.js";
import { LocalGatewayLifecycleBundle } from "./LocalGatewayLifecycleBundle.js";
/**
 * Native application composition for resources acquired while booting a local
 * Gateway. It records each resource when it is acquired, so bootstrap failure
 * and steady-state shutdown share one explicit ownership inventory.
 *
 * This bundle owns neither Gateway turn state nor project/session state. It
 * only transfers already-created provider ownership from bootstrap rollback to
 * LocalGatewayLifecycleBundle after a successful composition.
 */
export class LocalGatewayBootResources {
    bootstrap;
    warn;
    telemetry;
    subagentRuntime;
    registry;
    sessionExecutionProvider;
    router;
    runtimeRefresh;
    stopConfigWatching;
    stopExtensionWatching;
    committed = false;
    startupTasks = [];
    observation;
    constructor(options) {
        this.observation = options.observation;
        this.observe("boot", "started");
        this.bootstrap = options.bootstrap ?? new LocalGatewayBootstrapBundle();
        this.warn = options.warn;
    }
    ownTelemetry(telemetry) {
        this.assertVacant("Gateway telemetry", this.telemetry);
        this.bootstrap.own("Gateway telemetry", () => telemetry.dispose());
        this.telemetry = telemetry;
    }
    ownSubagentRuntime(subagentRuntime) {
        this.assertVacant("subagent runtime", this.subagentRuntime);
        this.bootstrap.own("subagent runtime", () => subagentRuntime.dispose("local_gateway_bootstrap_failed"));
        this.subagentRuntime = subagentRuntime;
    }
    ownRegistry(registry) {
        this.assertVacant("project runtime registry", this.registry);
        this.bootstrap.own("project runtimes", () => registry.disposeProjectRuntimes());
        this.bootstrap.own("per-session MCP runtimes", () => registry.disposeSessionMcpRuntimes());
        this.registry = registry;
    }
    ownSessionExecutionProvider(provider) {
        this.assertVacant("session execution provider", this.sessionExecutionProvider);
        this.bootstrap.own("session execution provider", () => provider.dispose());
        this.sessionExecutionProvider = provider;
    }
    ownConfigWatcher(stop) {
        this.assertVacant("config watcher", this.stopConfigWatching);
        this.bootstrap.ownWatcher("config watcher", stop);
        this.stopConfigWatching = stop;
    }
    ownExtensionWatcher(stop) {
        this.assertVacant("extension watcher", this.stopExtensionWatching);
        this.bootstrap.ownWatcher("extension watcher", stop);
        this.stopExtensionWatching = stop;
    }
    ownRuntimeRefresh(runtimeRefresh) {
        this.assertVacant("Gateway runtime refresh", this.runtimeRefresh);
        this.bootstrap.own("Gateway runtime refresh", () => runtimeRefresh.dispose());
        this.runtimeRefresh = runtimeRefresh;
    }
    ownRouter(router) {
        this.assertVacant("session router", this.router);
        this.bootstrap.own("session router", () => router.shutdown());
        this.router = router;
    }
    ownStartup(task) {
        this.assertVacant("startup task", undefined);
        this.startupTasks.push(task);
        this.bootstrap.own("startup task", () => task.then(() => { }));
        void task.catch(error => this.warn("[pilotdeck] Gateway startup task failed:", error));
    }
    async rollback() {
        this.observe("rollback", "started");
        try {
            await this.bootstrap.rollback();
            this.observe("rollback", "confirmed");
        }
        catch (error) {
            this.observe("rollback", "result_unknown");
            throw error;
        }
    }
    commit(input) {
        if (this.committed) {
            throw new Error("Local Gateway boot resources are already committed.");
        }
        const resources = this.requireCompleteInventory();
        this.bootstrap.commit();
        this.committed = true;
        this.observe("boot", "confirmed");
        return new LocalGatewayLifecycleBundle({
            observation: this.observation,
            gateway: input.gateway,
            drainStartup: async () => {
                const results = await Promise.allSettled(this.startupTasks);
                const errors = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
                if (errors.length)
                    throw new AggregateError(errors, "Gateway startup did not complete.");
            },
            subagentManager: resources.subagentRuntime.manager,
            subagentProviders: resources.subagentRuntime.providers,
            router: resources.router,
            registry: resources.registry,
            sessionExecutionProvider: resources.sessionExecutionProvider,
            telemetry: resources.telemetry,
            stopConfigWatching: resources.stopConfigWatching,
            stopExtensionWatching: resources.stopExtensionWatching,
            disposeRuntimeRefresh: () => resources.runtimeRefresh.dispose(),
            warn: this.warn,
        });
    }
    observe(action, phase) {
        this.observation?.record("lifecycle", "gateway.boot", { entityChange: {
                entity: { type: "gateway.boot", id: this.observation.correlation.operationId ?? this.observation.correlation.traceId,
                    owner: "LocalGatewayBootResources", scope: "process" }, action, phase,
            } });
    }
    assertVacant(name, resource) {
        if (this.committed) {
            throw new Error(`Cannot register ${name}; local Gateway boot resources are already committed.`);
        }
        if (resource !== undefined) {
            throw new Error(`Local Gateway boot resource is already registered: ${name}.`);
        }
    }
    requireCompleteInventory() {
        const missing = [
            this.telemetry ? undefined : "Gateway telemetry",
            this.subagentRuntime ? undefined : "subagent runtime",
            this.registry ? undefined : "project runtime registry",
            this.router ? undefined : "session router",
            this.runtimeRefresh ? undefined : "Gateway runtime refresh",
            this.stopConfigWatching ? undefined : "config watcher",
            this.stopExtensionWatching ? undefined : "extension watcher",
        ].filter((name) => name !== undefined);
        if (missing.length > 0) {
            throw new Error(`Local Gateway boot is missing owned resources: ${missing.join(", ")}.`);
        }
        return {
            telemetry: this.telemetry,
            subagentRuntime: this.subagentRuntime,
            registry: this.registry,
            ...(this.sessionExecutionProvider ? { sessionExecutionProvider: this.sessionExecutionProvider } : {}),
            router: this.router,
            runtimeRefresh: this.runtimeRefresh,
            stopConfigWatching: this.stopConfigWatching,
            stopExtensionWatching: this.stopExtensionWatching,
        };
    }
}
