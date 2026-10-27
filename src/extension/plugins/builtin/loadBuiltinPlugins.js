import { logCaughtError } from "../../../composition/catchLogging.js";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { parsePluginManifest } from "../config/parsePluginManifest.js";
const __filename = fileURLToPath(import.meta.url);
const BUILTIN_DIR = resolve(__filename, "..");
let _cache;
export function loadBuiltinPlugins() {
    if (_cache)
        return _cache;
    _cache = [];
    try {
        for (const name of readdirSync(BUILTIN_DIR)) {
            const pluginPath = resolve(BUILTIN_DIR, name);
            if (!statSync(pluginPath).isDirectory())
                continue;
            const manifestPath = resolve(pluginPath, "plugin.json");
            try {
                statSync(manifestPath);
            }
            catch (caughtError) {
                logCaughtError("extension/plugins/builtin/loadBuiltinPlugins.loadBuiltinPlugins:22", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                continue;
            }
            const raw = JSON.parse(readFileSync(manifestPath, "utf8"));
            const manifest = parsePluginManifest(raw);
            _cache.push({
                name: manifest.name,
                path: pluginPath,
                source: "builtin",
                manifest,
                mcpServers: manifest.mcpServers,
            });
        }
    }
    catch (caughtError) {
        logCaughtError("extension/plugins/builtin/loadBuiltinPlugins.loadBuiltinPlugins:35", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* builtin dir scan failed — fine, no builtins */
    }
    return _cache;
}
