export const DEFAULT_PROTECTED_TOOL_RESULT_NAMES = new Set([
    "read_skill",
    "ReadSkill",
    "ask_user_question",
    "AskUserQuestion",
    "todo_write",
    "TodoWrite",
    "structured_output",
    "StructuredOutput",
    "agent",
    "Agent",
    "Task",
    "task_create",
    "TaskCreate",
    "task_list",
    "TaskList",
    "task_output",
    "TaskOutput",
    "task_wait",
    "TaskWait",
    "task_stop",
    "TaskStop",
]);
export function protectedToolNameSet(names) {
    if (names === undefined) {
        return DEFAULT_PROTECTED_TOOL_RESULT_NAMES;
    }
    if (names instanceof Set) {
        return names;
    }
    return new Set(names);
}
export function collectToolNamesByCallId(messages) {
    const names = new Map();
    for (const message of messages) {
        if (message.role !== "assistant")
            continue;
        for (const block of message.content) {
            if (block.type === "tool_call") {
                names.set(block.id, block.name);
            }
        }
    }
    return names;
}
export function splitMessagesIntoTurns(messages) {
    const turns = [];
    let current = [];
    for (const message of messages) {
        const isUserStart = message.role === "user" && !isToolResultOnly(message);
        if (isUserStart && current.length > 0) {
            turns.push({ index: turns.length, messages: current });
            current = [];
        }
        current.push(message);
    }
    if (current.length > 0) {
        turns.push({ index: turns.length, messages: current });
    }
    return turns;
}
export function collectProtectedTurnIndexes(messages, options = {}) {
    const toolNamesByCallId = collectToolNamesByCallId(messages);
    const protectedIndexes = new Set();
    const turns = splitMessagesIntoTurns(messages);
    for (const turn of turns) {
        if (turn.messages.some((message) => isProtectedContextMessage(message, {
            ...options,
            toolNamesByCallId,
        }))) {
            protectedIndexes.add(turn.index);
        }
    }
    return protectedIndexes;
}
export function isProtectedContextMessage(message, options = {}) {
    if (hasMemoryContext(message)) {
        return true;
    }
    const protectedNames = protectedToolNameSet(options.protectedToolNames);
    const toolNamesByCallId = options.toolNamesByCallId;
    for (const block of message.content) {
        if (block.type === "tool_call" && protectedNames.has(block.name)) {
            return true;
        }
        if ((block.type === "tool_result" || block.type === "tool_result_reference")
            && toolNamesByCallId
            && isProtectedToolCallId(block.toolCallId, toolNamesByCallId, protectedNames)) {
            return true;
        }
    }
    return false;
}
export function isProtectedToolCallId(toolCallId, toolNamesByCallId, protectedToolNames) {
    const toolName = toolNamesByCallId.get(toolCallId);
    return toolName !== undefined && protectedToolNameSet(protectedToolNames).has(toolName);
}
function hasMemoryContext(message) {
    return message.content.some((block) => block.type === "text" && block.text.trimStart().startsWith("<memory-context>"));
}
function isToolResultOnly(message) {
    if (message.content.length === 0)
        return false;
    return message.content.every((block) => block.type === "tool_result" || block.type === "tool_result_reference");
}
