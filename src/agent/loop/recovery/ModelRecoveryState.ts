/** 每次 run 独立的模型恢复计数；由 内置恢复插件的阶段在原有边界标记、递增和重置。 */
type RecoveryAttempt = "compact" | "outputRetry" | "emptyRetry" | "reasoningContent" | "imageStrip";
type RecoveryCounter = "output" | "empty" | "json" | "stream" | "unknownFinish";
export class ModelRecoveryState {
  private readonly attempts = new Set<RecoveryAttempt>();
  private readonly counts: Record<RecoveryCounter, number> = { output: 0, empty: 0, json: 0, stream: 0, unknownFinish: 0 };
  private readonly limits: Readonly<Record<RecoveryCounter, number>> = { output: 50, empty: 3, json: 3, stream: 2, unknownFinish: 2 };
  attempted(kind: RecoveryAttempt): boolean { return this.attempts.has(kind); }
  markAttempt(kind: RecoveryAttempt): void { this.attempts.add(kind); }
  resetAttempt(kind: RecoveryAttempt): void { this.attempts.delete(kind); }
  count(kind: RecoveryCounter): number { return this.counts[kind]; }
  limit(kind: RecoveryCounter): number { return this.limits[kind]; }
  increment(kind: RecoveryCounter): void { this.counts[kind]++; }
  resetCount(kind: RecoveryCounter): void { this.counts[kind] = 0; }
  /** 本批工具已走出全量参数失败；只重置原实现允许再次恢复的故障。 */
  resetAfterToolProgress(): void {
    this.resetCount("output"); this.resetCount("empty");
    this.resetAttempt("outputRetry"); this.resetAttempt("emptyRetry"); this.resetAttempt("imageStrip");
  }
}
