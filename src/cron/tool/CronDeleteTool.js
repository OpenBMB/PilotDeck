export function createCronDeleteTool(runtime) {
    return {
        name: "cron_delete",
        title: "Delete Cron Task",
        description: "Delete a scheduled Cron task and cancel its future triggers.",
        kind: "session",
        inputSchema: {
            type: "object",
            required: ["taskId"],
            additionalProperties: false,
            properties: {
                taskId: { type: "string" },
                stopRunning: { type: "boolean" },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => false,
        isDestructive: () => true,
        execute: async (input, context) => {
            const result = await runtime.deleteTask({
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
