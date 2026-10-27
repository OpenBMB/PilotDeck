import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text, useStdout } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
const ANSI_SHADOW_LOGO = [
    "██████╗ ██╗██╗      ██████╗ ████████╗██████╗ ███████╗ ██████╗██╗  ██╗",
    "██╔══██╗██║██║     ██╔═══██╗╚══██╔══╝██╔══██╗██╔════╝██╔════╝██║ ██╔╝",
    "██████╔╝██║██║     ██║   ██║   ██║   ██║  ██║█████╗  ██║     █████╔╝ ",
    "██╔═══╝ ██║██║     ██║   ██║   ██║   ██║  ██║██╔══╝  ██║     ██╔═██╗ ",
    "██║     ██║███████╗╚██████╔╝   ██║   ██████╔╝███████╗╚██████╗██║  ██╗",
    "╚═╝     ╚═╝╚══════╝ ╚═════╝    ╚═╝   ╚═════╝ ╚══════╝ ╚═════╝╚═╝  ╚═╝",
];
// "Pilot" 占 ANSI Shadow logo 前 37 列；"Deck" 占其后。
const ANSI_SHADOW_PILOT_WIDTH = 37;
const ANSI_SHADOW_VISIBLE_COLS = 69;
// border (2) + paddingX (4) + marginX (2) on the WelcomeCard wrapper.
const ANSI_SHADOW_MIN_TERMINAL_COLS = ANSI_SHADOW_VISIBLE_COLS + 8;
const STANDARD_LOGO = [
    "  ____  _ _       _   ____            _    ",
    " |  _ \\(_) | ___ | |_|  _ \\  ___  ___| | __",
    " | |_) | | |/ _ \\| __| | | |/ _ \\/ __| |/ /",
    " |  __/| | | (_) | |_| |_| |  __/ (__|   < ",
    " |_|   |_|_|\\___/ \\__|____/ \\___|\\___|_|\\_\\",
];
export function PilotDeckLogo({ tagline } = {}) {
    const { stdout } = useStdout();
    const cols = stdout?.columns ?? 80;
    const useShadow = cols >= ANSI_SHADOW_MIN_TERMINAL_COLS;
    return (_jsxs(Box, { flexDirection: "column", children: [useShadow
                ? ANSI_SHADOW_LOGO.map((line, index) => {
                    const pilot = line.slice(0, ANSI_SHADOW_PILOT_WIDTH);
                    const deck = line.slice(ANSI_SHADOW_PILOT_WIDTH);
                    return (_jsxs(Text, { children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brand, bold: true, children: pilot }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: deck })] }, index));
                })
                : STANDARD_LOGO.map((line, index) => (_jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: line }, index))), tagline ? (_jsxs(Box, { marginTop: 1, children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: "↗  " }), _jsx(Text, { color: pilotDeckDarkBlueTheme.subtle, children: tagline })] })) : null] }));
}
export function CondensedLogo() {
    return (_jsxs(Text, { children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brand, bold: true, children: "Pilot" }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, bold: true, children: "Deck" }), _jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: " \u2197" })] }));
}
