import { getSubagentDefinition } from "./builtinSubagentTypes.js";
/** Bind the consumer contract to one exact live parent and one provider selection. */
export function bindSubagentContinuationPort(args) {
    return {
        start: (request) => {
            const definitionId = request.definitionId ?? "general-purpose";
            const definition = getSubagentDefinition(definitionId);
            if (!definition)
                throw new Error(`Unknown subagent type: ${definitionId}`);
            return args.manager.start({
                provider: args.provider,
                label: request.label,
                parent: args.parent,
                definition,
                parentConfig: args.parentConfig,
                parentDependencies: args.parentDependencies,
                input: textInput(request.prompt),
                ...(request.operationDeadline === undefined ? {} : { operationDeadline: request.operationDeadline }),
                ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
                ...(request.requestId === undefined ? {} : {
                    requestId: request.requestId,
                    requestScope: request.requestScope && { ...request.requestScope },
                }),
                abortSignal: request.abortSignal,
            });
        },
        followup: (request) => args.manager.followup({
            childSessionId: request.childSessionId,
            parent: args.parent,
            input: textInput(request.message),
            ...(request.operationDeadline === undefined ? {} : { operationDeadline: request.operationDeadline }),
            ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
            abortSignal: request.abortSignal,
        }),
    };
}
function textInput(text) {
    return { type: "text", text };
}
