export class ModelRecoveryState {
    attempts = new Set();
    counts = { output: 0, empty: 0, json: 0, stream: 0, unknownFinish: 0 };
    limits = { output: 50, empty: 3, json: 3, stream: 2, unknownFinish: 2 };
    attempted(kind) { return this.attempts.has(kind); }
    markAttempt(kind) { this.attempts.add(kind); }
    resetAttempt(kind) { this.attempts.delete(kind); }
    count(kind) { return this.counts[kind]; }
    limit(kind) { return this.limits[kind]; }
    increment(kind) { this.counts[kind]++; }
    resetCount(kind) { this.counts[kind] = 0; }
    /** 本批工具已走出全量参数失败；只重置原实现允许再次恢复的故障。 */
    resetAfterToolProgress() {
        this.resetCount("output");
        this.resetCount("empty");
        this.resetAttempt("outputRetry");
        this.resetAttempt("emptyRetry");
        this.resetAttempt("imageStrip");
    }
}
