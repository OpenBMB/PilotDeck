import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expandMcpConfig } from "./expandPlaceholders.js";
import { logCatch } from "../../tool/catchLogging.js";
export const MCP_CONFIG_FILE_NAME = "mcp.json";
export function getGlobalMcpConfigFilePath(pilotHome) {
    return resolve(pilotHome, MCP_CONFIG_FILE_NAME);
}
export function getProjectMcpConfigFilePath(projectRoot) {
    return resolve(projectRoot, ".pilotdeck", MCP_CONFIG_FILE_NAME);
}
export function loadMcpServerConfig(projectRoot, pilotHome) {
    const diagnostics = [];
    const global = readMcpConfig(getGlobalMcpConfigFilePath(pilotHome), diagnostics);
    const project = readMcpConfig(getProjectMcpConfigFilePath(projectRoot), diagnostics);
    return {
        servers: {
            ...(global?.mcpServers ?? {}),
            ...(project?.mcpServers ?? {}),
        },
        diagnostics,
    };
}
function readMcpConfig(path, diagnostics) {
    if (!existsSync(path)) {
        return undefined;
    }
    let parsed;
    try {
        parsed = JSON.parse(readFileSync(path, "utf8"));
    }
    catch (error) {
        logCatch("warn", "mcp.config.parse_failed", error, { path });
        diagnostics.push({
            path,
            message: error instanceof Error ? error.message : "Invalid JSON",
        });
        return undefined;
    }
    if (!isRecord(parsed)) {
        diagnostics.push({ path, message: "MCP config root must be an object." });
        return undefined;
    }
    const rawServers = parsed.mcpServers;
    if (rawServers === undefined) {
        return {};
    }
    if (!isRecord(rawServers)) {
        diagnostics.push({ path, message: "mcpServers must be an object." });
        return {};
    }
    return { mcpServers: expandMcpConfig(rawServers) };
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
