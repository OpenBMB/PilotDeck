import { buildCachePlan } from "./CachePlan.js";
/** Native in-memory prompt-cache generation coordinator. */
export class PromptCacheCoordinator {
    bySession = new Map();
    resetSessions = new Set();
    createPlan(sessionId, input, options = {}) {
        const fingerprint = buildCachePlan(input, 0)?.fingerprint;
        const previous = this.bySession.get(sessionId);
        const commit = options.commit !== false;
        const forceReset = commit
            ? this.resetSessions.delete(sessionId)
            : this.resetSessions.has(sessionId);
        if (!fingerprint)
            return undefined;
        if (forceReset || fingerprint !== previous?.fingerprint) {
            const generation = (previous?.generation ?? 0) + 1;
            if (commit)
                this.bySession.set(sessionId, { fingerprint, generation });
            return buildCachePlan(input, generation);
        }
        return buildCachePlan(input, previous.generation);
    }
    reset(sessionId) {
        if (sessionId)
            this.resetSessions.add(sessionId);
    }
    release(sessionId) {
        if (!sessionId)
            return;
        this.bySession.delete(sessionId);
        this.resetSessions.delete(sessionId);
    }
}
