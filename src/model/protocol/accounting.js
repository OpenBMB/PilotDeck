export function invocationAccounting(invocationId, attempts, coverage = "attempts") {
    return structuredClone({ invocationId, coverage, attempts, knownCostUsd: attempts.reduce((sum, a) => sum + (a.costUsd ?? 0), 0) });
}
