import { logCaughtError } from "../../diagnostics/catchLog.js";
import { createSessionProjectionCheckpointEnvelope, } from "./SessionProjectionCheckpointStore.js";
export class SessionProjectionCheckpointBinding {
    options;
    subscription;
    writeTail = Promise.resolve();
    activeValue = true;
    disposePromise;
    constructor(options) {
        this.options = options;
        this.subscription = options.runtime.subscribe((entry) => {
            if (entry.type === "turn_result")
                this.schedule();
        });
    }
    get active() {
        return this.activeValue;
    }
    async flush() {
        if (!this.activeValue)
            return;
        this.schedule();
        await this.writeTail;
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.activeValue = false;
        this.subscription.dispose();
        this.disposePromise = this.writeTail;
        return this.disposePromise;
    }
    schedule() {
        if (!this.activeValue)
            return;
        const write = this.writeTail.then(() => this.captureAndSave());
        this.writeTail = write.catch((error) => {
            logCaughtError("src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:48 SessionProjectionCheckpointBinding.schedule", error, { sessionId: this.options.sessionId });
            try {
                this.options.onError?.(error);
            }
            catch (caughtError) {
                logCaughtError("src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:51 SessionProjectionCheckpointBinding.schedule", caughtError, { sessionId: this.options.sessionId });
                // Cache diagnostics must not make a disposable projection cache authoritative.
            }
        });
    }
    async captureAndSave() {
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const readResult = await this.options.runtime.read();
            const projectionAsOf = this.options.projections.snapshot([]).asOfSequence;
            const checkpoint = this.options.projections.checkpoint();
            const logAsOf = lastSequence(readResult.entries);
            if (projectionAsOf !== logAsOf)
                continue;
            await this.options.store.save(createSessionProjectionCheckpointEnvelope(this.options.sessionId, projectionAsOf, checkpoint, readResult.entries));
            return;
        }
        throw new Error(`Could not capture a consistent projection checkpoint for ${this.options.sessionId}.`);
    }
}
function lastSequence(entries) {
    return entries.reduce((maximum, entry) => Math.max(maximum, entry.sequence), -1);
}
