import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text, useStdout } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
import { truncateForDisplay } from "./truncate.js";
import { formatToolSummary } from "./formatToolSummary.js";
function formatCharCount(n) {
    if (n >= 1000)
        return `${(n / 1000).toFixed(1)}k chars`;
    return `${n} chars`;
}
export function MessageResponse({ message, focused = false, }) {
    if (message.role === "user") {
        return (_jsx(Box, { flexDirection: "column", marginTop: 1, children: _jsxs(Box, { flexDirection: "row", children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: "❯ " }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: message.text.trimEnd() })] }) }));
    }
    if (message.role === "assistant") {
        return (_jsxs(Box, { flexDirection: "column", marginTop: 0, paddingLeft: 2, children: [message.thinking && message.thinking.length > 0 && (_jsxs(Text, { dimColor: true, italic: true, children: ["∴ Thinking", " (", formatCharCount(message.thinking.length), ")"] })), message.text.trim().length > 0 && (_jsx(Text, { color: pilotDeckDarkBlueTheme.text, children: message.text.trim() }))] }));
    }
    if (message.role === "system") {
        return (_jsx(Box, { flexDirection: "row", paddingLeft: 2, children: _jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, dimColor: true, children: ["ℹ ", message.text] }) }));
    }
    if (message.role === "error") {
        return (_jsxs(Box, { flexDirection: "row", flexShrink: 0, children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.subtle, children: "  \u23BF  " }), _jsx(Box, { flexGrow: 1, children: _jsx(Text, { color: pilotDeckDarkBlueTheme.error, children: message.text.trim() }) })] }));
    }
    return _jsx(ToolMessageResponse, { message: message, focused: focused });
}
function ToolMessageResponse({ message, focused, }) {
    const { stdout } = useStdout();
    const columns = stdout?.columns ?? 80;
    const color = message.ok === false
        ? pilotDeckDarkBlueTheme.error
        : pilotDeckDarkBlueTheme.success;
    const gutter = focused ? "  ▸  " : "  ⎿  ";
    const gutterColor = focused
        ? pilotDeckDarkBlueTheme.brandAccent
        : pilotDeckDarkBlueTheme.subtle;
    let content;
    let showHint = false;
    if (message.expanded && (message.fullText || message.text)) {
        content = (message.fullText ?? message.text).trimEnd();
    }
    else if (!message.lineCount || message.lineCount <= 4) {
        content = truncateForDisplay(message.text, columns - 6);
    }
    else {
        content = formatToolSummary(message.toolName ?? "tool", undefined, message.lineCount, 0, message.ok !== false, message.text);
        showHint = true;
    }
    return (_jsxs(Box, { flexDirection: "row", flexShrink: 0, children: [_jsx(Text, { color: gutterColor, children: gutter }), _jsxs(Box, { flexGrow: 1, children: [_jsx(Text, { color: color, children: content }), showHint && _jsx(Text, { dimColor: true, children: "  \u23CE" })] })] }));
}
