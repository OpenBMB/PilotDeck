/** Sidecar provider factory. The implementation is kept in the
 * compatibility session facade so existing direct callers retain behavior. */
export function createSidecarSubagentProvider() {
    return {
        name: "pilotdeck-sidecar",
        capabilities: {
            continuation: true,
            depthLimit: true,
            toolFilter: true,
        },
        prepareContinuable: async () => ({}),
        start: async (request) => {
            const { SubAgentSession } = await import("./SubAgentSession.js");
            const result = new SubAgentSession({
                ...request,
                parentDependencies: {
                    ...request.parentDependencies,
                    subagentProvider: undefined,
                    subagentProviders: undefined,
                },
            }).runSidecar(request.descriptor);
            return {
                result,
                dispose: async () => undefined,
            };
        },
    };
}
