/** Keep catch diagnostics compatible with main, preload and renderer contexts. */
export function logDesktopCatch(level: "debug" | "warn" | "error", operation: string, error: unknown, sink?: (line: string) => void): void {
  try {
    const value = error && typeof error === "object" ? error as { name?: unknown; code?: unknown } : undefined;
    const code = typeof value?.code === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(value.code) ? value.code : undefined;
    const name = typeof value?.name === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(value.name) ? value.name : typeof error;
    const actualLevel = level === "warn" && (code === "ABORT_ERR" || name === "AbortError") ? "debug" : level;
    const record = { level: actualLevel, operation, error: { name, code } };
    if (sink) sink(`pilotdeck.catch ${JSON.stringify(record)}`);
    // Electron captures renderer console events; main-process console uses stderr.
    else (actualLevel === "debug" ? console.warn : console[actualLevel])("pilotdeck.catch", record);
  } catch {
    // A logging failure cannot safely recurse or change the original result.
  }
}
