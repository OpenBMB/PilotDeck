import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const directory = process.argv[2];
const generation = process.argv[3];
const record = name => join(directory, generation + '-' + name);
const server = new Server({ name: 'w6-native-registry', version: '1' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
  { name: 'identity', inputSchema: { type: 'object', properties: {} } },
] }));
server.setRequestHandler(CallToolRequestSchema, async () => {
  if (process.argv[4] === 'hold-tool') {
    writeFileSync(record('tool-started.json'), JSON.stringify({ pid: process.pid, generation }));
    while (!existsSync(record('tool-release'))) await delay(10);
  }
  return { content: [{ type: 'text', text: JSON.stringify({ pid: process.pid, generation }) }] };
});
// Hold real EOF teardown until the parent observes pending registry ownership.
const timer = setInterval(() => {
  if (existsSync(record('release'))) process.exit(0);
}, 10);
process.stdin.once('end', () => {
  writeFileSync(record('eof.json'), JSON.stringify({ pid: process.pid, generation }));
});
await server.connect(new StdioServerTransport());
writeFileSync(record('ready.json'), JSON.stringify({ pid: process.pid, generation }));
process.once('exit', () => clearInterval(timer));
