/**
 * Serializes short-lived writer runtimes for one session inside one process.
 *
 * A persistent AgentSession owns its own long-lived SessionRuntime. Consumers
 * that materialize a transient runtime to append metadata or status must first
 * restore the durable sequence, so concurrent transient writers need one
 * application-owned admission point.
 */
export class ProjectSessionWriteCoordinator {
    tails = new Map();
    run(scope, operation) {
        const key = JSON.stringify([scope.projectRoot, scope.pilotHome, scope.sessionId]);
        const previous = this.tails.get(key) ?? Promise.resolve();
        let release;
        const tail = new Promise((resolve) => {
            release = resolve;
        });
        this.tails.set(key, tail);
        return previous
            .then(operation)
            .finally(() => {
            release();
            if (this.tails.get(key) === tail)
                this.tails.delete(key);
        });
    }
}
