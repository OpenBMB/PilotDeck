import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
import { CondensedLogo } from "./PilotDeckLogo.js";
export function StatusLine(props) {
    const connection = props.state.connection === "remote" ? `server ${props.serverUrl ?? "connected"}` : "local in-process";
    return (_jsxs(Box, { borderStyle: "single", borderColor: pilotDeckDarkBlueTheme.border, paddingX: 1, justifyContent: "space-between", children: [_jsxs(Box, { gap: 1, children: [_jsx(CondensedLogo, {}), _jsx(Text, { color: pilotDeckDarkBlueTheme.subtle, children: "v0.1.0" })] }), _jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, children: [props.model ?? "model", " \u00B7 ", props.state.mode, " \u00B7 ", shortenPath(props.cwd), " \u00B7 ", connection] })] }));
}
function shortenPath(path) {
    if (path.length <= 42) {
        return path;
    }
    return `...${path.slice(-39)}`;
}
