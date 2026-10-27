import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { Box, Text, useInput, useStdout } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
export function ToolOutputViewer({ content, title, onClose, }) {
    const { stdout } = useStdout();
    const termRows = stdout?.rows ?? 24;
    const viewport = Math.max(5, termRows - 4);
    const lines = useMemo(() => content.split("\n"), [content]);
    const maxOffset = Math.max(0, lines.length - viewport);
    const [offset, setOffset] = useState(0);
    useInput((input, key) => {
        if (input === "q" || key.escape) {
            onClose();
            return;
        }
        if (input === "j" || key.downArrow) {
            setOffset((o) => Math.min(maxOffset, o + 1));
            return;
        }
        if (input === "k" || key.upArrow) {
            setOffset((o) => Math.max(0, o - 1));
            return;
        }
        if (key.pageDown) {
            setOffset((o) => Math.min(maxOffset, o + viewport));
            return;
        }
        if (key.pageUp) {
            setOffset((o) => Math.max(0, o - viewport));
            return;
        }
        if (input === "G") {
            setOffset(maxOffset);
            return;
        }
        if (input === "g") {
            setOffset(0);
            return;
        }
    });
    const visibleLines = lines.slice(offset, offset + viewport);
    const endLine = Math.min(offset + viewport, lines.length);
    return (_jsxs(Box, { flexDirection: "column", height: termRows, children: [_jsxs(Box, { borderStyle: "single", borderColor: pilotDeckDarkBlueTheme.border ?? pilotDeckDarkBlueTheme.subtle, children: [_jsxs(Text, { bold: true, color: pilotDeckDarkBlueTheme.brand, children: [" ", title, " "] }), _jsx(Text, { dimColor: true, children: " j/k PgUp/Dn g/G q:close " })] }), _jsx(Box, { flexDirection: "column", flexGrow: 1, overflow: "hidden", children: visibleLines.map((line, i) => (_jsx(Text, { wrap: "truncate", children: line }, offset + i))) }), _jsxs(Text, { dimColor: true, children: [" ", "Line ", offset + 1, "-", endLine, " of ", lines.length, " "] })] }));
}
