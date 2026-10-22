import { appendFile, writeFile } from "node:fs/promises";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const server = new Server({ name: "D-full-protocol", version: "1" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: ["mutate", "marker"].map(name => ({
  name, description: name, inputSchema: { type: "object", properties: {} },
})) }));
server.setRequestHandler(CallToolRequestSchema, async request => {
  if (request.params.name === "mutate") {
    await appendFile(process.argv[2]!, JSON.stringify({ pid: process.pid, effect: request.params.arguments }) + "\n");
    process.exit(23);
  }
  return { content: [{ type: "text", text: String(process.pid) }] };
});
await writeFile(process.argv[3]!, String(process.pid));
await server.connect(new StdioServerTransport());
