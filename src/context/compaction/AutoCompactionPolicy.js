import { TokenBudgetManager } from "../budget/TokenBudgetManager.js";
/**
 * Decides when the loop should call `CompactionEngine` proactively. Uses the
 * staged PilotDeck thresholds (warn 80% / block 90%) but pushes
 * the actual model call out to AgentLoop (decision §3.2).
 */
export class AutoCompactionPolicy {
    tokenBudget;
    constructor(options = {}) {
        this.tokenBudget = options.tokenBudget ?? new TokenBudgetManager();
    }
    evaluate(messages, maxContextTokens, options = {}) {
        const snapshot = this.tokenBudget.evaluate(messages, maxContextTokens, {
            reservedOutputTokens: options.reservedOutputTokens,
        });
        return this.evaluateSnapshot(snapshot);
    }
    evaluateSnapshot(snapshot) {
        if (snapshot.state === "blocking") {
            return { type: "trigger", snapshot, reason: "blocking_threshold" };
        }
        if (snapshot.state === "warning") {
            return { type: "trigger", snapshot, reason: "warning_threshold" };
        }
        return { type: "skip", snapshot };
    }
}
