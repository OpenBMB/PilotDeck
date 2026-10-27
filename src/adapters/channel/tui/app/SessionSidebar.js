import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { flattenSidebarRows, relativeTime, sessionDisplayTitle, sessionStatusIcon, } from "./sidebar-helpers.js";
import { pilotDeckDarkBlueTheme as theme } from "./theme.js";
export const SIDEBAR_WIDTH = 30;
export const MIN_SIDEBAR_COLS = 70;
export function SessionSidebar({ groups, collapsed, cursorIndex, activeSessionKey, maxRows, groupBy, }) {
    const rows = flattenSidebarRows(groups, collapsed);
    const titleWidth = SIDEBAR_WIDTH - 2;
    const visibleRows = rows.slice(0, Math.max(0, maxRows - 2));
    return (_jsxs(Box, { flexDirection: "column", width: SIDEBAR_WIDTH, borderStyle: "single", borderColor: theme.border, paddingLeft: 0, paddingRight: 0, children: [_jsxs(Box, { paddingLeft: 1, justifyContent: "space-between", children: [_jsx(Text, { bold: true, color: theme.brand, children: "Sessions" }), _jsxs(Text, { color: theme.subtle, dimColor: true, children: [groupBy === "project" ? "by proj" : "by stat", " "] })] }), visibleRows.map((row, i) => (_jsx(SidebarRowView, { row: row, selected: i === cursorIndex, activeSessionKey: activeSessionKey, titleWidth: titleWidth }, rowKey(row, i)))), rows.length > visibleRows.length ? (_jsx(Box, { paddingLeft: 1, children: _jsxs(Text, { color: theme.subtle, children: ["+", rows.length - visibleRows.length, " more"] }) })) : null, _jsx(Box, { marginTop: 0, paddingLeft: 1, children: _jsx(Text, { color: theme.subtle, dimColor: true, children: "\u2191\u2193 nav  Enter go  ^S group  Esc close" }) })] }));
}
function SidebarRowView({ row, selected, activeSessionKey, titleWidth, }) {
    if (row.kind === "header") {
        const arrow = row.collapsed ? "▸" : "▾";
        const label = `${arrow} ${row.label} (${row.count})`;
        return (_jsx(Box, { paddingLeft: 1, children: _jsx(Text, { color: selected ? theme.brandAccent : theme.text, bold: selected, inverse: selected, children: truncateStr(label, titleWidth) }) }));
    }
    const session = row.session;
    const key = session.sessionKey ?? session.sessionId;
    const isActive = key === activeSessionKey;
    const icon = sessionStatusIcon(session);
    const time = session.lastModified ? relativeTime(session.lastModified) : "";
    const maxTitle = titleWidth - 6 - time.length;
    const title = sessionDisplayTitle(session, Math.max(4, maxTitle));
    const pointer = selected ? ">" : " ";
    return (_jsxs(Box, { paddingLeft: 1, children: [_jsxs(Text, { color: selected ? theme.brandAccent : isActive ? theme.brandAccent : theme.text, bold: selected || isActive, inverse: selected, children: [pointer, " ", icon, " ", title] }), _jsxs(Text, { color: theme.subtle, children: [" ", time.padStart(3)] })] }));
}
function rowKey(row, index) {
    if (row.kind === "header")
        return `h:${row.groupKey}`;
    return `s:${row.session.sessionKey ?? row.session.sessionId}:${index}`;
}
function truncateStr(s, max) {
    if (s.length <= max)
        return s;
    return s.slice(0, max - 1) + "…";
}
