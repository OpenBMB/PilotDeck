import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { pilotDeckDarkBlueTheme as t } from "./theme.js";
const TABS = [
    { key: "shortcuts", label: "Shortcuts" },
    { key: "settings", label: "Settings" },
    { key: "about", label: "About" },
];
function Row({ keys, desc }) {
    return (_jsxs(Text, { children: [_jsx(Text, { color: t.brandAccent, children: keys.padEnd(22) }), _jsx(Text, { color: t.text, children: desc })] }));
}
function Separator() {
    return _jsx(Text, { color: t.border, children: "─".repeat(56) });
}
function TabBar({ active }) {
    return (_jsxs(Box, { flexDirection: "row", gap: 1, children: [TABS.map((tab, i) => {
                const sel = tab.key === active;
                return (_jsx(Text, { bold: sel, color: sel ? t.brandAccent : t.subtle, inverse: sel, children: ` ${i + 1}:${tab.label} ` }, tab.key));
            }), _jsx(Text, { color: t.subtle, dimColor: true, children: "  Tab/\u2190\u2192 switch  q/Esc close" })] }));
}
function ShortcutsTab() {
    return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { bold: true, color: t.brand, children: "Commands" }), _jsx(Row, { keys: "/new", desc: "Start a new session" }), _jsx(Row, { keys: "/sessions", desc: "Open session sidebar" }), _jsx(Row, { keys: "/switch [N]", desc: "Switch to session N (or open sidebar)" }), _jsx(Row, { keys: "/mode plan|default", desc: "Change conversation mode" }), _jsx(Row, { keys: "/mode bypass", desc: "Skip all permission checks" }), _jsx(Row, { keys: "/permissions", desc: "View/edit permission rules" }), _jsx(Row, { keys: "/view [N]", desc: "View tool output block" }), _jsx(Row, { keys: "/clear", desc: "Clear transcript" }), _jsx(Row, { keys: "/exit", desc: "Quit PilotDeck" }), _jsx(Separator, {}), _jsx(Text, { bold: true, color: t.brand, children: "Keyboard" }), _jsx(Row, { keys: "Enter", desc: "Send message" }), _jsx(Row, { keys: "Ctrl+E", desc: "Toggle session sidebar" }), _jsx(Row, { keys: "Esc", desc: "Interrupt agent / close panel" }), _jsx(Row, { keys: "Ctrl+C", desc: "Abort turn or exit" }), _jsx(Row, { keys: "Tab / Shift+Tab", desc: "Focus next/prev tool output" }), _jsx(Row, { keys: "PageUp / Shift+Up", desc: "Scroll up" }), _jsx(Row, { keys: "PageDn / Shift+Dn", desc: "Scroll down" }), _jsx(Separator, {}), _jsx(Text, { bold: true, color: t.brand, children: "Sidebar" }), _jsx(Row, { keys: "\u2191\u2193", desc: "Navigate (when input empty)" }), _jsx(Row, { keys: "Enter", desc: "Select session / toggle group" }), _jsx(Row, { keys: "\u2190\u2192", desc: "Collapse / expand group" }), _jsx(Row, { keys: "Ctrl+S", desc: "Switch group: project / status" }), _jsx(Row, { keys: "Esc", desc: "Close sidebar" }), _jsx(Separator, {}), _jsx(Text, { bold: true, color: t.brand, children: "Output Viewer" }), _jsx(Row, { keys: "j / k", desc: "Scroll line" }), _jsx(Row, { keys: "PgUp / PgDn", desc: "Scroll page" }), _jsx(Row, { keys: "g / G", desc: "Top / bottom" }), _jsx(Row, { keys: "q / Esc", desc: "Close" })] }));
}
function SettingsTab({ mode, connection, sessionKey, model, cursor }) {
    const modeLabel = mode === "bypassPermissions" ? "bypass" : mode;
    const modes = ["default", "plan", "bypass"];
    const modeIdx = modes.indexOf(modeLabel);
    const settings = [
        {
            label: "Mode",
            value: modeLabel,
            hint: `← ${modes[(modeIdx - 1 + modes.length) % modes.length]} | ${modes[(modeIdx + 1) % modes.length]} →`,
            editable: true,
        },
        {
            label: "Connection",
            value: connection,
            hint: "",
            editable: false,
        },
        {
            label: "Model",
            value: model ?? "(default)",
            hint: "",
            editable: false,
        },
    ];
    return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { bold: true, color: t.brand, children: "Settings" }), _jsx(Text, { color: t.subtle, dimColor: true, children: "\u2191\u2193 navigate  Enter toggle  1-3 switch tab" }), _jsx(Text, { children: " " }), settings.map((s, i) => {
                const sel = i === cursor;
                const pointer = sel ? "▸" : " ";
                return (_jsxs(Box, { flexDirection: "row", children: [_jsx(Text, { color: sel ? t.brandAccent : t.text, bold: sel, inverse: sel, children: ` ${pointer} ${s.label.padEnd(14)}` }), _jsx(Text, { color: s.editable ? t.brandAccent : t.subtle, bold: s.editable && sel, children: ` ${s.value} ` }), s.editable && sel && s.hint ? (_jsx(Text, { color: t.subtle, dimColor: true, children: s.hint })) : null] }, s.label));
            }), _jsx(Text, { children: " " }), _jsx(Separator, {}), _jsx(Text, { children: " " }), _jsx(Row, { keys: "Session", desc: sessionKey }), _jsx(Text, { children: " " }), _jsx(Text, { color: t.subtle, dimColor: true, children: "Editable settings marked with \u25B8 \u2014 press Enter to cycle values." })] }));
}
function AboutTab() {
    return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { bold: true, color: t.brand, children: "PilotDeck" }), _jsx(Text, { children: " " }), _jsx(Text, { color: t.text, children: "AI agent runtime with multi-session terminal interface." }), _jsx(Text, { children: " " }), _jsx(Text, { color: t.text, children: "Built with Ink (React for CLI)." }), _jsx(Text, { color: t.text, children: "Gateway provides session management, tool execution," }), _jsx(Text, { color: t.text, children: "and model orchestration." }), _jsx(Text, { children: " " }), _jsx(Separator, {}), _jsx(Text, { children: " " }), _jsx(Text, { color: t.subtle, children: "Tip: y/a/n to respond to permission prompts" }), _jsx(Text, { color: t.subtle, children: "Tip: Enter sends when input has text" }), _jsx(Text, { color: t.subtle, children: "Tip: ? toggles this help panel" })] }));
}
export function HelpDialog({ activeTab, mode, connection, sessionKey, model, settingsCursor, }) {
    return (_jsxs(Box, { flexDirection: "column", borderStyle: "round", borderColor: t.border, paddingX: 2, paddingY: 1, children: [_jsx(TabBar, { active: activeTab }), _jsx(Text, { children: " " }), activeTab === "shortcuts" && _jsx(ShortcutsTab, {}), activeTab === "settings" && (_jsx(SettingsTab, { mode: mode, connection: connection, sessionKey: sessionKey, model: model, cursor: settingsCursor })), activeTab === "about" && _jsx(AboutTab, {})] }));
}
