import { asAgentHandle } from "./AgentHandle.js";
import { ScopedServiceRegistry, createScopedServiceToken, } from "./ScopedServiceRegistry.js";
export class AgentRegistry {
    scope;
    entries = new Map();
    constructor(options = {}) {
        this.scope = new ScopedServiceRegistry({ name: options.name ?? "agent-registry" });
    }
    get state() {
        return this.scope.state;
    }
    get size() {
        return this.entries.size;
    }
    get(agentId) {
        if (this.scope.state !== "active")
            return undefined;
        return this.entries.get(agentId)?.handle;
    }
    register(agentId, session, options = {}) {
        if (this.entries.has(agentId)) {
            throw new Error(`Agent is already registered: ${agentId}`);
        }
        const handle = asAgentHandle(session, options);
        const token = createScopedServiceToken(`agent:${agentId}`);
        const registration = this.scope.register(token, handle, {
            dispose: (registeredHandle) => registeredHandle.dispose(`agent_removed:${agentId}`),
        });
        this.entries.set(agentId, { handle, registration, token });
        return handle;
    }
    replace(agentId, session, options = {}) {
        const previous = this.entries.get(agentId);
        if (!previous) {
            throw new Error(`Agent is not registered: ${agentId}`);
        }
        const handle = asAgentHandle(session, options);
        const replacement = this.scope.replace(previous.token, handle, {
            dispose: (registeredHandle) => registeredHandle.dispose(`agent_replaced:${agentId}`),
        });
        this.entries.set(agentId, {
            handle,
            registration: replacement.registration,
            token: previous.token,
        });
        return { handle, previousDisposed: replacement.previousDisposed };
    }
    async remove(agentId, reason = "agent_removed") {
        const entry = this.entries.get(agentId);
        if (!entry)
            return undefined;
        // Keep the exact handle addressable while its disposal-start hooks run.
        // Scoped owners (notably continuable subagents) use that identity to
        // propagate child-first teardown. Replacement has already swapped the
        // entry before disposing the old handle, so this does not authorize stale
        // same-id handles.
        const handleDisposal = entry.handle.dispose(reason);
        try {
            await Promise.all([handleDisposal, entry.registration.dispose()]);
        }
        finally {
            if (this.entries.get(agentId) === entry)
                this.entries.delete(agentId);
        }
        return entry.handle;
    }
    async dispose() {
        try {
            await this.scope.dispose();
        }
        finally {
            this.entries.clear();
        }
    }
}
