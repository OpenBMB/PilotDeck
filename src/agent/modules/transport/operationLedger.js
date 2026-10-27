export class AgentLoopResultUnknownError extends Error {
    code = "AGENT_LOOP_RESULT_UNKNOWN";
    constructor(message = "AgentLoop terminal outcome is result_unknown and host reconciliation found no final result.") {
        super(message);
        this.name = "AgentLoopResultUnknownError";
    }
}
export function isAgentLoopResultUnknownError(error) {
    return error instanceof AgentLoopResultUnknownError
        || (error instanceof Error && error.code === "AGENT_LOOP_RESULT_UNKNOWN");
}
