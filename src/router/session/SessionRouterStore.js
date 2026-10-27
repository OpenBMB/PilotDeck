const DEFAULT_CAPACITY = 500;
const DEFAULT_TTL_MS = 60 * 60 * 1000;
export class SessionRouterStore {
    capacity;
    ttlMs;
    now;
    map = new Map();
    constructor(options = {}) {
        this.capacity = Math.max(1, options.capacity ?? DEFAULT_CAPACITY);
        this.ttlMs = Math.max(1, options.ttlMs ?? DEFAULT_TTL_MS);
        this.now = options.now ?? (() => Date.now());
    }
    get(sessionId, isSubagent) {
        const key = makeKey(sessionId, isSubagent);
        const slot = this.map.get(key);
        if (!slot) {
            return undefined;
        }
        if (slot.expiresAt < this.now()) {
            this.map.delete(key);
            return undefined;
        }
        this.map.delete(key);
        this.map.set(key, slot);
        return slot.state;
    }
    set(state) {
        const key = makeKey(state.sessionId, state.isSubagent);
        const slot = {
            key,
            state,
            expiresAt: this.now() + this.ttlMs,
        };
        if (this.map.has(key)) {
            this.map.delete(key);
        }
        else {
            while (this.map.size >= this.capacity) {
                const oldestKey = this.map.keys().next().value;
                if (oldestKey === undefined) {
                    break;
                }
                this.map.delete(oldestKey);
            }
        }
        this.map.set(key, slot);
    }
    delete(sessionId, isSubagent) {
        this.map.delete(makeKey(sessionId, isSubagent));
    }
    size() {
        return this.map.size;
    }
    clear() {
        this.map.clear();
    }
}
function makeKey(sessionId, isSubagent) {
    return JSON.stringify([sessionId, isSubagent]);
}
