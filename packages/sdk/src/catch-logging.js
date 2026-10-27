/** Package-local diagnostics: no host imports or stdout writes in Node transports. */
export function logCaughtError(operation, error, level = "warn", correlation = {}) {
    try {
        const effectiveLevel = typeof level === "function" ? level() : level;
        const candidate = error;
        let rawName;
        let rawCode;
        try {
            rawName = candidate?.name;
        }
        catch {
            rawName = undefined;
        }
        try {
            rawCode = candidate?.code;
        }
        catch {
            rawCode = undefined;
        }
        const code = typeof rawCode === "string" && /^[A-Za-z0-9_.:-]{1,80}$/.test(rawCode) ? rawCode : undefined;
        const name = typeof rawName === "string" && /^[A-Za-z0-9_.:-]{1,80}$/.test(rawName) ? rawName : typeof error;
        const context = typeof correlation === "function" ? correlation() : correlation;
        const fields = { ...Object.fromEntries(Object.entries(context).filter(([, value]) => typeof value === "string")), error: { name, ...(code ? { code } : {}) } };
        if (typeof process !== "undefined" && process.versions?.node)
            process.stderr.write(`[pilotdeck-sdk:${effectiveLevel}] ${operation} ${JSON.stringify(fields)}\n`);
        else
            console[effectiveLevel](`[pilotdeck-sdk] ${operation}`, fields);
    }
    catch {
        // A failed console must not change fallback/throw semantics or recursively call itself.
        try {
            if (typeof process !== "undefined")
                process.stderr?.write("[pilotdeck-sdk] catch diagnostic unavailable\n");
        }
        catch { /* Browser console or Node stderr is unavailable; no reliable fallback remains. */ }
    }
}
