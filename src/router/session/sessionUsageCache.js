export class SessionUsageCache {
    map = new Map();
    capacity;
    constructor(capacity = 500) {
        this.capacity = Math.max(1, capacity);
    }
    get(sessionId) {
        return this.map.get(sessionId);
    }
    observe(sessionId, usage) {
        if (!usage) {
            return;
        }
        if (this.map.has(sessionId)) {
            this.map.delete(sessionId);
        }
        else if (this.map.size >= this.capacity) {
            const oldest = this.map.keys().next().value;
            if (oldest !== undefined) {
                this.map.delete(oldest);
            }
        }
        this.map.set(sessionId, usage);
    }
    clear() {
        this.map.clear();
    }
}
