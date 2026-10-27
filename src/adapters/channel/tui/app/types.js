export function applyGatewayEventToTuiState(state, event) {
    switch (event.type) {
        case "turn_started":
            return {
                ...state,
                isRunning: true,
                activity: [],
                pendingPermissions: [],
            };
        case "assistant_block":
            return updateAssistantBlock(state, event, event.kind, true);
        case "assistant_text_delta":
            if (event.blockId)
                return updateAssistantBlock(state, event, "text", false);
            return appendAssistantText(state, event.text);
        case "assistant_thinking_delta": {
            const updated = event.blockId
                ? updateAssistantBlock(state, event, "thinking", false)
                : appendAssistantThinking(state, event.text);
            const last = updated.messages.at(-1);
            const thinkLen = last?.role === "assistant" ? (last.thinking?.length ?? 0) : 0;
            return {
                ...updated,
                activity: [{ id: `thinking-${thinkLen}`, text: event.text, status: "info" }, ...state.activity].slice(0, 8),
            };
        }
        case "tool_call_started":
            return {
                ...state,
                activity: [{ id: event.toolCallId, text: event.name, status: "running" }, ...state.activity].slice(0, 8),
            };
        case "tool_call_finished": {
            const preview = (event.resultPreview ?? "").trim();
            const text = preview.length > 0 ? preview : event.ok ? "ok" : "error";
            return {
                ...state,
                messages: [...state.messages, {
                        role: "tool",
                        text,
                        ok: event.ok,
                        toolCallId: event.toolCallId,
                        toolName: event.toolName,
                        lineCount: event.resultLineCount,
                        resultPath: event.resultPath,
                    }],
                activity: state.activity.filter((item) => item.id !== event.toolCallId),
            };
        }
        case "permission_request":
            return {
                ...state,
                pendingPermissions: [
                    ...state.pendingPermissions,
                    { requestId: event.requestId, toolName: event.toolName, payload: event.payload },
                ],
                activity: [{ id: event.requestId, text: `permission: ${event.toolName}`, status: "info" }, ...state.activity].slice(0, 8),
            };
        case "structured_output":
            return {
                ...state,
                messages: [...state.messages, { role: "system", text: JSON.stringify(event.payload, null, 2) }],
            };
        case "plan_mode_changed":
            return { ...state, mode: event.mode };
        case "turn_completed":
            return { ...state, isRunning: false, activity: [], pendingPermissions: [] };
        case "error":
            return {
                ...state,
                isRunning: false,
                activity: [],
                pendingPermissions: [],
                messages: [...state.messages, { role: "error", text: event.message }],
            };
        case "tool_result_detail_available":
            return {
                ...state,
                messages: state.messages.map((m) => m.role === "tool" && m.toolCallId === event.toolCallId
                    ? { ...m, resultPath: event.resultPath ?? m.resultPath, fullText: event.fullText ?? m.fullText }
                    : m),
            };
    }
    return state;
}
function updateAssistantBlock(state, event, kind, final) {
    const index = state.messages.findIndex(message => message.role === "assistant"
        && message.blockId === event.blockId && message.runId === event.runId && message.blockKind === kind);
    const previous = index >= 0 ? state.messages[index] : undefined;
    const value = final ? event.text : `${kind === "text" ? previous?.text ?? "" : previous?.thinking ?? ""}${event.text}`;
    const message = {
        role: "assistant", text: kind === "text" ? value : "",
        ...(kind === "thinking" ? { thinking: value } : {}),
        blockId: event.blockId, runId: event.runId, blockKind: kind,
    };
    return { ...state, messages: index < 0 ? [...state.messages, message]
            : state.messages.map((current, ordinal) => ordinal === index ? message : current) };
}
function appendAssistantText(state, text) {
    if (!text) {
        return state;
    }
    const last = state.messages.at(-1);
    if (last?.role === "assistant" && !last.blockId) {
        return {
            ...state,
            messages: [...state.messages.slice(0, -1), { role: "assistant", text: `${last.text}${text}`, thinking: last.thinking }],
        };
    }
    return {
        ...state,
        messages: [...state.messages, { role: "assistant", text }],
    };
}
function appendAssistantThinking(state, text) {
    if (!text) {
        return state;
    }
    const last = state.messages.at(-1);
    if (last?.role === "assistant" && !last.blockId) {
        return {
            ...state,
            messages: [...state.messages.slice(0, -1), { role: "assistant", text: last.text, thinking: `${last.thinking ?? ""}${text}` }],
        };
    }
    return {
        ...state,
        messages: [...state.messages, { role: "assistant", text: "", thinking: text }],
    };
}
