import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function Header({ state, model, cwd, serverUrl, }) {
    const connection = state.connection === "remote" ? (serverUrl ? `server ${serverUrl}` : "server connected") : "local in-process";
    return (_jsxs(Box, { flexDirection: "column", paddingX: 1, children: [_jsxs(Text, { children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brand, bold: true, children: "Pilot" }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: "Deck" }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: " \u2197" }), _jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, children: ["  ", "v0.1.0"] })] }), _jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, children: [model ?? "model", " \u00B7 ", state.mode, " \u00B7 ", shortenPath(cwd), " \u00B7 ", connection] })] }));
}
function shortenPath(path) {
    if (path.length <= 60) {
        return path;
    }
    return `...${path.slice(-57)}`;
}
