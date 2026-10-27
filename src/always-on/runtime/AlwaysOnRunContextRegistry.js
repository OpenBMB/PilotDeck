/**
 * Single-process, mutable registry that maps `sessionKey` -> in-flight
 * Always-On run context. Always-On tools query this registry to locate the
 * current run; the runtime registers contexts before submitting a turn and
 * unregisters once the turn settles.
 */
export class AlwaysOnRunContextRegistry {
    contexts = new Map();
    register(ctx) {
        if (this.contexts.has(ctx.sessionKey)) {
            throw new Error(`AlwaysOn run context already exists for sessionKey: ${ctx.sessionKey}`);
        }
        this.contexts.set(ctx.sessionKey, ctx);
    }
    unregister(sessionKey) {
        this.contexts.delete(sessionKey);
    }
    get(sessionKey) {
        return this.contexts.get(sessionKey);
    }
    getDiscovery(sessionKey) {
        const ctx = this.contexts.get(sessionKey);
        return ctx && ctx.kind === "discovery" ? ctx : undefined;
    }
    getWorkspace(sessionKey) {
        const ctx = this.contexts.get(sessionKey);
        return ctx && ctx.kind === "workspace" ? ctx : undefined;
    }
    getExecution(sessionKey) {
        const ctx = this.contexts.get(sessionKey);
        return ctx && ctx.kind === "execution" ? ctx : undefined;
    }
    getReport(sessionKey) {
        const ctx = this.contexts.get(sessionKey);
        return ctx && ctx.kind === "report" ? ctx : undefined;
    }
    list() {
        return Array.from(this.contexts.values());
    }
}
