/**
 * Map a gateway `CronRunOutcome` (+ finishedAt presence) to a
 * UI-facing status. Centralised here so all clients share the same
 * mapping instead of reimplementing it.
 */
export function mapCronRunOutcome(outcome, finishedAt) {
    if (!outcome)
        return finishedAt ? "result_unknown" : "running";
    if (outcome === "result_unknown")
        return "result_unknown";
    if (outcome === "completed")
        return "completed";
    if (outcome === "failed" || outcome === "aborted" || outcome === "stopped")
        return "failed";
    return "completed";
}
