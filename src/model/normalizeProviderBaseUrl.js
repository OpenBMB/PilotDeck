/**
 * Normalize provider API base URL for telemetry (no credentials, query, or fragment).
 */
export function normalizeProviderBaseUrl(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return undefined;
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return undefined;
        }
        parsed.username = "";
        parsed.password = "";
        parsed.search = "";
        parsed.hash = "";
        let normalized = parsed.toString();
        if (normalized.endsWith("/")) {
            normalized = normalized.slice(0, -1);
        }
        return normalized;
    }
    catch (error) {
        logCatch("debug", "model.provider_base_url.normalize", error);
        return undefined;
    }
}
import { logCatch } from "../telemetry/catchLog.js";
