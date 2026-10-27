import { AgentScopeLiveEventBus, } from "./AgentScopeLiveEventBus.js";
import { ScopedServiceRegistry, createScopedServiceToken, } from "./ScopedServiceRegistry.js";
import { logLoopCatch } from "../loop/catchLogging.js";
export const AGENT_RUNTIME_SCOPE_TOKENS = Object.freeze({
    router: createScopedServiceToken("agent.router"),
    permission: createScopedServiceToken("agent.permission"),
    interactionPolicy: createScopedServiceToken("agent.interaction-policy"),
    interactionDeadlinePolicy: createScopedServiceToken("agent.interaction-deadline-policy"),
    interactionReconnect: createScopedServiceToken("agent.interaction-reconnect"),
    toolRegistry: createScopedServiceToken("agent.tool-registry"),
    toolScheduler: createScopedServiceToken("agent.tool-scheduler"),
    toolRuntime: createScopedServiceToken("agent.tool-runtime"),
    context: createScopedServiceToken("agent.context"),
    lifecycle: createScopedServiceToken("agent.lifecycle"),
    promptContributions: createScopedServiceToken("agent.prompt-contributions"),
    elicitation: createScopedServiceToken("agent.elicitation"),
    subagentProvider: createScopedServiceToken("agent.subagent-provider"),
    subagentProviders: createScopedServiceToken("agent.subagent-providers"),
});
export class AgentRuntimeScope {
    registry;
    services;
    liveEvents;
    inheritedLeases;
    parent;
    disposePromise;
    children = new Set();
    effects = new Set();
    constructor(registry, services, liveEvents, inheritedLeases = [], parent) {
        this.registry = registry;
        this.services = services;
        this.liveEvents = liveEvents;
        this.inheritedLeases = inheritedLeases;
        this.parent = parent;
    }
    static createRoot(services, options = {}) {
        const registry = new ScopedServiceRegistry({ name: options.name ?? "agent-runtime" });
        registerServices(registry, services, options);
        return new AgentRuntimeScope(registry, services, new AgentScopeLiveEventBus({
            name: options.name ?? "agent-runtime",
            onSubscriberError: options.onLiveEventSubscriberError,
        }));
    }
    get state() {
        return this.registry.state;
    }
    /**
     * Attach an exact-scope contribution to this scope's teardown boundary.
     * This is deliberately separate from service registration: it owns a
     * consumer registration (such as a hook callback), not a service provider.
     */
    own(dispose) {
        if (this.disposePromise || this.registry.state !== "active") {
            throw new Error(`Cannot own an effect; agent runtime scope is ${this.registry.state}.`);
        }
        let effect;
        effect = new AgentRuntimeScopeEffectImpl(dispose, () => this.effects.delete(effect));
        this.effects.add(effect);
        return effect;
    }
    createChild(overrides, options = {}) {
        if (this.disposePromise || this.registry.state !== "active") {
            throw new Error(`Cannot create child agent runtime scope; parent is ${this.registry.state}.`);
        }
        const child = this.registry.createChild({
            name: options.name ?? "agent-runtime-child",
            blockedTokens: options.blockedServices?.map((name) => AGENT_RUNTIME_SCOPE_TOKENS[name]),
        });
        registerServices(child, overrides, options);
        const leases = [];
        const acquire = (token) => {
            const lease = child.acquire(token);
            leases.push(lease);
            return lease.service;
        };
        const acquireOptional = (token) => child.has(token) ? acquire(token) : undefined;
        try {
            const services = {
                router: acquire(AGENT_RUNTIME_SCOPE_TOKENS.router),
                permission: acquire(AGENT_RUNTIME_SCOPE_TOKENS.permission),
                interactionPolicy: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.interactionPolicy),
                interactionDeadlinePolicy: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.interactionDeadlinePolicy),
                interactionReconnect: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.interactionReconnect),
                toolRegistry: acquire(AGENT_RUNTIME_SCOPE_TOKENS.toolRegistry),
                toolScheduler: acquire(AGENT_RUNTIME_SCOPE_TOKENS.toolScheduler),
                toolRuntime: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.toolRuntime),
                context: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.context),
                lifecycle: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.lifecycle),
                promptContributions: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.promptContributions),
                elicitation: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.elicitation),
                subagentProvider: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.subagentProvider),
                subagentProviders: acquireOptional(AGENT_RUNTIME_SCOPE_TOKENS.subagentProviders),
            };
            const childScope = new AgentRuntimeScope(child, services, this.liveEvents.createChild({
                name: options.name ?? "agent-runtime-child",
                onSubscriberError: options.onLiveEventSubscriberError,
            }), leases, this);
            this.children.add(childScope);
            return childScope;
        }
        catch (error) {
            logLoopCatch("agent-runtime-scope:create-child", error, "error", { scope: options.name });
            for (const lease of leases.reverse())
                lease.release();
            void child.dispose().catch((cleanupError) => {
                logLoopCatch("agent-runtime-scope:child-dispose", cleanupError, "warn", { scope: options.name });
            });
            throw error;
        }
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        // Stop event admission synchronously with scope teardown. The async
        // disposal path below still waits for events already accepted to drain.
        void this.liveEvents.dispose();
        this.disposePromise = this.disposeOwnedResources();
        return this.disposePromise;
    }
    async disposeOwnedResources() {
        const errors = [];
        const childResults = await Promise.allSettled([...this.children].reverse().map((child) => child.dispose()));
        for (const result of childResults) {
            if (result.status === "rejected")
                errors.push(result.reason);
        }
        this.children.clear();
        try {
            await this.liveEvents.dispose();
        }
        catch (error) {
            errors.push(error);
            logLoopCatch("agent-runtime-scope:live-events-dispose", error, "warn");
        }
        const effectResults = await Promise.allSettled([...this.effects].reverse().map((effect) => effect.dispose()));
        this.effects.clear();
        for (const result of effectResults) {
            if (result.status === "rejected")
                errors.push(result.reason);
        }
        for (const lease of this.inheritedLeases.reverse())
            lease.release();
        try {
            await this.registry.dispose();
        }
        catch (error) {
            errors.push(error);
            logLoopCatch("agent-runtime-scope:registry-dispose", error, "warn");
        }
        finally {
            this.parent?.children.delete(this);
        }
        if (errors.length > 0) {
            throw new AggregateError(errors, "Failed to dispose agent runtime scope.");
        }
    }
}
class AgentRuntimeScopeEffectImpl {
    disposeContribution;
    onDisposed;
    activeState = true;
    disposePromise;
    constructor(disposeContribution, onDisposed) {
        this.disposeContribution = disposeContribution;
        this.onDisposed = onDisposed;
    }
    get active() {
        return this.activeState;
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.activeState = false;
        this.disposePromise = Promise.resolve()
            .then(() => this.disposeContribution())
            .finally(this.onDisposed);
        return this.disposePromise;
    }
}
function registerServices(registry, services, options = {}) {
    if (services.router)
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.router, services.router);
    if (services.permission)
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.permission, services.permission);
    if (services.interactionPolicy)
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.interactionPolicy, services.interactionPolicy);
    if (services.interactionDeadlinePolicy) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.interactionDeadlinePolicy, services.interactionDeadlinePolicy);
    }
    if (services.interactionReconnect) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.interactionReconnect, services.interactionReconnect, options.ownedInteractionReconnect
            ? { dispose: (port) => port.dispose() }
            : {});
    }
    if (services.toolRegistry) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.toolRegistry, services.toolRegistry, options.ownedToolRegistry
            ? { dispose: (toolRegistry) => toolRegistry.dispose() }
            : {});
    }
    if (services.toolScheduler)
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.toolScheduler, services.toolScheduler);
    if (services.toolRuntime)
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.toolRuntime, services.toolRuntime);
    if (services.context) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.context, services.context, options.ownedContext
            ? { dispose: (context) => context.dispose?.() }
            : {});
    }
    if (services.lifecycle) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.lifecycle, services.lifecycle, options.ownedLifecycle
            ? { dispose: (lifecycle) => lifecycle.dispose() }
            : {});
    }
    if (services.promptContributions) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.promptContributions, services.promptContributions, options.ownedPromptContributions
            ? { dispose: (promptContributions) => promptContributions.dispose() }
            : {});
    }
    if (services.elicitation) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.elicitation, services.elicitation, options.ownedElicitation
            ? { dispose: (elicitation) => elicitation.dispose?.("agent_scope_disposed") }
            : {});
    }
    if (services.subagentProvider) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.subagentProvider, services.subagentProvider, options.ownedSubagentProvider
            ? { dispose: (provider) => provider.dispose?.() }
            : {});
    }
    if (services.subagentProviders) {
        registry.register(AGENT_RUNTIME_SCOPE_TOKENS.subagentProviders, services.subagentProviders, options.ownedSubagentProviders
            ? { dispose: (providers) => providers.dispose() }
            : {});
    }
}
