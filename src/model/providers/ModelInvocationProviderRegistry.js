import { normalizeProviderBaseUrl } from "../normalizeProviderBaseUrl.js";
import { ModelConfigError, ModelRequestError } from "../protocol/errors.js";
import { complete, streamModel } from "../streaming/streamModel.js";
import { logCatch } from "../../telemetry/catchLog.js";
import { copySupportedUsageModes, NATIVE_SUPPORTED_USAGE_MODES } from "../streaming/usageMode.js";
/**
 * Owns active LLM provider routes for one application composition scope.
 *
 * The registry is deliberately process-local: it does not persist health,
 * session state, or transport identities. Consumers acquire a route only for
 * the duration of a stream/complete invocation. Replacement publishes the
 * new route first, then retires the old generation after its accepted work
 * drains.
 */
export class ModelInvocationProviderRegistry {
    entries = new Map();
    retiringEntries = new Set();
    nextGeneration = 1;
    disposed = false;
    disposePromise;
    register(provider) {
        this.assertOpen();
        this.assertProvider(provider);
        if (this.entries.has(provider.providerId)) {
            throw new ModelConfigError("duplicate_provider", `Provider ${provider.providerId} is already registered. Use replace() to publish a new generation.`, { providerId: provider.providerId });
        }
        const entry = this.createEntry(provider);
        this.entries.set(provider.providerId, entry);
        return this.registration(entry);
    }
    replace(provider) {
        this.assertOpen();
        this.assertProvider(provider);
        const replacement = this.createEntry(provider);
        const previous = this.entries.get(provider.providerId);
        this.entries.set(provider.providerId, replacement);
        const retired = previous ? this.retire(previous) : undefined;
        // Replacement is intentionally non-blocking. Keep a rejection observed
        // until the composition owner explicitly awaits `retired`.
        void retired?.catch((error) => {
            logCatch("warn", "model.provider_registry.retired_drain", error, { providerId: provider.providerId });
            return undefined;
        });
        return { registration: this.registration(replacement), ...(retired ? { retired } : {}) };
    }
    async unregister(providerId) {
        const entry = this.entries.get(providerId);
        if (!entry)
            return false;
        this.entries.delete(providerId);
        await this.retire(entry);
        return true;
    }
    acquire(providerId) {
        const entry = this.entries.get(providerId);
        if (!entry || entry.state !== "active") {
            throw missingProvider(providerId);
        }
        entry.activeLeases += 1;
        let released = false;
        return {
            provider: entry.provider,
            generation: entry.generation,
            release: () => {
                if (released)
                    return;
                released = true;
                entry.activeLeases -= 1;
                if (entry.activeLeases === 0) {
                    entry.resolveDrain?.();
                    entry.resolveDrain = undefined;
                    entry.drainPromise = undefined;
                }
            },
        };
    }
    stream(request, options) {
        const lease = this.acquire(request.provider);
        try {
            this.assertUsageAdmission(lease, options);
        }
        catch (error) {
            lease.release();
            logCatch("debug", "model.provider_registry.usage_admission", error, { providerId: request.provider });
            throw error;
        }
        let started = false;
        const release = () => {
            options?.signal?.removeEventListener("abort", onAbort);
            lease.release();
        };
        const onAbort = () => {
            if (!started)
                release();
        };
        const iterator = (async function* () {
            try {
                yield* lease.provider.stream(request, options);
            }
            finally {
                release();
            }
        })();
        options?.signal?.addEventListener("abort", onAbort, { once: true });
        if (options?.signal?.aborted)
            onAbort();
        const leasedIterator = {
            [Symbol.asyncIterator]() { return this; },
            async next() {
                if (!started && options?.signal?.aborted) {
                    release();
                    options.signal.throwIfAborted();
                }
                started = true;
                return iterator.next();
            },
            async return() {
                if (!started)
                    release();
                return iterator.return();
            },
            async throw(error) {
                if (!started)
                    release();
                return iterator.throw(error);
            },
        };
        return leasedIterator;
    }
    async complete(request, options) {
        const lease = this.acquire(request.provider);
        try {
            this.assertUsageAdmission(lease, options);
            return await lease.provider.complete(request, options);
        }
        finally {
            lease.release();
        }
    }
    getCapabilities(providerId, modelId) {
        return this.current(providerId).getCapabilities(modelId);
    }
    getMultimodal(providerId, modelId) {
        return this.current(providerId).getMultimodal(modelId);
    }
    getProviderProtocol(providerId) {
        return this.entries.get(providerId)?.state === "active"
            ? this.entries.get(providerId)?.provider.getProviderProtocol()
            : undefined;
    }
    getProviderBaseUrl(providerId) {
        return this.entries.get(providerId)?.state === "active"
            ? this.entries.get(providerId)?.provider.getProviderBaseUrl()
            : undefined;
    }
    getProviderGeneration(providerId) {
        const entry = this.entries.get(providerId);
        return entry?.state === "active" ? entry.generation : undefined;
    }
    getSupportedUsageModes(providerId, expectedGeneration) {
        const entry = this.entries.get(providerId);
        if (!entry || entry.state !== "active" || (expectedGeneration !== undefined && entry.generation !== expectedGeneration))
            return undefined;
        const modes = copySupportedUsageModes(entry.provider.getSupportedUsageModes?.());
        return this.entries.get(providerId) === entry && entry.state === "active" ? modes : undefined;
    }
    assertUsageAdmission(lease, options) {
        if (options?.expectedProviderGeneration !== undefined && lease.generation !== options.expectedProviderGeneration) {
            throw new ModelRequestError("prepared_provider_replaced", "The selected model provider generation is no longer active.");
        }
        if (options?.usageMode && !copySupportedUsageModes(lease.provider.getSupportedUsageModes?.())?.includes(options.usageMode)) {
            throw new ModelRequestError("model_usage_mode_unsupported", "The leased model provider does not declare the selected usage mode.");
        }
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposed = true;
        this.disposePromise = this.finishDispose();
        return this.disposePromise;
    }
    async finishDispose() {
        const entries = [...new Set([...this.entries.values(), ...this.retiringEntries])];
        this.entries.clear();
        const results = await Promise.allSettled(entries.map((entry) => this.retire(entry)));
        const failures = results
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to dispose model invocation providers.");
        }
    }
    current(providerId) {
        const entry = this.entries.get(providerId);
        if (!entry || entry.state !== "active")
            throw missingProvider(providerId);
        return entry.provider;
    }
    createEntry(provider) {
        return {
            provider,
            generation: this.nextGeneration++,
            state: "active",
            activeLeases: 0,
        };
    }
    registration(entry) {
        return {
            providerId: entry.provider.providerId,
            generation: entry.generation,
            dispose: async () => {
                if (this.entries.get(entry.provider.providerId) === entry) {
                    this.entries.delete(entry.provider.providerId);
                }
                await this.retire(entry);
            },
            whenDrained: () => this.whenDrained(entry),
        };
    }
    retire(entry) {
        if (entry.disposePromise)
            return entry.disposePromise;
        entry.state = "retiring";
        this.retiringEntries.add(entry);
        entry.disposePromise = (async () => {
            try {
                await this.whenDrained(entry);
                await entry.provider.dispose?.();
                this.retiringEntries.delete(entry);
            }
            catch (error) {
                logCatch("warn", "model.provider_registry.dispose", error, { providerId: entry.provider.providerId });
                throw error;
            }
            finally {
                entry.state = "disposed";
            }
        })();
        return entry.disposePromise;
    }
    whenDrained(entry) {
        if (entry.activeLeases === 0)
            return Promise.resolve();
        if (!entry.drainPromise) {
            entry.drainPromise = new Promise((resolve) => {
                entry.resolveDrain = resolve;
            });
        }
        return entry.drainPromise;
    }
    assertOpen() {
        if (this.disposed) {
            throw new ModelConfigError("registry_disposed", "Model invocation provider registry is disposed.");
        }
    }
    assertProvider(provider) {
        if (!provider.providerId || provider.providerId.trim().length === 0) {
            throw new ModelConfigError("invalid_provider", "Model invocation provider requires a non-empty providerId.");
        }
    }
}
/** Native Provider adapter for one parsed PilotDeck provider route. */
export function createNativeModelInvocationProvider(provider, options = {}) {
    const config = { providers: { [provider.id]: provider } };
    const getModel = (modelId) => {
        const model = provider.models[modelId];
        if (!model) {
            throw new ModelRequestError("model_not_found", `Model ${modelId} does not exist in provider ${provider.id}.`);
        }
        return model;
    };
    return {
        providerId: provider.id,
        getSupportedUsageModes: () => NATIVE_SUPPORTED_USAGE_MODES,
        stream: (request, callOptions) => streamModel(request, config, { ...options, ...callOptions }),
        complete: (request, callOptions) => complete(request, config, { ...options, ...callOptions }),
        getCapabilities: (modelId) => getModel(modelId).capabilities,
        getMultimodal: (modelId) => getModel(modelId).multimodal,
        getProviderProtocol: () => provider.protocol,
        getProviderBaseUrl: () => normalizeProviderBaseUrl(provider.url),
    };
}
/**
 * Compatibility facade for consumers not yet migrated to a narrow invocation
 * port. The facade does not own or dispose the registry.
 */
export function createModelRuntimeFromProviderRegistry(registry) {
    return {
        stream: (request, options) => registry.stream(request, options),
        complete: (request, options) => registry.complete(request, options),
        getCapabilities: (providerId, modelId) => registry.getCapabilities(providerId, modelId),
        getMultimodal: (providerId, modelId) => registry.getMultimodal(providerId, modelId),
        getProviderProtocol: (providerId) => registry.getProviderProtocol(providerId),
        getProviderBaseUrl: (providerId) => registry.getProviderBaseUrl(providerId),
        getProviderGeneration: (providerId) => registry.getProviderGeneration(providerId),
        getSupportedUsageModes: (providerId, expectedGeneration) => registry.getSupportedUsageModes(providerId, expectedGeneration),
    };
}
function missingProvider(providerId) {
    return new ModelRequestError("provider_not_found", `Provider ${providerId} does not exist.`);
}
