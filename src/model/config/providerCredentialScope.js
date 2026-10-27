import { lookupCatalogProvider } from "../catalog/index.js";
import { logCatch } from "../../telemetry/catchLog.js";
const GOOGLE_OPENAI_COMPATIBLE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
function canonicalProviderUrl(value) {
    if (typeof value !== "string" || !value.trim())
        return "";
    try {
        const parsed = new URL(value.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
            return "";
        return parsed.toString().replace(/\/+$/, "");
    }
    catch (error) {
        logCatch("debug", "model.credentials.canonical_url", error);
        return "";
    }
}
function protocolCanUseCatalogCredential(providerId, protocol, catalogProtocol) {
    if (protocol === catalogProtocol)
        return true;
    return providerId === "google" && protocol === "openai";
}
export function resolveCatalogProviderDefaultUrl(providerId, protocol) {
    if (providerId === "google" && protocol === "openai") {
        return GOOGLE_OPENAI_COMPATIBLE_URL;
    }
    return lookupCatalogProvider(providerId)?.defaultUrl;
}
/**
 * Return the catalog environment variable only while the provider still uses
 * the catalog credential's protocol and endpoint. An explicit apiKey value
 * (including `${VAR}`) is handled separately and therefore remains valid for
 * custom endpoints as an intentional user choice.
 */
export function resolveCatalogProviderApiKeyEnvVar(providerId, protocol, url) {
    const catalog = lookupCatalogProvider(providerId);
    if (!catalog?.apiKeyEnvVar
        || !protocolCanUseCatalogCredential(providerId, protocol, catalog.protocol)) {
        return undefined;
    }
    const catalogUrl = resolveCatalogProviderDefaultUrl(providerId, protocol);
    const expected = canonicalProviderUrl(catalogUrl);
    const actual = canonicalProviderUrl(url);
    if (!expected || actual !== expected)
        return undefined;
    return catalog.apiKeyEnvVar;
}
