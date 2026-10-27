import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function PromptInput({ value, onChange, onSubmit, isRunning, focus, }) {
    return (_jsxs(Box, { borderStyle: "round", borderColor: isRunning || focus ? pilotDeckDarkBlueTheme.brandAccent : pilotDeckDarkBlueTheme.border, paddingX: 1, flexDirection: "row", children: [_jsx(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: "> " }), _jsx(Box, { flexGrow: 1, children: _jsx(TextInput, { value: value, onChange: onChange, onSubmit: onSubmit, placeholder: "Ask PilotDeck... (Tab focus \u00B7 \u23CE expand \u00B7 /help)", showCursor: true, focus: focus }) })] }));
}
