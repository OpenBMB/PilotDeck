import type { CanonicalUsage } from "./canonical.js";

/** 模型执行事实；不混入最终回复的 usage。 */
export type ModelAttemptAccounting = {
  attemptId: string;
  provider: string;
  model: string;
  status: "completed" | "failed" | "cancelled";
  usage?: CanonicalUsage;
  usageSource: "provider" | "estimated" | "unknown";
  costUsd?: number;
  costSource: string;
};
export type ModelInvocationAccounting = {
  invocationId: string;
  coverage: "attempts" | "single_attempt_estimate";
  attempts: ModelAttemptAccounting[];
  knownCostUsd: number;
};
export function invocationAccounting(invocationId: string, attempts: ModelAttemptAccounting[], coverage: ModelInvocationAccounting["coverage"] = "attempts"): ModelInvocationAccounting {
  return structuredClone({ invocationId, coverage, attempts, knownCostUsd: attempts.reduce((sum, a) => sum + (a.costUsd ?? 0), 0) });
}
