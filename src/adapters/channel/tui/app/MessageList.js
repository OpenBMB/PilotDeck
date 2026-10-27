import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo } from "react";
import { Box, Text } from "ink";
import { MessageResponse } from "./MessageResponse.js";
import { WelcomeCard } from "./WelcomeCard.js";
import { groupConsecutiveTools } from "./groupConsecutiveTools.js";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function MessageList({ state, rows = 18, model, cwd, serverUrl, }) {
    const renderable = state.messages.filter((message) => !(message.role === "assistant" && message.text.trim().length === 0 && !message.thinking));
    const displayItems = useMemo(() => groupConsecutiveTools(renderable), [renderable]);
    if (displayItems.length === 0) {
        const connection = state.connection === "remote" ? (serverUrl ? `server ${serverUrl}` : "server connected") : "local in-process";
        return (_jsx(Box, { flexDirection: "column", height: rows, justifyContent: "center", children: _jsx(WelcomeCard, { model: model, cwd: cwd, connection: connection }) }));
    }
    const { scrollOffset, focusedIndex } = state;
    const total = displayItems.length;
    const end = Math.max(0, total - scrollOffset);
    const start = Math.max(0, end - Math.max(1, rows - 1));
    const visible = displayItems.slice(start, end);
    const hasMore = scrollOffset > 0;
    return (_jsxs(Box, { flexDirection: "column", height: rows, paddingX: 1, overflow: "hidden", children: [start > 0 && (_jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, dimColor: true, children: ["\u2191 ", start, " more message", start > 1 ? "s" : "", " above (PageUp to scroll)"] })), visible.map((item, vi) => (_jsx(DisplayItemView, { item: item, focusedIndex: focusedIndex }, start + vi))), hasMore && (_jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, dimColor: true, children: ["\u2193 ", scrollOffset, " below \u2014 PageDown to scroll back"] }))] }));
}
function DisplayItemView({ item, focusedIndex, }) {
    if (item.type === "single") {
        return (_jsx(MessageResponse, { message: item.message, focused: focusedIndex === item.index }));
    }
    const isFocused = focusedIndex !== null &&
        focusedIndex >= item.startIndex &&
        focusedIndex < item.startIndex + item.messages.length;
    if (item.expanded || isFocused) {
        return (_jsxs(_Fragment, { children: [_jsxs(Text, { dimColor: true, children: ["  ", "\u250C ", item.toolName, " \u00D7 ", item.messages.length] }), item.messages.map((msg, i) => (_jsx(MessageResponse, { message: msg, focused: focusedIndex === item.startIndex + i }, item.startIndex + i))), _jsxs(Text, { dimColor: true, children: ["  ", "\u2514"] })] }));
    }
    const okCount = item.messages.filter((m) => m.role === "tool" && m.ok !== false).length;
    const errCount = item.messages.length - okCount;
    return (_jsxs(Box, { flexDirection: "row", flexShrink: 0, children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.subtle, children: "  ⎿  " }), _jsxs(Text, { dimColor: true, children: [item.toolName, " \u00D7 ", item.messages.length, errCount > 0 ? ` (${errCount} error${errCount > 1 ? "s" : ""})` : "", "  ", "Tab to expand"] })] }));
}
