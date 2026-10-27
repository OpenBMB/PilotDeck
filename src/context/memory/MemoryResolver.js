export function canonicalMessagesToMemoryMessages(messages, options = {}) {
    return messages.flatMap((message, index) => {
        if (options.includeForkCarryover === false && message.metadata?.forkCarryover) {
            return [];
        }
        const entries = [];
        const pushEntry = (role, text) => {
            const content = text.trim();
            if (!content)
                return;
            const previous = entries.at(-1);
            if (previous?.role === role) {
                previous.content = `${previous.content}\n${content}`;
                return;
            }
            entries.push({ role, content });
        };
        for (const block of message.content) {
            if (block.type === "text") {
                pushEntry(message.role, block.text);
            }
            else if (block.type === "tool_result") {
                pushEntry("tool", block.content.map((item) => item.type === "text" ? item.text : `[${item.type}]`).join("\n"));
            }
            else if (block.type === "tool_result_reference") {
                pushEntry("tool", block.preview);
            }
            else if (block.type === "media_reference") {
                pushEntry("tool", block.preview);
            }
        }
        return entries.map((entry, entryIndex) => ({
            msgId: entries.length === 1 ? `message-${index}` : `message-${index}:${entryIndex}`,
            role: entry.role,
            content: entry.content,
        }));
    });
}
