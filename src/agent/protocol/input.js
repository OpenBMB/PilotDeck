/** User-visible execution modes accepted at the Agent input boundary. */
export const AGENT_RUN_MODES = ["agent", "plan", "ask"];
/** Parse a wire/UI value without choosing a caller-specific fallback. */
export function parseAgentRunMode(value) {
    return typeof value === "string" && AGENT_RUN_MODES.some((mode) => mode === value)
        ? value
        : undefined;
}
