import { SessionExecutionProviderError } from "./SessionExecutionProvider.js";
import { logCatch } from "../tool/catchLogging.js";
/** Keeps fork storage reserved until its first settlement actually finishes. */
export class SessionExecutionForks {
    keys = new Set();
    pending = new Set();
    closed = false;
    disposal;
    has(key) { return this.keys.has(key); }
    run(source, target, create) {
        if (this.closed)
            return Promise.reject(new SessionExecutionProviderError("Fork owner is disposed", "provider_unavailable"));
        if (source === target || this.keys.has(source) || this.keys.has(target)) {
            return Promise.reject(new SessionExecutionProviderError("Session fork storage is already active", "session_conflict"));
        }
        this.keys.add(source);
        this.keys.add(target);
        const release = () => {
            this.keys.delete(source);
            this.keys.delete(target);
            this.pending.delete(ready);
        };
        let settlement;
        const ready = Promise.resolve().then(create).then(transaction => {
            const settle = (operation) => settlement ??= Promise.resolve()
                .then(() => transaction[operation]()).then(release, error => {
                logCatch("warn", "sandbox.fork.settle", error);
                throw error;
            });
            return { commit: () => settle("commit"), rollback: () => settle("rollback") };
        }, error => { logCatch("warn", "sandbox.fork.create", error); release(); throw error; });
        this.pending.add(ready);
        return ready.then(async (transaction) => {
            if (this.closed) {
                await transaction.rollback();
                throw new SessionExecutionProviderError("Fork owner closed during creation", "session_closed");
            }
            return transaction;
        });
    }
    dispose() {
        if (this.disposal)
            return this.disposal;
        this.closed = true;
        return this.disposal = (async () => {
            const results = await Promise.allSettled([...this.pending].map(async (ready) => (await ready).rollback()));
            const errors = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
            if (errors.length)
                throw new AggregateError(errors, "Session forks failed to drain");
        })();
    }
}
