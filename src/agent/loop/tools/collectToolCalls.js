export function collectToolCalls(message) {
    return message.content.flatMap((block) => block.type === "tool_call"
        ? [
            {
                id: block.id,
                name: block.name,
                input: block.input,
                raw: block.raw,
            },
        ]
        : []);
}
