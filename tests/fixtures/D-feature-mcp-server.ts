import { writeFile } from "node:fs/promises";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const server = new Server({ name: "D-recovery", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [{
  name: "marker", description: "Current MCP process", inputSchema: { type: "object", properties: {} },
}] }));
server.setRequestHandler(CallToolRequestSchema, async () => ({ content: [{ type: "text", text: String(process.pid) }] }));
await writeFile(process.argv[2]!, String(process.pid));
await server.connect(new StdioServerTransport());
