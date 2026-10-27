export class AgentRuntimeError extends Error {
    code;
    details;
    name = "AgentRuntimeError";
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
export function agentError(code, message, details, userHint) {
    const result = { code, message, details };
    if (userHint) {
        result.userHint = userHint;
    }
    return result;
}
export function normalizeAgentError(error) {
    if (error instanceof AgentRuntimeError) {
        return agentError(error.code, error.message, error.details);
    }
    if (error instanceof Error) {
        return agentError("agent_invalid_state", error.message);
    }
    return agentError("agent_invalid_state", String(error));
}
