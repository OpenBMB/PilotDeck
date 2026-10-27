const SUBAGENT_DEFINITION_IDS = ["general-purpose", "explore", "plan", "verify"];
export function createSubagentContinuationTool(port) {
    return {
        name: "subagent",
        aliases: ["continuable_subagent"],
        description: `Start a continuable background subagent. Available types: ${SUBAGENT_DEFINITION_IDS.join(", ")}. The call returns after the initial message is durably admitted.`,
        kind: "agent",
        requiredRuntimeCapabilities: ["subagent_fork"],
        inputSchema: {
            type: "object",
            required: ["description", "prompt"],
            additionalProperties: false,
            properties: {
                description: { type: "string", description: "Short label for the delegated task." },
                prompt: { type: "string", description: "Initial directive for the background subagent." },
                subagent_type: {
                    type: "string",
                    description: `Subagent definition. Available: ${SUBAGENT_DEFINITION_IDS.join(", ")}.`,
                },
            },
        },
        outputSchema: {
            type: "object",
            required: ["subagentId", "messageId", "turnId"],
            additionalProperties: false,
            properties: {
                subagentId: { type: "string" },
                messageId: { type: "string" },
                turnId: { type: "string" },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => true,
        isOpenWorld: () => true,
        execute: async (input, context) => {
            const definitionId = input.subagent_type ?? "general-purpose";
            const admission = await port.start({
                ...(context.currentToolCallId === undefined ? {} : {
                    requestId: context.currentToolCallId,
                    requestScope: {
                        turnId: context.turnId,
                        ...(context.execution?.runId === undefined ? {} : { runId: context.execution.runId }),
                        ...(context.execution?.operationId === undefined ? {} : { operationId: context.execution.operationId }),
                    },
                }),
                label: input.description,
                definitionId,
                prompt: input.prompt,
                abortSignal: context.abortSignal,
                ...(context.operationDeadline === undefined ? {} : { operationDeadline: context.operationDeadline }),
                ...(context.subagentTimeoutMs === undefined ? {} : { timeoutMs: context.subagentTimeoutMs }),
            });
            return admissionOutput(admission);
        },
    };
}
export function createSendMessageTool(port) {
    return {
        name: "send_message",
        description: "Send a follow-up message to a continuable subagent. The call returns after durable admission.",
        kind: "agent",
        requiredRuntimeCapabilities: ["subagent_fork"],
        inputSchema: {
            type: "object",
            required: ["subagent_id", "message"],
            additionalProperties: false,
            properties: {
                subagent_id: { type: "string", description: "Stable continuable subagent id." },
                message: { type: "string", description: "Message to enqueue for the subagent." },
            },
        },
        outputSchema: {
            type: "object",
            required: ["subagentId", "messageId", "turnId"],
            additionalProperties: false,
            properties: {
                subagentId: { type: "string" },
                messageId: { type: "string" },
                turnId: { type: "string" },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => true,
        isOpenWorld: () => true,
        execute: async (input, context) => {
            const admission = await port.followup({
                childSessionId: input.subagent_id,
                message: input.message,
                abortSignal: context.abortSignal,
                ...(context.operationDeadline === undefined ? {} : { operationDeadline: context.operationDeadline }),
                ...(context.subagentTimeoutMs === undefined ? {} : { timeoutMs: context.subagentTimeoutMs }),
            });
            return admissionOutput(admission);
        },
    };
}
function admissionOutput(admission) {
    return {
        data: {
            subagentId: admission.childSessionId,
            messageId: admission.itemId,
            turnId: admission.turnId,
        },
        content: [{
                type: "text",
                text: `accepted message ${admission.itemId} for subagent ${admission.childSessionId}`,
            }],
    };
}
