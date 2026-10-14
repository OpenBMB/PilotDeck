/** Caller-owned, single-session budget. Create a fresh instance for each session. */
export function createBudgetHooks(totalUsd) {
  if (!Number.isFinite(totalUsd) || totalUsd <= 0) throw new Error("Budget must be positive and finite.");
  let spentUsd = 0;
  const recorded = new Set();
  let unknownCost = false;
  const block = reason => ({ continue: false, stopReason: reason });
  return {
    // Also prevent another submitted turn once the caller's session budget is exhausted.
    UserPromptSubmit: [{ hooks: [() => unknownCost ? block("Invocation cost is unknown.")
      : spentUsd >= totalUsd ? block("Caller budget reached.") : {}] }],
    PostModelInvocation: [{ hooks: [({ accounting }) => {
      // Choosing to stop on missing prices is this example's policy, not a kernel default.
      if (!accounting || !accounting.attempts.length || accounting.attempts.some(attempt =>
        !Number.isFinite(attempt.costUsd) || attempt.costUsd < 0)) {
        unknownCost = true;
        return block("Invocation cost is unknown.");
      }
      if (!recorded.has(accounting.invocationId)) {
        recorded.add(accounting.invocationId);
        spentUsd += accounting.knownCostUsd;
      }
      return spentUsd >= totalUsd ? block("Caller budget reached.") : {};
    }] }],
  };
}
