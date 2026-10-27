import { sanitizeProviderBody } from "../../request/sanitizeProviderBody.js";
import { GoogleGenAI, } from "@google/genai";
import { logCatch } from "../../../telemetry/catchLog.js";
export function createGoogleClient(provider) {
    const resolved = resolveGoogleEndpoint(provider.url);
    const httpOptions = {
        headers: provider.headers,
        ...(provider.timeoutMs ? { timeout: provider.timeoutMs } : {}),
        ...(provider.extraBody ? { extraBody: sanitizeProviderBody(provider.extraBody) } : {}),
        ...(resolved.baseUrl ? { baseUrl: resolved.baseUrl } : {}),
    };
    return new GoogleGenAI({
        apiKey: provider.apiKey,
        ...(resolved.apiVersion !== undefined ? { apiVersion: resolved.apiVersion } : {}),
        httpOptions,
    });
}
export function resolveGoogleEndpoint(rawUrl) {
    const trimmed = rawUrl.trim().replace(/\/+$/, "");
    if (!trimmed) {
        return {};
    }
    try {
        const url = new URL(trimmed);
        const parts = url.pathname.split("/").filter(Boolean);
        const last = parts.at(-1);
        if (last === "v1" || last === "v1beta") {
            url.pathname = parts.length > 1 ? `/${parts.slice(0, -1).join("/")}/` : "/";
            url.search = "";
            url.hash = "";
            return { baseUrl: url.toString(), apiVersion: last };
        }
        if (url.hostname.toLowerCase() === "generativelanguage.googleapis.com" && parts.length === 0) {
            return {};
        }
        url.pathname = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
        url.search = "";
        url.hash = "";
        return { baseUrl: url.toString(), apiVersion: "" };
    }
    catch (error) {
        logCatch("debug", "model.google_endpoint.parse_url", error);
        return { baseUrl: trimmed, apiVersion: "" };
    }
}
