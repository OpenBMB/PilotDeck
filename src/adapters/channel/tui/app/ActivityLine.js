import { jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Box, Text } from "ink";
import { pilotDeckDarkBlueTheme } from "./theme.js";
const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
export function ActivityLine({ state }) {
    const latest = state.activity.slice(0, 3);
    const [tick, setTick] = useState(0);
    const [startedAt, setStartedAt] = useState(undefined);
    useEffect(() => {
        if (!state.isRunning) {
            setStartedAt(undefined);
            return;
        }
        setStartedAt(Date.now());
        const interval = setInterval(() => setTick((value) => value + 1), 100);
        return () => clearInterval(interval);
    }, [state.isRunning]);
    if (!state.isRunning && latest.length === 0) {
        return null;
    }
    const frame = SPINNER_FRAMES[tick % SPINNER_FRAMES.length];
    const elapsed = startedAt ? `${((Date.now() - startedAt) / 1000).toFixed(1)}s` : "0.0s";
    return (_jsxs(Box, { paddingX: 1, children: [state.isRunning ? (_jsxs(Text, { color: pilotDeckDarkBlueTheme.brandAccent, children: [frame, " thinking ", _jsxs(Text, { color: pilotDeckDarkBlueTheme.subtle, children: ["\u00B7 ", elapsed] }), " "] })) : null, latest.map((item) => (_jsxs(Text, { color: colorForStatus(item.status), children: [item.text, " "] }, item.id)))] }));
}
function colorForStatus(status) {
    if (status === "done")
        return pilotDeckDarkBlueTheme.success;
    if (status === "error")
        return pilotDeckDarkBlueTheme.error;
    if (status === "running")
        return pilotDeckDarkBlueTheme.brandAccent;
    return pilotDeckDarkBlueTheme.subtle;
}
