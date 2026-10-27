import { snapshotSubagentDescriptor } from "./SubagentDescriptor.js";
import { logLoopCatch } from "../loop/catchLogging.js";
import { domainModuleAssembly } from "../runtime/DomainModuleAssembly.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
/**
 * Scope-local named provider registry. A lease remains held until the
 * provider-created run handle is disposed, so provider unload cannot race an
 * accepted child run. Replacement publishes the new generation first and
 * drains the old provider independently.
 */
export class SubagentProviderRegistry {
    observation;
    constructor(observation = RuntimeObservation.current()) {
        this.observation = observation;
    }
    providers = new Map();
    lifecycleSubscribers = new Set();
    nextGeneration = 0;
    registryState = "active";
    disposePromise;
    get state() {
        return this.registryState;
    }
    get size() {
        return this.providers.size;
    }
    register(name, provider, options = {}) {
        this.assertActive("register a subagent provider");
        const normalized = normalizeName(name);
        if (this.providers.has(normalized)) {
            throw new Error(`Subagent provider is already registered: ${normalized}`);
        }
        const registration = this.createRegistration(normalized, provider, options);
        this.providers.set(normalized, registration);
        this.emitLifecycle({
            type: "registered",
            name: normalized,
            generation: registration.generation,
            capabilities: { ...provider.capabilities },
        });
        return registration;
    }
    replace(name, provider, options = {}) {
        this.assertActive("replace a subagent provider");
        const normalized = normalizeName(name);
        const previous = this.providers.get(normalized);
        if (!previous)
            throw new Error(`Subagent provider is not registered: ${normalized}`);
        const registration = this.createRegistration(normalized, provider, options);
        this.providers.set(normalized, registration);
        this.emitLifecycle({
            type: "registered",
            name: normalized,
            generation: registration.generation,
            capabilities: { ...provider.capabilities },
        });
        return {
            registration,
            previousDisposed: previous.dispose("replaced"),
        };
    }
    unregister(name) {
        this.assertActive("unregister a subagent provider");
        const normalized = normalizeName(name);
        const registration = this.providers.get(normalized);
        if (!registration) {
            throw new Error(`Subagent provider is not registered: ${normalized}`);
        }
        this.providers.delete(normalized);
        return registration.dispose("unregistered");
    }
    subscribeLifecycle(subscriber) {
        this.assertActive("subscribe to subagent provider lifecycle");
        const subscription = new LifecycleSubscriptionImpl(subscriber, () => {
            this.lifecycleSubscribers.delete(subscription);
        });
        this.lifecycleSubscribers.add(subscription);
        return subscription;
    }
    get(name) {
        if (this.registryState !== "active")
            return undefined;
        const registration = this.providers.get(normalizeName(name));
        return registration?.active ? registration.provider : undefined;
    }
    list() {
        if (this.registryState !== "active")
            return [];
        return [...this.providers.values()]
            .filter((registration) => registration.active)
            .map((registration) => registration.provider);
    }
    /** Start through a named provider and retain ownership until run disposal. */
    async start(name, request) {
        this.assertActive("start a subagent run");
        const registration = this.providers.get(normalizeName(name));
        if (!registration?.active) {
            throw new Error(`Subagent provider is not available: ${name}`);
        }
        const release = registration.acquire();
        try {
            if (request.mode !== undefined && request.mode !== "one-shot") {
                throw new Error(`Subagent provider "${name}" cannot start a continuable child through the one-shot run path.`);
            }
            const resolvedRequest = {
                ...request,
                mode: "one-shot",
                descriptor: snapshotSubagentDescriptor({
                    mode: "one-shot",
                    provider: registration.name,
                    definitionId: request.definition.id,
                }),
            };
            if (registration.provider.start) {
                const run = await registration.provider.start(resolvedRequest);
                let active = true;
                return {
                    result: run.result,
                    dispose: async (reason) => {
                        if (!active)
                            return;
                        active = false;
                        try {
                            await run.dispose(reason);
                        }
                        finally {
                            release();
                        }
                    },
                };
            }
            if (registration.provider.run) {
                const result = registration.provider.run(resolvedRequest);
                let active = true;
                return {
                    result,
                    dispose: async () => {
                        if (!active)
                            return;
                        active = false;
                        try {
                            await result;
                        }
                        finally {
                            release();
                        }
                    },
                };
            }
            release();
            throw new Error(`Subagent provider "${name}" does not support one-shot runs.`);
        }
        catch (error) {
            logLoopCatch("subagent-provider:run", error, "error", { provider: name });
            release();
            throw error;
        }
    }
    /** Resolve only detached creation data; the future manager remains the child owner. */
    async prepareContinuable(name, request) {
        this.assertActive("prepare a continuable subagent");
        const registration = this.providers.get(normalizeName(name));
        if (!registration?.active) {
            throw new Error(`Subagent provider is not available: ${name}`);
        }
        const prepare = registration.provider.prepareContinuable;
        if (!registration.provider.capabilities.continuation || !prepare) {
            throw new Error(`Subagent provider "${name}" does not support continuable children.`);
        }
        if (request.abortSignal?.aborted) {
            throw abortError(request.abortSignal.reason);
        }
        const release = registration.acquire();
        try {
            const spec = await prepare.call(registration.provider, request);
            if (request.abortSignal?.aborted) {
                throw abortError(request.abortSignal.reason);
            }
            return {
                provider: registration.name,
                generation: registration.generation,
                spec: snapshotContinuableCreateSpec(spec),
            };
        }
        finally {
            release();
        }
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.registryState = "draining";
        const registrations = [...this.providers.values()].reverse();
        for (const registration of registrations)
            registration.stop();
        this.disposePromise = (async () => {
            const drainResults = await Promise.allSettled(registrations.map((registration) => registration.dispose("registry_disposed")));
            this.providers.clear();
            this.registryState = "disposed";
            for (const subscription of this.lifecycleSubscribers)
                subscription.dispose();
            const errors = drainResults
                .filter((result) => result.status === "rejected")
                .map((result) => result.reason);
            if (errors.length > 0) {
                throw new AggregateError(errors, "Failed to dispose subagent providers.");
            }
        })();
        return this.disposePromise;
    }
    createRegistration(name, provider, options) {
        const methods = [...(provider.start ? ["start"] : provider.run ? ["run"] : []), ...(provider.capabilities.continuation ? ["prepareContinuable"] : [])];
        domainModuleAssembly({ moduleId: "SubagentProvider", implementation: provider, scope: { kind: "operation", id: `${name}:${this.nextGeneration + 1}` }, methods, dependencies: [],
            state: [], entities: ["subagent.provider"], lifecycle: { activate: "publish registration after validation", ready: "required methods and continuation capability validated", stopAccepting: "registration.stop", drain: "generation leases", dispose: "original registration disposal callback", rollback: "invalid provider never published" } });
        const dispose = options.dispose ?? ((owned) => owned.dispose?.());
        const registration = new RegistrationImpl(name, provider, ++this.nextGeneration, dispose, (event) => {
            this.emitLifecycle(event);
            if (this.providers.get(name) === registration)
                this.providers.delete(name);
        });
        return registration;
    }
    emitLifecycle(event) {
        (RuntimeObservation.current() ?? this.observation)?.record("lifecycle", "subagent.provider.changed", { entityChange: {
                entity: { type: "subagent.provider", id: `${event.name}:${event.generation}`, owner: "subagent-registry", scope: "session" },
                action: event.type, phase: event.type === "draining" ? "started" : "confirmed", afterRevision: event.generation,
            } });
        for (const subscription of this.lifecycleSubscribers) {
            try {
                subscription.notify(event);
            }
            catch (error) {
                // Lifecycle observers cannot change provider ownership or teardown.
                logLoopCatch("subagent-provider:lifecycle-observer", error, "warn", {
                    provider: event.name,
                    generation: event.generation,
                });
            }
        }
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; subagent provider registry is ${this.registryState}.`);
        }
    }
}
class LifecycleSubscriptionImpl {
    subscriber;
    onDispose;
    subscriptionActive = true;
    constructor(subscriber, onDispose) {
        this.subscriber = subscriber;
        this.onDispose = onDispose;
    }
    get active() {
        return this.subscriptionActive;
    }
    notify(event) {
        if (this.subscriptionActive)
            this.subscriber(event);
    }
    dispose() {
        if (!this.subscriptionActive)
            return;
        this.subscriptionActive = false;
        this.onDispose();
    }
}
class RegistrationImpl {
    name;
    provider;
    generation;
    disposeProvider;
    emitLifecycle;
    registrationState = "active";
    activeRuns = 0;
    drainPromise;
    resolveDrain;
    disposePromise;
    constructor(name, provider, generation, disposeProvider, emitLifecycle) {
        this.name = name;
        this.provider = provider;
        this.generation = generation;
        this.disposeProvider = disposeProvider;
        this.emitLifecycle = emitLifecycle;
    }
    get active() {
        return this.registrationState === "active";
    }
    get inFlight() {
        return this.activeRuns;
    }
    stop() {
        if (this.registrationState === "active")
            this.registrationState = "draining";
    }
    acquire() {
        if (!this.active)
            throw new Error(`Subagent provider is not active: ${this.name}`);
        this.activeRuns += 1;
        let active = true;
        return () => {
            if (!active)
                return;
            active = false;
            this.activeRuns -= 1;
            if (this.activeRuns === 0) {
                this.resolveDrain?.();
                this.resolveDrain = undefined;
                this.drainPromise = undefined;
            }
        };
    }
    whenDrained() {
        if (this.activeRuns === 0)
            return Promise.resolve();
        return this.drainPromise ??= new Promise((resolve) => {
            this.resolveDrain = resolve;
        });
    }
    dispose(reason = "unregistered") {
        if (this.disposePromise)
            return this.disposePromise;
        this.stop();
        this.emitLifecycle({
            type: "draining",
            name: this.name,
            generation: this.generation,
            reason,
        });
        this.disposePromise = (async () => {
            await this.whenDrained();
            await this.disposeProvider?.(this.provider);
            this.registrationState = "disposed";
            this.emitLifecycle({
                type: "removed",
                name: this.name,
                generation: this.generation,
                reason,
            });
        })();
        return this.disposePromise;
    }
}
function normalizeName(name) {
    const normalized = name.trim();
    if (normalized.length === 0)
        throw new Error("Subagent provider name must not be empty.");
    // Read compatibility for historical descriptors; current runs use pilotdeck-sidecar.
    return normalized === "pilotdeck-native" ? "pilotdeck-sidecar" : normalized;
}
function snapshotContinuableCreateSpec(spec) {
    if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
        throw new TypeError("Continuable subagent creation spec must be an object.");
    }
    const unknown = Object.keys(spec).find((key) => key !== "seedEntries");
    if (unknown) {
        throw new TypeError(`Continuable subagent creation spec has unknown field "${unknown}".`);
    }
    if (spec.seedEntries !== undefined && !Array.isArray(spec.seedEntries)) {
        throw new TypeError("Continuable subagent creation spec seedEntries must be an array.");
    }
    assertLosslessJson(spec, "continuable subagent creation spec", new Set());
    const serialized = JSON.stringify(spec);
    if (serialized === undefined) {
        throw new TypeError("Continuable subagent creation spec must be JSON serializable.");
    }
    return JSON.parse(serialized);
}
function assertLosslessJson(value, path, seen) {
    if (value === null || typeof value === "string" || typeof value === "boolean")
        return;
    if (typeof value === "number") {
        if (Number.isFinite(value))
            return;
        throw new TypeError(`${path} contains a non-finite number.`);
    }
    if (typeof value !== "object") {
        throw new TypeError(`${path} contains a non-JSON value.`);
    }
    if (seen.has(value))
        throw new TypeError(`${path} contains a cycle.`);
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
        throw new TypeError(`${path} must contain only plain JSON objects.`);
    }
    seen.add(value);
    if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
            if (!(index in value))
                throw new TypeError(`${path} contains a sparse array.`);
            assertLosslessJson(value[index], `${path}[${index}]`, seen);
        }
    }
    else {
        for (const key of Reflect.ownKeys(value)) {
            if (typeof key !== "string")
                throw new TypeError(`${path} contains a symbol key.`);
            const descriptor = Object.getOwnPropertyDescriptor(value, key);
            if (!descriptor?.enumerable || !("value" in descriptor)) {
                throw new TypeError(`${path}.${key} is not a plain JSON field.`);
            }
            assertLosslessJson(descriptor.value, `${path}.${key}`, seen);
        }
    }
    seen.delete(value);
}
function abortError(reason) {
    return new Error(typeof reason === "string" && reason.length > 0
        ? `Continuable subagent preparation aborted: ${reason}`
        : "Continuable subagent preparation aborted.");
}
