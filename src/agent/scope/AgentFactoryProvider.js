import { asAgentHandle } from "./AgentHandle.js";
import { AgentRegistry } from "./AgentRegistry.js";
import { logLoopCatch } from "../loop/catchLogging.js";
export class AgentFactoryProvider {
    registry;
    providerState = "active";
    transactions = new Set();
    ownedHandles = new Set();
    publishedHandles = new Map();
    disposePromise;
    constructor(options = {}) {
        this.registry = options.registry ?? new AgentRegistry({ name: options.name ?? "agent-factory" });
    }
    get state() {
        return this.providerState;
    }
    get inFlightTransactions() {
        return this.transactions.size;
    }
    get ownedCount() {
        return this.ownedHandles.size;
    }
    create(agentId, factory, options = {}) {
        return this.runTransaction(async () => {
            let handle;
            try {
                handle = asAgentHandle(await factory());
                await options.setup?.(handle);
                this.assertActive(`publish agent ${agentId}`);
                const published = this.registry.register(agentId, handle);
                this.ownedHandles.add(published);
                this.publishedHandles.set(agentId, published);
                return published;
            }
            catch (error) {
                logLoopCatch("agent-factory:create", error, "error", { agentId });
                return rollbackHandle(handle, error, `create agent ${agentId}`);
            }
        });
    }
    replace(agentId, factory, options = {}) {
        return this.runTransaction(async () => {
            let handle;
            try {
                handle = asAgentHandle(await factory());
                await options.setup?.(handle);
                this.assertActive(`publish replacement agent ${agentId}`);
                const previous = this.registry.get(agentId);
                const replacement = this.registry.replace(agentId, handle);
                this.ownedHandles.add(replacement.handle);
                this.publishedHandles.set(agentId, replacement.handle);
                if (previous && this.ownedHandles.has(previous)) {
                    void replacement.previousDisposed.then(() => this.ownedHandles.delete(previous), (error) => {
                        logLoopCatch("agent-factory:previous-dispose", error, "warn", { agentId });
                        this.ownedHandles.delete(previous);
                    });
                }
                return replacement;
            }
            catch (error) {
                logLoopCatch("agent-factory:replace", error, "error", { agentId });
                return rollbackHandle(handle, error, `replace agent ${agentId}`);
            }
        });
    }
    async remove(agentId, reason = "agent_provider_removed") {
        const published = this.publishedHandles.get(agentId);
        if (!published)
            return undefined;
        this.publishedHandles.delete(agentId);
        if (this.registry.get(agentId) !== published) {
            return undefined;
        }
        const removed = await this.registry.remove(agentId, reason);
        this.ownedHandles.delete(published);
        return removed;
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.providerState = "draining";
        this.disposePromise = this.disposeOwnedAgents();
        return this.disposePromise;
    }
    runTransaction(operation) {
        this.assertActive("start an agent publication transaction");
        const transaction = operation();
        this.transactions.add(transaction);
        void transaction.then(() => this.transactions.delete(transaction), error => {
            logLoopCatch("agent-factory:transaction", error, "warn");
            return this.transactions.delete(transaction);
        });
        return transaction;
    }
    async disposeOwnedAgents() {
        await Promise.allSettled([...this.transactions]);
        const removalResults = await Promise.allSettled([...this.publishedHandles].reverse().map(async ([agentId, handle]) => {
            if (this.registry.get(agentId) === handle) {
                await this.registry.remove(agentId, "agent_factory_provider_disposed");
            }
        }));
        const handleResults = await Promise.allSettled([...this.ownedHandles].reverse().map((handle) => handle.dispose("agent_factory_provider_disposed")));
        const errors = [...removalResults, ...handleResults]
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        if (errors.length > 0) {
            this.providerState = "dispose_failed";
            throw new AggregateError(errors, "Failed to dispose agent factory provider.");
        }
        this.publishedHandles.clear();
        this.ownedHandles.clear();
        this.providerState = "disposed";
    }
    assertActive(action) {
        if (this.providerState !== "active") {
            throw new Error(`Cannot ${action}; agent factory provider is ${this.providerState}.`);
        }
    }
}
async function rollbackHandle(handle, cause, action) {
    if (!handle)
        throw cause;
    try {
        await handle.dispose("agent_publication_rollback");
    }
    catch (rollbackError) {
        logLoopCatch("agent-factory:rollback", rollbackError, "warn", { action });
        throw new AggregateError([cause, rollbackError], `Failed to roll back unpublished resources while attempting to ${action}.`);
    }
    throw cause;
}
