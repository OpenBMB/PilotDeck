export function createScopedServiceToken(name) {
    const normalized = name.trim();
    if (normalized.length === 0) {
        throw new Error("Scoped service token name must not be empty.");
    }
    return Object.freeze({ id: Symbol(normalized), name: normalized });
}
export class ScopedServiceRegistry {
    name;
    parent;
    children = new Set();
    registrations = new Map();
    blockedTokens;
    nextGeneration = 0;
    registryState = "active";
    activeLeases = 0;
    drainPromise;
    resolveDrain;
    disposePromise;
    constructor(options = {}) {
        this.name = options.name?.trim() || "scope";
        this.blockedTokens = new Set(options.blockedTokens?.map((token) => token.id));
    }
    get state() {
        return this.registryState;
    }
    get inFlight() {
        return this.activeLeases;
    }
    createChild(options = {}) {
        this.assertActive("create a child scope");
        const child = new ScopedServiceRegistry(options);
        child.parent = this;
        this.children.add(child);
        return child;
    }
    register(token, service, options = {}) {
        this.assertActive(`register ${token.name}`);
        if (this.registrations.has(token.id)) {
            throw new Error(`Scoped service is already registered in ${this.name}: ${token.name}`);
        }
        const registration = this.createRegistration(token, service, options);
        this.registrations.set(token.id, registration);
        return registration;
    }
    replace(token, service, options = {}) {
        this.assertActive(`replace ${token.name}`);
        const previous = this.registrations.get(token.id);
        if (!previous) {
            throw new Error(`Scoped service is not registered in ${this.name}: ${token.name}`);
        }
        const replacement = this.createRegistration(token, service, options);
        this.registrations.set(token.id, replacement);
        return {
            registration: replacement,
            previousDisposed: previous.dispose(),
        };
    }
    has(token) {
        if (this.registryState !== "active")
            return false;
        const local = this.registrations.get(token.id);
        if (local?.active)
            return true;
        if (this.blockedTokens.has(token.id))
            return false;
        return this.parent?.has(token) ?? false;
    }
    acquire(token) {
        this.assertActive(`acquire ${token.name}`);
        const local = this.registrations.get(token.id);
        const lease = local?.acquire();
        if (lease)
            return this.trackLease(lease);
        if (this.blockedTokens.has(token.id)) {
            throw new Error(`Scoped service inheritance is blocked: ${token.name}`);
        }
        if (this.parent)
            return this.trackLease(this.parent.acquire(token));
        throw new Error(`Scoped service is not registered: ${token.name}`);
    }
    async run(token, operation) {
        const lease = this.acquire(token);
        try {
            return await operation(lease.service, lease.generation);
        }
        finally {
            lease.release();
        }
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.registryState = "draining";
        this.disposePromise = this.disposeOwnedResources();
        return this.disposePromise;
    }
    createRegistration(token, service, options) {
        const generation = ++this.nextGeneration;
        let registration;
        registration = new ScopedServiceRegistrationImpl({
            token,
            service,
            generation,
            disposeService: options.dispose,
            onStopped: () => {
                if (this.registrations.get(token.id) === registration) {
                    this.registrations.delete(token.id);
                }
            },
        });
        return registration;
    }
    async disposeOwnedResources() {
        const children = [...this.children].reverse();
        const registrations = [...this.registrations.values()].reverse();
        for (const registration of registrations)
            registration.stop();
        const childResults = await Promise.allSettled(children.map((child) => child.dispose()));
        await this.whenDrained();
        const registrationResults = await Promise.allSettled(registrations.map((registration) => registration.dispose()));
        this.children.clear();
        this.registrations.clear();
        this.registryState = "disposed";
        this.parent?.children.delete(this);
        const errors = [...childResults, ...registrationResults]
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason);
        if (errors.length > 0) {
            throw new AggregateError(errors, `Failed to dispose scoped services in ${this.name}.`);
        }
    }
    assertActive(action) {
        if (this.registryState !== "active") {
            throw new Error(`Cannot ${action}; scoped service registry ${this.name} is ${this.registryState}.`);
        }
    }
    trackLease(lease) {
        this.activeLeases += 1;
        let active = true;
        return {
            service: lease.service,
            generation: lease.generation,
            get active() {
                return active;
            },
            release: () => {
                if (!active)
                    return;
                active = false;
                lease.release();
                this.activeLeases -= 1;
                if (this.activeLeases === 0) {
                    this.resolveDrain?.();
                    this.resolveDrain = undefined;
                    this.drainPromise = undefined;
                }
            },
        };
    }
    whenDrained() {
        if (this.activeLeases === 0)
            return Promise.resolve();
        if (!this.drainPromise) {
            this.drainPromise = new Promise((resolve) => {
                this.resolveDrain = resolve;
            });
        }
        return this.drainPromise;
    }
}
class ScopedServiceRegistrationImpl {
    tokenName;
    generation;
    service;
    disposeService;
    onStopped;
    registrationState = "active";
    activeLeases = 0;
    drainPromise;
    resolveDrain;
    disposePromise;
    constructor(options) {
        this.tokenName = options.token.name;
        this.generation = options.generation;
        this.service = options.service;
        this.disposeService = options.disposeService;
        this.onStopped = options.onStopped;
    }
    get state() {
        return this.registrationState;
    }
    get active() {
        return this.registrationState === "active";
    }
    get inFlight() {
        return this.activeLeases;
    }
    acquire() {
        if (!this.active)
            return undefined;
        this.activeLeases += 1;
        let active = true;
        return {
            service: this.service,
            generation: this.generation,
            get active() {
                return active;
            },
            release: () => {
                if (!active)
                    return;
                active = false;
                this.activeLeases -= 1;
                if (this.activeLeases === 0) {
                    this.resolveDrain?.();
                    this.resolveDrain = undefined;
                    this.drainPromise = undefined;
                }
            },
        };
    }
    stop() {
        if (!this.active)
            return;
        this.registrationState = "draining";
        this.onStopped();
    }
    whenDrained() {
        if (this.activeLeases === 0)
            return Promise.resolve();
        if (!this.drainPromise) {
            this.drainPromise = new Promise((resolve) => {
                this.resolveDrain = resolve;
            });
        }
        return this.drainPromise;
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.stop();
        this.disposePromise = this.finishDispose();
        return this.disposePromise;
    }
    async finishDispose() {
        try {
            await this.whenDrained();
            await this.disposeService?.(this.service);
        }
        finally {
            this.registrationState = "disposed";
        }
    }
}
