const DEFAULT_DEGRADE_THRESHOLD = 3;
const DEFAULT_OPEN_THRESHOLD = 5;
const DEFAULT_OPEN_DURATION_MS = 30_000;
const DEFAULT_WINDOW_SIZE = 20;
/**
 * Lightweight circuit-breaker that tracks per-provider health.
 *
 * Three+ states:
 *   healthy  → degraded (after `degradeThreshold` consecutive failures)
 *   degraded → open     (after `openThreshold` consecutive failures)
 *   open     → half_open (after `openDurationMs` has elapsed)
 *   half_open → healthy  (probe succeeds) or open (probe fails)
 *
 * The tracker never blocks requests for explicitly-chosen providers
 * (the caller is responsible for that check).
 */
export class ProviderHealthTracker {
    records = new Map();
    degradeThreshold;
    openThreshold;
    openDurationMs;
    windowSize;
    now;
    constructor(options) {
        this.degradeThreshold = options?.degradeThreshold ?? DEFAULT_DEGRADE_THRESHOLD;
        this.openThreshold = options?.openThreshold ?? DEFAULT_OPEN_THRESHOLD;
        this.openDurationMs = options?.openDurationMs ?? DEFAULT_OPEN_DURATION_MS;
        this.windowSize = options?.windowSize ?? DEFAULT_WINDOW_SIZE;
        this.now = options?.now ?? Date.now;
    }
    getOrCreate(providerId) {
        let rec = this.records.get(providerId);
        if (!rec) {
            rec = { state: "healthy", consecutiveFailures: 0, openedAt: 0, window: [] };
            this.records.set(providerId, rec);
        }
        return rec;
    }
    recordSuccess(providerId) {
        const rec = this.getOrCreate(providerId);
        rec.consecutiveFailures = 0;
        rec.window.push(true);
        if (rec.window.length > this.windowSize)
            rec.window.shift();
        if (rec.state === "half_open" || rec.state === "degraded" || rec.state === "open") {
            rec.state = "healthy";
        }
    }
    recordFailure(providerId) {
        const rec = this.getOrCreate(providerId);
        rec.consecutiveFailures++;
        rec.window.push(false);
        if (rec.window.length > this.windowSize)
            rec.window.shift();
        if (rec.consecutiveFailures >= this.openThreshold) {
            if (rec.state !== "open") {
                rec.state = "open";
                rec.openedAt = this.now();
            }
        }
        else if (rec.consecutiveFailures >= this.degradeThreshold) {
            if (rec.state === "healthy") {
                rec.state = "degraded";
            }
        }
        if (rec.state === "half_open") {
            rec.state = "open";
            rec.openedAt = this.now();
        }
    }
    getState(providerId) {
        const rec = this.records.get(providerId);
        if (!rec)
            return "healthy";
        if (rec.state === "open" && this.now() - rec.openedAt >= this.openDurationMs) {
            rec.state = "half_open";
        }
        return rec.state;
    }
    /**
     * Returns true when the provider should be skipped (circuit is open).
     * `half_open` allows one probe request through.
     */
    shouldSkip(providerId) {
        return this.getState(providerId) === "open";
    }
    /**
     * Returns true when the provider is in a healthy or half_open (probing) state
     * and can accept requests.
     */
    isAvailable(providerId) {
        const state = this.getState(providerId);
        return state !== "open";
    }
    getSuccessRate(providerId) {
        const rec = this.records.get(providerId);
        if (!rec || rec.window.length === 0)
            return 1;
        return rec.window.filter(Boolean).length / rec.window.length;
    }
    reset(providerId) {
        this.records.delete(providerId);
    }
    resetAll() {
        this.records.clear();
    }
    snapshot() {
        const result = new Map();
        for (const [id, rec] of this.records) {
            result.set(id, {
                state: this.getState(id),
                successRate: this.getSuccessRate(id),
                consecutiveFailures: rec.consecutiveFailures,
            });
        }
        return result;
    }
}
