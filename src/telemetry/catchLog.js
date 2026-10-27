const SAFE_ERROR_FIELD_MAX_LENGTH = 64;
function normalizeErrorField(value) {
    if (typeof value !== "string" || value.length === 0)
        return "unavailable";
    const normalized = value
        .replace(/[^A-Za-z0-9_.:-]/g, "_")
        .slice(0, SAFE_ERROR_FIELD_MAX_LENGTH);
    return normalized.length > 0 ? normalized : "unavailable";
}
function safeError(error) {
    try {
        if (error instanceof Error) {
            const value = { name: "unavailable" };
            try {
                value.name = normalizeErrorField(error.name);
            }
            catch { /* A hostile error getter must not escape the logger. */ }
            try {
                const code = normalizeErrorField(error.code);
                if (code !== "unavailable")
                    value.code = code;
            }
            catch { /* A hostile error getter must not escape the logger. */ }
            return value;
        }
        return { name: typeof error };
    }
    catch {
        return { name: "unavailable" };
    }
}
/** Log a catch path without sending protocol output to stdout or re-entering logging. */
export function logCatch(level, operation, error, context = {}) {
    try {
        const fields = {};
        try {
            for (const [key, value] of Object.entries(context)) {
                if (typeof value === "string" && value.length > 0)
                    fields[key] = value;
            }
        }
        catch { /* Context getters are untrusted and cannot break the caller. */ }
        const entry = JSON.stringify({
            source: "pilotdeck.catch",
            level,
            operation,
            ...fields,
            error: safeError(error),
        }) + "\n";
        process.stderr.write(entry);
    }
    catch {
        // Logging must never replace the original catch behavior or recurse.
        try {
            process.stderr.write("pilotdeck.catch logging failed\n");
        }
        catch { /* stderr unavailable */ }
    }
}
