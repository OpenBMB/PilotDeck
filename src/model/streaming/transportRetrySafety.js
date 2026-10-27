import { ModelProviderError } from "../protocol/errors.js";
const PRECONNECT_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);
/** Only structured connection-establishment failures prove no request executed. */
export function isProvenUnsent(error, seen = new Set()) {
    if (!error || typeof error !== "object" || seen.has(error))
        return false;
    seen.add(error);
    if (error instanceof AggregateError) {
        return error.errors.length > 0 && error.errors.every(item => isProvenUnsent(item, new Set(seen)));
    }
    if (error instanceof ModelProviderError)
        return isProvenUnsent(error.error.raw, seen);
    const value = error;
    return typeof value.code === "string" && PRECONNECT_CODES.has(value.code)
        || isProvenUnsent(value.cause, seen);
}
export function unknownModelResult(error) {
    return { ...error, code: "RESULT_UNKNOWN", retryable: false, raw: error };
}
