import { logCatch } from "./catchLog.js";
import { validatePortAssembly } from "../composition/portAssembly.js";
/**
 * Owns non-Agent-scoped telemetry observers. Replacements publish a new
 * generation before draining the retired observer, so an in-flight callback
 * can finish without receiving later live events.
 */
export class TelemetryObserverRegistry {
    options;
    registrations = new Map();
    ownedRegistrations = new Set();
    nextGeneration = 0;
    registryState = "active";
    disposePromise;
    constructor(options = {}) {
        this.options = options;
    }
    get state() {
        return this.registryState;
    }
    get size() {
        return this.registrations.size;
    }
    register(name, observer, options = {}) {
        this.assertActive("register a telemetry observer");
        const normalized = normalizeName(name);
        if (this.registrations.has(normalized)) {
            throw new Error(`Telemetry observer is already registered: ${normalized}`);
        }
        const registration = this.createRegistration(normalized, observer, options);
        this.registrations.set(normalized, registration);
        return registration;
    }
    replace(name, observer, options = {}) {
        this.assertActive("replace a telemetry observer");
        const normalized = normalizeName(name);
        const previous = this.registrations.get(normalized);
        if (!previous) {
            throw new Error(`Telemetry observer is not registered: ${normalized}`);
        }
        const registration = this.createRegistration(normalized, observer, options);
        this.registrations.set(normalized, registration);
        return {
            registration,
            previousDisposed: previous.dispose(),
        };
    }
    unregister(name) {
        this.assertActive("unregister a telemetry observer");
        const normalized = normalizeName(name);
        const registration = this.registrations.get(normalized);
        if (!registration) {
            throw new Error(`Telemetry observer is not registered: ${normalized}`);
        }
        this.registrations.delete(normalized);
        return registration.dispose();
    }
    /** Forwarding is deliberately fire-and-forget and never changes telemetry callers' control flow. */
    observe(observation) {
        if (this.registryState !== "active")
            return;
        for (const registration of [...this.registrations.values()]) {
            registration.observe(observation, (error) => this.reportFailure({
                name: registration.name,
                generation: registration.generation,
                observation,
                error,
            }));
        }
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.registryState = "draining";
        const registrations = [...this.ownedRegistrations].reverse();
        for (const registration of registrations)
            registration.stop();
        this.disposePromise = (async () => {
            const results = await Promise.allSettled(registrations.map((registration) => registration.dispose()));
            this.registrations.clear();
            const errors = results
                .filter((result) => result.status === "rejected")
                .map((result) => result.reason);
            if (errors.length === 1)
                throw errors[0];
            if (errors.length > 1)
                throw new AggregateError(errors, "Failed to dispose telemetry observers.");
            this.registryState = "disposed";
        })();
        return this.disposePromise;
    }
    createRegistration(name, observer, options) {
        validatePortAssembly({ contract: "TelemetryObserver", version: "1", implementationId: name,
            owner: "TelemetryObserverRegistry", scope: { kind: "process", id: name }, port: observer,
            methods: ["observe"], optionalMethods: ["dispose"], entities: ["telemetry.observer"],
            gaps: "Non-authoritative process-local observer registration; transport/backend remains original TelemetryClient owner.",
            lifecycle: { activate: "Validate observer before publishing registration.", ready: "Registration synchronously active.", stopAccepting: "stop seals this exact registration.",
                drain: "Await in-flight callbacks, including retired registrations.", dispose: "Await original optional observer disposer.", rollback: "Failed replacement does not replay telemetry calls." } });
        let registration;
        registration = new RegistrationImpl({
            name,
            observer,
            generation: ++this.nextGeneration,
            dispose: options.dispose,
            onStopped: () => {
                if (this.registrations.get(name) === registration) {
                    this.registrations.delete(name);
                }
            },
            onDisposed: (failed) => {
                if (!failed)
                    this.ownedRegistrations.delete(registration);
                this.options.observation?.record("lifecycle", "telemetry.observer", { entityChange: {
                        entity: { type: "telemetry.observer", id: `${name}:${registration.generation}`, owner: "TelemetryObserverRegistry", scope: "process" },
                        action: "dispose", phase: failed ? "result_unknown" : "confirmed",
                    } });
            },
        });
        this.ownedRegistrations.add(registration);
        this.options.observation?.record("lifecycle", "telemetry.observer", { entityChange: {
                entity: { type: "telemetry.observer", id: `${name}:${registration.generation}`, owner: "TelemetryObserverRegistry", scope: "process" },
                action: "register", phase: "confirmed",
            } });
        return registration;
    }
    reportFailure(failure) {
        try {
            this.options.onObserverFailure?.(failure);
        }
        catch (error) {
            logCatch("error", "telemetry.observer.failure_callback", error);
            // Failure diagnostics are observational too and cannot affect callers.
        }
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; telemetry observer registry is ${this.registryState}.`);
        }
    }
}
/**
 * Decorates an existing telemetry client with a live observer carrier. The
 * underlying client remains authoritative for transport, queueing and flush.
 */
export function createObservingTelemetryClient(client, observers) {
    return {
        track(eventName, properties = {}, context = {}) {
            client.track(eventName, properties, context);
            observers.observe({
                type: "track",
                eventName,
                properties: { ...properties },
                context: { ...context },
            });
        },
        trackFeatureUsed(input) {
            client.trackFeatureUsed(input);
            observers.observe({ type: "feature_used", input: snapshotFeatureInput(input) });
        },
        trackFeatureLoopStage(input) {
            client.trackFeatureLoopStage(input);
            observers.observe({ type: "feature_loop_stage", input: snapshotFeatureInput(input) });
        },
        trackError(error, input = {}) {
            client.trackError(error, input);
            observers.observe({ type: "error", error, input: snapshotErrorInput(input) });
        },
        setEnabled(enabled) {
            client.setEnabled(enabled);
        },
        flush() {
            return client.flush();
        },
        shutdown() {
            return client.shutdown();
        },
        snapshot() {
            return client.snapshot();
        },
        getConfig() {
            return client.getConfig();
        },
    };
}
class RegistrationImpl {
    options;
    registrationState = "active";
    activeObservations = 0;
    drainPromise;
    resolveDrain;
    disposePromise;
    constructor(options) {
        this.options = options;
    }
    get name() {
        return this.options.name;
    }
    get generation() {
        return this.options.generation;
    }
    get state() {
        return this.registrationState;
    }
    get active() {
        return this.registrationState === "active";
    }
    get inFlight() {
        return this.activeObservations;
    }
    observe(observation, onFailure) {
        const release = this.acquire();
        if (!release)
            return;
        try {
            const result = this.options.observer.observe(observation);
            if (isPromiseLike(result)) {
                void Promise.resolve(result).then(() => release(), (error) => {
                    logCatch("warn", "telemetry.observer.rejection", error);
                    onFailure(error);
                    release();
                });
            }
            else {
                release();
            }
        }
        catch (error) {
            logCatch("warn", "telemetry.observer.observe", error);
            onFailure(error);
            release();
        }
    }
    stop() {
        if (!this.active)
            return;
        this.registrationState = "draining";
        this.options.onStopped();
    }
    whenDrained() {
        if (this.activeObservations === 0)
            return Promise.resolve();
        return this.drainPromise ??= new Promise((resolve) => {
            this.resolveDrain = resolve;
        });
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.stop();
        this.disposePromise = (async () => {
            try {
                await this.whenDrained();
                await (this.options.dispose ?? ((observer) => observer.dispose?.()))(this.options.observer);
            }
            catch (error) {
                logCatch("warn", "telemetry.observer.dispose", error);
                this.options.onDisposed(true);
                throw error;
            }
            this.registrationState = "disposed";
            this.options.onDisposed(false);
        })();
        return this.disposePromise;
    }
    acquire() {
        if (!this.active)
            return undefined;
        this.activeObservations += 1;
        let active = true;
        return () => {
            if (!active)
                return;
            active = false;
            this.activeObservations -= 1;
            if (this.activeObservations === 0) {
                this.resolveDrain?.();
                this.resolveDrain = undefined;
                this.drainPromise = undefined;
            }
        };
    }
}
function normalizeName(name) {
    const normalized = name.trim();
    if (normalized.length === 0) {
        throw new Error("Telemetry observer name must not be empty.");
    }
    return normalized;
}
function isPromiseLike(value) {
    return typeof value === "object" && value !== null && "then" in value
        && typeof value.then === "function";
}
function snapshotFeatureInput(input) {
    return {
        ...input,
        ...(input.metadata ? { metadata: { ...input.metadata } } : {}),
    };
}
function snapshotErrorInput(input) {
    return {
        ...input,
        ...(input.metadata ? { metadata: { ...input.metadata } } : {}),
    };
}
