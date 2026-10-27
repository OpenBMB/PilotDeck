import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function PermissionPrompt({ toolName, payload, queueLength }) {
    const detail = extractDetail(toolName, payload);
    const preview = detail && detail.length > 60 ? `${detail.slice(0, 57)}...` : detail;
    const queueHint = queueLength && queueLength > 1 ? ` (${queueLength} pending)` : "";
    return (_jsxs(Box, { flexDirection: "column", borderStyle: "single", borderColor: pilotDeckDarkBlueTheme.warning, paddingX: 1, children: [_jsxs(Text, { bold: true, color: pilotDeckDarkBlueTheme.warning, children: ["Permission required", queueHint] }), _jsxs(Text, { children: [_jsx(Text, { bold: true, children: toolName }), preview ? _jsxs(Text, { dimColor: true, children: [" \u2014 ", preview] }) : null] }), _jsx(Text, { dimColor: true, children: "[y] Allow once \u00B7 [a] Allow + remember \u00B7 [n] Deny \u00B7 [Esc] Abort turn" })] }));
}
export function extractDetail(toolName, payload) {
    if (typeof payload !== "object" || !payload)
        return null;
    const record = payload;
    switch (toolName) {
        case "bash": {
            const cmd = record.command;
            return typeof cmd === "string" ? cmd : null;
        }
        case "write_file":
        case "writeFile":
        case "edit_file":
        case "editFile":
        case "str_replace_editor": {
            const path = record.path ?? record.file_path ?? record.filePath;
            return typeof path === "string" ? path : null;
        }
        case "agent": {
            const desc = record.description ?? record.task ?? record.prompt;
            if (typeof desc === "string")
                return desc.slice(0, 80);
            return null;
        }
        case "web_search":
        case "webSearch": {
            const query = record.query ?? record.search_term;
            return typeof query === "string" ? query : null;
        }
        case "web_fetch":
        case "webFetch": {
            const url = record.url;
            return typeof url === "string" ? url : null;
        }
        default: {
            const first = Object.values(record).find((v) => typeof v === "string");
            return typeof first === "string" && first.length > 0 ? first.slice(0, 60) : null;
        }
    }
}
