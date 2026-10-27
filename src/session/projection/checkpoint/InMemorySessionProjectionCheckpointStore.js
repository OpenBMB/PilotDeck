import { parseSessionProjectionCheckpointEnvelope, } from "./SessionProjectionCheckpointStore.js";
export class InMemorySessionProjectionCheckpointStore {
    checkpoints = new Map();
    async load(sessionId) {
        const checkpoint = this.checkpoints.get(sessionId);
        return checkpoint
            ? parseSessionProjectionCheckpointEnvelope(structuredClone(checkpoint), sessionId)
            : undefined;
    }
    async save(envelope) {
        const stable = parseSessionProjectionCheckpointEnvelope(structuredClone(envelope), envelope.sessionId);
        this.checkpoints.set(envelope.sessionId, stable);
    }
}
