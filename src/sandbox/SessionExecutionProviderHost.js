import { SessionExecutionProviderError, } from "./SessionExecutionProvider.js";
import { logCatch } from "../tool/catchLogging.js";
import { SessionExecutionForks } from "./SessionExecutionForks.js";
import { sessionExecutionSandboxKey } from "./SessionExecutionStorage.js";
/** Host configuration updates affect future leases; existing handles retain their provider. */
export class SessionExecutionProviderHost {
    id = "session-execution-host";
    contractVersion = 1;
    current;
    providers = new Set();
    owners = new Map();
    active = new Set();
    pending = new Set();
    handles = new Set();
    forks = new SessionExecutionForks();
    disposed = false;
    disposePromise;
    constructor(provider, policy) {
        this.current = { provider, policy: { ...policy } };
        this.providers.add(provider);
    }
    replace(provider, policy) {
        this.assertActive();
        this.current = { provider, policy: { ...policy } };
        this.providers.add(provider);
    }
    probe() { this.assertActive(); return this.current.provider.probe(); }
    getForkCapabilities(source) {
        this.assertActive();
        if (!source)
            return undefined;
        return this.owners.get(source.sandboxKey)?.getForkCapabilities?.(source);
    }
    createSession(binding) {
        this.assertActive();
        if (this.active.has(binding.sandboxKey) || this.forks.has(binding.sandboxKey))
            return Promise.reject(new SessionExecutionProviderError("Session already active", "session_conflict"));
        this.active.add(binding.sandboxKey);
        const { provider, policy } = this.current;
        const snapshot = { ...binding, storage: { ...binding.storage }, policy: { ...policy } };
        const key = snapshot.sandboxKey;
        const pending = Promise.resolve().then(() => provider.createSession(snapshot)).then(async (handle) => {
            this.owners.set(key, provider);
            let released;
            const owned = {
                ...handle,
                dispose: () => released ??= Promise.resolve().then(() => handle.dispose()).then(() => {
                    this.handles.delete(owned);
                    this.active.delete(key);
                }),
            };
            this.handles.add(owned);
            if (this.disposed) {
                await owned.dispose();
                throw new SessionExecutionProviderError("Session provider host closed during creation", "session_closed");
            }
            return owned;
        }, (error) => {
            logCatch("warn", "sandbox.providerHost.createSession", error, { sessionKey: binding.sessionKey, generation: binding.generation, providerId: provider.id });
            this.active.delete(key);
            throw error;
        });
        this.pending.add(pending);
        void pending.then(() => this.pending.delete(pending), (error) => {
            logCatch("debug", "sandbox.providerHost.settlePending", error, { sessionKey: binding.sessionKey, generation: binding.generation, providerId: provider.id });
            this.pending.delete(pending);
        });
        return pending;
    }
    async forkSession(input) {
        this.assertActive();
        const provider = this.owners.get(input.source.sandboxKey) ?? this.current.provider;
        if (!provider.forkSession)
            throw new SessionExecutionProviderError("Provider does not support execution-storage fork", "provider_unavailable");
        if (this.active.has(input.target.sandboxKey))
            throw new SessionExecutionProviderError("Fork target is already active", "session_conflict");
        const snapshot = {
            source: { ...input.source, storage: { ...input.source.storage }, policy: { ...input.source.policy } },
            target: { ...input.target, storage: { ...input.target.storage }, policy: { ...input.target.policy } },
        };
        return this.forks.run(snapshot.source.sandboxKey, snapshot.target.sandboxKey, async () => {
            const transaction = await provider.forkSession(snapshot);
            return {
                commit: async () => { await transaction.commit(); this.owners.set(snapshot.target.sandboxKey, provider); },
                rollback: () => transaction.rollback(),
            };
        });
    }
    async deleteSessionStorage(sessionKey) {
        this.assertActive();
        const key = sessionExecutionSandboxKey(sessionKey);
        if (this.active.has(key) || this.forks.has(key))
            throw new SessionExecutionProviderError("Cannot delete active session storage", "session_conflict");
        const provider = this.owners.get(key) ?? this.current.provider;
        if (!provider.deleteSessionStorage)
            throw new SessionExecutionProviderError("Provider does not support storage deletion", "provider_unavailable");
        await provider.deleteSessionStorage(sessionKey);
        this.owners.delete(key);
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposed = true;
        const forks = this.forks.dispose();
        return this.disposePromise = (async () => {
            const forkResults = await Promise.allSettled([forks]);
            await Promise.allSettled([...this.pending]);
            const handles = await Promise.allSettled([...this.handles].map((handle) => handle.dispose()));
            const results = await Promise.allSettled([...this.providers].map((provider) => Promise.resolve().then(() => provider.dispose())));
            const errors = [...forkResults, ...handles, ...results].flatMap((result) => result.status === "rejected" ? [result.reason] : []);
            for (const error of errors)
                logCatch("warn", "sandbox.providerHost.dispose", error);
            if (errors.length)
                throw new AggregateError(errors, "Session providers failed to dispose");
            this.active.clear();
        })();
    }
    assertActive() {
        if (this.disposed)
            throw new SessionExecutionProviderError("Session provider host is disposed", "provider_unavailable");
    }
}
