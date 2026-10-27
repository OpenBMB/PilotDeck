export const COMPACTION_BUDGET_CONTRACT_ERROR_CODE = "COMPACTION_BUDGET_CONTRACT_INVALID";
/** Derive the public budget intent from an in-process auto-compaction call. */
export function projectCompactionBudget(input) {
    return {
        stage: input.budgetStage ?? (input.allowFallbackOnFailure === true
            ? "recovery"
            : input.maxContextTokens === undefined
                ? "pre_route"
                : "routed"),
        trigger: input.trigger ?? "auto",
        ...(input.maxContextTokens !== undefined ? { maxContextTokens: input.maxContextTokens } : {}),
        ...(input.reservedOutputTokens !== undefined ? { reservedOutputTokens: input.reservedOutputTokens } : {}),
        ...(input.manualForce !== undefined ? { manualForce: input.manualForce } : {}),
        ...(input.allowFallbackOnFailure !== undefined ? { allowFallbackOnFailure: input.allowFallbackOnFailure } : {}),
        ...(input.budgetRequest ? { request: input.budgetRequest } : {}),
        ...(input.budgetPreparation ? { preparation: input.budgetPreparation } : {}),
        ...(input.budgetCalibration ? { calibration: input.budgetCalibration } : {}),
    };
}
