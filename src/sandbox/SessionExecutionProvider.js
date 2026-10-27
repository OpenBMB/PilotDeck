import { logCatch } from "../tool/catchLogging.js";
export class SessionExecutionProviderError extends Error {
    code;
    constructor(message, code) {
        super(message);
        this.code = code;
        this.name = "SessionExecutionProviderError";
    }
}
/** Project-scoped provider registry. Provider selection is host configuration. */
export class SessionExecutionProviderRegistry {
    providers = new Map();
    state = "active";
    disposePromise;
    register(provider) {
        this.assertActive();
        if (this.providers.has(provider.id)) {
            throw new SessionExecutionProviderError(`Execution provider already registered: ${provider.id}`, "provider_duplicate");
        }
        this.providers.set(provider.id, provider);
    }
    get(id) {
        this.assertActive();
        const provider = this.providers.get(id);
        if (!provider)
            throw new SessionExecutionProviderError(`Execution provider not found: ${id}`, "provider_missing");
        return provider;
    }
    list() {
        return [...this.providers.values()];
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.state = "draining";
        this.disposePromise = this.drain();
        return this.disposePromise;
    }
    async drain() {
        const results = await Promise.allSettled([...this.providers.values()].map((provider) => Promise.resolve().then(async () => {
            await provider.dispose();
            if (this.providers.get(provider.id) === provider)
                this.providers.delete(provider.id);
        })));
        const failures = results.filter((r) => r.status === "rejected").map((r) => {
            logCatch("warn", "sandbox.providerRegistry.dispose", r.reason);
            return r.reason;
        });
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1)
            throw new AggregateError(failures, "Failed to dispose execution providers.");
        this.state = "disposed";
    }
    assertActive() {
        if (this.state !== "active")
            throw new SessionExecutionProviderError(`Execution provider registry is ${this.state}.`, "provider_unavailable");
    }
}
