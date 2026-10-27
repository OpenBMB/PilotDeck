export function createCronListTool(runtime) {
    return {
        name: "cron_list",
        title: "List Cron Tasks",
        description: "List scheduled Cron tasks and optionally recent Cron run history.",
        kind: "session",
        inputSchema: {
            type: "object",
            additionalProperties: false,
            properties: {
                includeHistory: { type: "boolean" },
                limit: { type: "number" },
            },
        },
        isReadOnly: () => true,
        isConcurrencySafe: () => true,
        execute: async (input, context) => {
            const result = await runtime.listTasks({
                ...(input ?? {}),
                projectKey: context.cwd,
            });
            return {
                content: [{ type: "json", value: result }],
                data: result,
            };
        },
    };
}
