export const AGENT_TURN_CAPABILITIES = Symbol("pilotdeck.agent-turn-capabilities");
export const NOOP_CONTEXT = Symbol("pilotdeck.agent-turn-noop-context");
export function isNoopAgentTurnContextPort(value) {
    return value[NOOP_CONTEXT] === true;
}
export function isAgentTurnCapabilities(value) {
    return typeof value === "object"
        && value !== null
        && value[AGENT_TURN_CAPABILITIES] === true;
}
