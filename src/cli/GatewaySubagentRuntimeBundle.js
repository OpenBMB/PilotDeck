import { logCaughtError } from "../composition/catchLogging.js";
import { AgentRegistry, SubagentSessionHost, SubagentContinuationManager, SubagentProviderRegistry, createSidecarSubagentProvider, } from "../agent/index.js";
import { SessionSubagentContinuationBundle } from "./SessionSubagentContinuationBundle.js";
/**
 * Host application composition for continuable subagents.
 *
 * The manager remains the sole child-activation owner, the host remains the
 * sole child-session constructor, and each Agent scope owns its own tool
 * registration. This bundle only wires the sidecar provider family together.
 */
export class GatewaySubagentRuntimeBundle {
    agents;
    providers;
    host;
    manager;
    continuations;
    disposePromise;
    constructor(options = {}) {
        this.agents = new AgentRegistry({ name: options.agentRegistryName ?? "local-gateway-agents" });
        this.providers = new SubagentProviderRegistry();
        const sidecarProvider = createSidecarSubagentProvider();
        this.providers.register(sidecarProvider.name, sidecarProvider, {
            dispose: (provider) => provider.dispose?.(),
        });
        this.host = new SubagentSessionHost({ onCleanupError: options.onCleanupError });
        this.manager = new SubagentContinuationManager({
            agents: this.agents,
            providers: this.providers,
            host: this.host,
            uuid: options.uuid,
        });
        this.continuations = {
            provider: sidecarProvider.name,
            host: this.host,
            manager: this.manager,
            providers: this.providers,
        };
        const sessionConsumer = new SessionSubagentContinuationBundle({
            runtime: this.continuations,
        });
        this.host.setChildConfigurator((input) => sessionConsumer.attach({
            handle: input.handle,
            config: input.config,
            dependencies: input.dependencies,
            projectStorage: input.projectStorage,
            agentLoopFactory: input.agentLoopFactory,
            testAgentLoopFactory: input.testAgentLoopFactory,
            collectFileArtifacts: input.collectFileArtifacts,
        }));
    }
    /** Boot rollback owner: drain active children before provider disposal. */
    dispose(reason = "gateway_subagent_runtime_disposed") {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposePromise = this.disposeResources(reason);
        return this.disposePromise;
    }
    async disposeResources(reason) {
        const failures = [];
        try {
            await this.manager.dispose(reason);
        }
        catch (error) {
            logCaughtError("cli/GatewaySubagentRuntimeBundle.GatewaySubagentRuntimeBundle.disposeResources:82", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(error);
        }
        try {
            await this.providers.dispose();
        }
        catch (error) {
            logCaughtError("cli/GatewaySubagentRuntimeBundle.GatewaySubagentRuntimeBundle.disposeResources:87", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(error);
        }
        try {
            await this.agents.dispose();
        }
        catch (error) {
            logCaughtError("cli/GatewaySubagentRuntimeBundle.GatewaySubagentRuntimeBundle.disposeResources:92", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            failures.push(error);
        }
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to dispose Gateway subagent runtime.");
        }
    }
}
