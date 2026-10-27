import { buildPostCompactMessages, truncateHeadPreservingCheckpoint, } from "./CompactionEngine.js";
import { createCompactionOrchestrator, } from "./CompactionOrchestrator.js";
/** Native provider adapter for the existing PilotDeck compaction algorithms. */
export function createNativeCompactionPort(options) {
    const tokenBudget = options.tokenBudget;
    const policy = options.autoCompactionPolicy;
    const summary = options.compactionEngine;
    const micro = options.microCompaction;
    const snip = options.snipEngine;
    const recovery = options.overflowRecovery;
    if (!tokenBudget && !policy && !summary && !micro && !snip && !recovery)
        return undefined;
    const port = {
        ...(tokenBudget
            ? {
                budget: {
                    evaluate: (messages, maxContextTokens, evaluateOptions) => tokenBudget.evaluate(messages, maxContextTokens, evaluateOptions),
                    estimateMessagesTokens: (messages) => tokenBudget.estimateMessagesTokens(messages),
                },
            }
            : {}),
        ...(policy ? { policy } : {}),
        ...(summary ? { summary } : {}),
        ...(micro ? { micro } : {}),
        ...(snip ? { snip } : {}),
        ...(recovery ? { recovery } : {}),
        buildPostCompactMessages,
        truncateHeadPreservingCheckpoint,
    };
    port.autoCompact = createCompactionOrchestrator(port, {
        maxContextTokens: options.maxContextTokens ?? 8192,
        log: options.log,
        onAutomaticTrigger: options.onAutomaticTrigger,
    });
    return port;
}
