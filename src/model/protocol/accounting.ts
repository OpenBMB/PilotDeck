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
  /** Missing means completeness is unknown; knownCostUsd remains a known subtotal. */
  completeness?: {
    unknownUsageCount: number;
    unknownCostCount: number;
    legacyUnknownCount: number;
  };
};

export type ModelInvocationIdentity = Readonly<{
  sessionId: string;
  turnId: string;
  runId: string;
  operationId: string;
  invocationId: string;
}>;

export type ModelInvocationAccountingQueryResult =
  | { state: "settled"; accounting: ModelInvocationAccounting }
  | { state: "unknown" };

/** The original host settlement owner; queries never invoke the model. */
export type ModelInvocationSettlementPort = {
  record(identity: ModelInvocationIdentity, accounting: ModelInvocationAccounting): Promise<void>;
  query(identity: ModelInvocationIdentity): Promise<ModelInvocationAccountingQueryResult>;
};

export function invocationAccounting(invocationId: string, attempts: ModelAttemptAccounting[], coverage: ModelInvocationAccounting["coverage"] = "attempts"): ModelInvocationAccounting {
  return structuredClone({ invocationId, coverage, attempts, knownCostUsd: attempts.reduce((sum, a) => sum + (a.costUsd ?? 0), 0) });
}
