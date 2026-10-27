import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
export function createMcpTool(options) {
    const wireName = buildMcpToolWireName(options.serverId, options.toolName);
    return {
        name: wireName,
        description: options.description ?? `Call MCP tool ${options.serverId}/${options.toolName}.`,
        kind: "mcp",
        inputSchema: options.inputSchema ?? { type: "object", additionalProperties: true, properties: {} },
        maxResultBytes: 200_000,
        isReadOnly: () => true,
        isConcurrencySafe: () => false,
        isOpenWorld: () => true,
        checkPermissions: async () => ({ type: "passthrough" }),
        execute: async (input) => {
            if (!options.adapter) {
                throw new PilotDeckToolRuntimeError("unsupported_tool", "MCP adapter is not configured.");
            }
            const value = await options.adapter.callTool(options.serverId, options.toolName, input);
            return {
                content: [{ type: "json", value }],
                data: value,
                metadata: {
                    mcp: {
                        serverId: options.serverId,
                        toolName: options.toolName,
                        wireName,
                    },
                },
            };
        },
    };
}
export function buildMcpToolWireName(serverId, toolName) {
    return `mcp__${normalizeMcpName(serverId)}__${normalizeMcpName(toolName)}`;
}
function normalizeMcpName(value) {
    const normalized = value.replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    if (!normalized) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "MCP server and tool names must normalize to a name.");
    }
    return normalized;
}
