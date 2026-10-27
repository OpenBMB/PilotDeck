import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
/** Diagnostic-only adapter over the existing runtime logger and stderr console. */
export function logCaughtError(operation, error, level = "warn", correlation = {}, logger) {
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
        const observation = RuntimeObservation.current();
        const channelLog = logger?.[effectiveLevel];
        if (channelLog)
            channelLog.call(logger, operation, fields);
        else if (observation)
            observation.logger().log(effectiveLevel, operation, fields);
        else
            process.stderr.write(`[pilotdeck:${effectiveLevel}] ${operation} ${JSON.stringify(fields)}\n`);
    }
    catch {
        // Never recurse into an observer/logger that just failed; preserve the original operation.
        try {
            process.stderr.write("[pilotdeck] catch diagnostic unavailable\n");
        }
        catch { /* No remaining reliable diagnostic output; do not replace the business error. */ }
    }
}
