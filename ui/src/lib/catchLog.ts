type UiCatchContext = Readonly<Record<string, unknown>>;

function safeText(error: unknown): string | undefined {
  try {
    if (error !== null && (typeof error === "object" || typeof error === "function")) {
      try {
        const name = (error as { name?: unknown }).name;
        if (typeof name === "string") return name.slice(0, 128);
      } catch { return undefined; }
    }
    return undefined;
  } catch { return undefined; }
}

export function logUiCatch(operation: string, error?: unknown, context: UiCatchContext = {}): void {
  try {
    const safeContext: Record<string, string> = {};
    try {
      for (const [key, value] of Object.entries(context)) {
        if (typeof value === "string" && value.length > 0) safeContext[key] = value;
      }
    } catch { /* Context inspection must not affect recovery. */ }
    const errorName = safeText(error);
    const details = { operation, ...safeContext, ...(errorName ? { errorName } : {}) };
    try {
      if (error === undefined || errorName === 'AbortError' || errorName === 'SyntaxError') console.debug("[PilotDeck UI] catch", details);
      else console.warn("[PilotDeck UI] catch", details);
    } catch { /* Console may be unavailable. */ }
    try {
      const key = "pilotdeck:ui-diagnostics";
      const saved: unknown = JSON.parse(sessionStorage.getItem(key) || "[]");
      const entries = Array.isArray(saved) ? saved.slice(-19) : [];
      sessionStorage.setItem(key, JSON.stringify([...entries, { at: new Date().toISOString(), event: "catch", metrics: details }]));
    } catch { /* Diagnostics must never replace the original fallback. */ }
  } catch { /* Logging is observational only. */ }
}
