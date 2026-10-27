export function createCronStopTool(runtime) {
    return {
        name: "cron_stop",
        title: "Stop Cron Run",
        description: "Stop a currently running Cron run. One-time tasks are removed after being stopped.",
        kind: "session",
        inputSchema: {
            type: "object",
            additionalProperties: false,
            properties: {
                taskId: { type: "string" },
                runId: { type: "string" },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => false,
        execute: async (input, context) => {
            const result = await runtime.stopTask({
                ...input,
                projectKey: context.cwd,
            });
            return {
                content: [{ type: "json", value: result }],
                data: result,
            };
        },
    };
}
