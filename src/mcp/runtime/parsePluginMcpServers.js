/**
 * Convert the loosely-typed `mcpServers: Record<string, unknown>` blob produced
 * by `PluginRuntime.mcpServers()` (each plugin's manifest) into the strict
 * `PilotDeckMcpServerSpec[]` consumed by `McpRuntime`.
 *
 * Behaviour parity with the legacy upstream plugin manifest schema:
 *   - `command` ⇒ stdio transport (`args`/`env`/`cwd` optional).
 *   - `url` (or `httpUrl`) ⇒ streamable_http transport unless an explicit
 *     `transport: "sse"` selects the legacy SSE client.
 *   - Anything else is silently dropped — we do **not** throw at startup so
 *     a single misconfigured plugin entry can't take down the gateway.
 */
import { expandMcpString } from "../config/expandPlaceholders.js";
function expandStringRecord(rec) {
    return Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, expandMcpString(v)]));
}
export function parsePluginMcpServers(raw) {
    const servers = [];
    const diagnostics = [];
    if (!raw || typeof raw !== "object") {
        return { servers, diagnostics };
    }
    for (const [id, value] of Object.entries(raw)) {
        if (!id || !value || typeof value !== "object") {
            diagnostics.push({ id, message: "missing or non-object spec" });
            continue;
        }
        const v = value;
        const command = typeof v.command === "string" ? expandMcpString(v.command) : undefined;
        if (command && command.length > 0) {
            servers.push({
                id,
                transport: "stdio",
                command,
                args: Array.isArray(v.args)
                    ? (v.args.filter((a) => typeof a === "string").map(expandMcpString))
                    : undefined,
                env: isStringRecord(v.env) ? expandStringRecord(v.env) : undefined,
                cwd: typeof v.cwd === "string" ? expandMcpString(v.cwd) : undefined,
                callTimeoutMs: positiveFiniteNumber(v.callTimeoutMs),
                perSession: v.perSession === true ? true : undefined,
            });
            continue;
        }
        const url = typeof v.url === "string"
            ? expandMcpString(v.url)
            : typeof v.httpUrl === "string"
                ? expandMcpString(v.httpUrl)
                : undefined;
        if (url) {
            servers.push({
                id,
                transport: v.transport === "sse" ? "sse" : "streamable_http",
                url: expandMcpString(url),
                headers: isStringRecord(v.headers) ? expandStringRecord(v.headers) : undefined,
            });
            continue;
        }
        diagnostics.push({ id, message: "no recognized transport (need command or url)" });
    }
    return { servers, diagnostics };
}
function isStringRecord(v) {
    if (!v || typeof v !== "object")
        return false;
    for (const value of Object.values(v)) {
        if (typeof value !== "string")
            return false;
    }
    return true;
}
function positiveFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
