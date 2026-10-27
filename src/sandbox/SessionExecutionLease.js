import { logCatch } from "../tool/catchLogging.js";
import { SessionExecutionProviderError, } from "./SessionExecutionProvider.js";
/** Serializes creation and gives one session a single provider handle. */
export class SessionExecutionLease {
    provider;
    binding;
    handle;
    acquirePromise;
    released = false;
    releasePromise;
    closingDisposal;
    constructor(provider, binding) {
        this.provider = provider;
        this.binding = binding;
    }
    acquire() {
        if (this.released)
            return Promise.reject(this.closedError());
        if (this.handle)
            return Promise.resolve(this.handle);
        if (!this.acquirePromise) {
            this.acquirePromise = this.provider.createSession(this.binding).then((handle) => {
                if (this.released) {
                    this.closingDisposal = Promise.resolve().then(() => handle.dispose());
                    return this.closingDisposal.then(() => Promise.reject(this.closedError()));
                }
                this.handle = handle;
                return handle;
            }).finally(() => { this.acquirePromise = undefined; });
        }
        return this.acquirePromise;
    }
    async stop(reason) {
        const handle = this.handle;
        if (handle)
            await handle.stop(reason);
    }
    release() {
        if (this.releasePromise)
            return this.releasePromise;
        this.released = true;
        const pending = this.acquirePromise;
        const handle = this.handle;
        this.handle = undefined;
        this.releasePromise = (async () => {
            if (handle)
                await handle.dispose();
            if (pending) {
                // Creation failure belongs to acquire; cleanup failure belongs to both callers.
                await pending.catch((caughtError) => { logCatch("warn", "sandbox.SessionExecutionLease.release.catch52", caughtError, { sessionKey: this.binding.sessionKey, generation: this.binding.generation, providerId: this.provider.id }); return undefined; });
                await this.closingDisposal;
            }
        })();
        return this.releasePromise;
    }
    closedError() {
        return new SessionExecutionProviderError(`Session execution lease is closed: ${this.binding.sessionKey}`, "session_closed");
    }
}
