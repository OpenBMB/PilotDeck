import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { PilotDeckLogo } from "./PilotDeckLogo.js";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function WelcomeCard({ model, cwd, connection, }) {
    return (_jsxs(Box, { flexDirection: "column", borderStyle: "round", borderColor: pilotDeckDarkBlueTheme.border, paddingX: 2, paddingY: 1, marginX: 1, children: [_jsx(PilotDeckLogo, { tagline: "AI agent runtime \u00B7 CLI \u00B7 TUI \u00B7 Web \u00B7 Feishu" }), _jsxs(Box, { marginTop: 1, flexDirection: "column", children: [_jsx(Row, { label: "model", value: model ?? "model" }), _jsx(Row, { label: "cwd", value: shortenPath(cwd) }), _jsx(Row, { label: "connection", value: connection })] })] }));
}
function Row({ label, value }) {
    return (_jsxs(Text, { children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: label.padEnd(11) }), _jsx(Text, { color: pilotDeckDarkBlueTheme.text, children: value })] }));
}
function shortenPath(path) {
    if (path.length <= 64) {
        return path;
    }
    return `...${path.slice(-61)}`;
}
