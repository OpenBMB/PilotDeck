import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { createMcpToolDefinitionsFromSpecs } from "../../src/mcp/runtime/PluginToToolBridge.js";
import type { McpRuntimePort } from "../../src/mcp/runtime/McpRuntimePort.js";
import type { PilotDeckMcpToolSpec } from "../../src/mcp/protocol/types.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

test("strict discovery distinguishes empty success, unavailable servers and list failure without tool execution", async () => {
  const runtime = new McpRuntime(["empty", "failed", "idle"].map(id => ({ id, transport: "stdio", command: "unused" })));
  let lists = 0;
  let calls = 0;
  for (const id of ["empty", "failed"]) {
    const client = runtime.getClient(id)!;
    client.getStatus = () => "ready";
    client.listTools = async () => {
      lists++;
      if (id === "failed") throw new Error("private diagnostic must not enter report");
      return [];
    };
    client.callTool = async () => { calls++; return { content: [] }; };
  }
  const report = await runtime.discoverTools({ serverIds: ["empty", "idle", "missing", "failed"] });
  assert.deepEqual(report.servers, [
    { serverId: "empty", status: "ready", tools: [] },
    { serverId: "idle", status: "error", tools: [], error: "MCP server is not ready." },
    { serverId: "missing", status: "error", tools: [], error: "MCP server is not registered." },
    { serverId: "failed", status: "error", tools: [], error: "MCP tool discovery failed." },
  ]);
  assert.equal(lists, 2);
  assert.equal(calls, 0);
  await assert.rejects(runtime.discoverTools({ serverIds: ["empty", "empty"] }), TypeError);
  await assert.rejects(runtime.discoverTools({ serverIds: [""] }), TypeError);
  assert.deepEqual(await runtime.discoverTools({ serverIds: [] }), { servers: [] });
  const controller = new AbortController();
  const reason = new Error("pre-cancelled");
  controller.abort(reason);
  await assert.rejects(runtime.discoverTools({ serverIds: ["empty"], signal: controller.signal }), error => error === reason);
  assert.equal(lists, 2);
  await runtime.stop();
});

test("SDK in-flight discovery receives cancellation, publishes no readiness or cache, and old no-argument calls remain valid", { timeout: 10_000 }, async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = new Server({ name: "discovery-fixture", version: "1" }, { capabilities: { tools: {} } });
  const entered = deferred();
  const cancelled = deferred();
  const release = deferred();
  let lists = 0;
  server.setRequestHandler(ListToolsRequestSchema, async (_request, extra) => {
    lists++;
    if (lists === 1) {
      extra.signal.addEventListener("abort", cancelled.resolve, { once: true });
      entered.resolve();
      await release.promise;
    }
    return { tools: [] };
  });
  await server.connect(serverTransport);
  const runtime = new McpRuntime([{ id: "sdk", transport: "stdio", command: "unused" }], {
    clientOptions: { transportFactory: () => clientTransport },
  });
  try {
    await runtime.start();
    const controller = new AbortController();
    const reason = new Error("original discovery cancellation");
    let ready = false;
    const pending = runtime.discoverTools({ serverIds: ["sdk"], signal: controller.signal })
      .then(() => { ready = true; });
    const rejection = assert.rejects(pending, error => error === reason);
    await entered.promise;
    controller.abort(reason);
    await rejection;
    await cancelled.promise;
    assert.equal(ready, false);
    release.resolve();
    assert.deepEqual(await runtime.getClient("sdk")!.listTools(), []);
    assert.equal(lists, 2, "cancelled discovery must not seed the list cache");
    assert.deepEqual(await runtime.getClient("sdk")!.listTools(), []);
    assert.equal(lists, 2, "successful no-argument discovery retains the existing cache");
  } finally {
    release.resolve();
    await runtime.stop();
    await server.close();
  }
});

test("discovery copies server selection and returned specs instead of sharing client cache data", async () => {
  const runtime = new McpRuntime([{ id: "one", transport: "stdio", command: "unused" }]);
  const entered = deferred();
  const release = deferred();
  const spec: PilotDeckMcpToolSpec = { serverId: "one", toolName: "inspect", wireName: "mcp__one__inspect",
    description: "Inspect", inputSchema: { type: "object", properties: {} } };
  const client = runtime.getClient("one")!;
  client.getStatus = () => "ready";
  client.listTools = async () => { entered.resolve(); await release.promise; return [spec]; };
  const serverIds = ["one"];
  const pending = runtime.discoverTools({ serverIds });
  await entered.promise;
  serverIds.push("not-in-original-request");
  release.resolve();
  const report = await pending;
  assert.equal(report.servers.length, 1);
  spec.description = "changed";
  assert.equal(report.servers[0]?.tools[0]?.description, "Inspect");
  await runtime.stop();
});

test("mapping discovered specs neither rediscovers nor executes and retains independent schema and call identity", async () => {
  let discoveries = 0;
  const calls: unknown[] = [];
  const runtime: McpRuntimePort = {
    async start() { throw new Error("unexpected start"); },
    async stop() {},
    async listAllTools() { discoveries++; throw new Error("unexpected discovery"); },
    getServerInfo: () => ({ transport: "stdio" }),
    async callTool(...args) { calls.push(args); return { content: [] }; },
  };
  const schema = { type: "object", properties: { original: { type: "string" } } };
  const spec: PilotDeckMcpToolSpec = { serverId: "one", toolName: "inspect", wireName: "mcp__one__inspect",
    description: "Inspect", inputSchema: schema, annotations: { readOnlyHint: true } };
  const definitions = createMcpToolDefinitionsFromSpecs(runtime, [spec]);
  assert.equal(discoveries, 0);
  assert.equal(calls.length, 0);
  spec.serverId = "changed";
  spec.toolName = "changed";
  schema.properties.original.type = "number";
  assert.deepEqual(definitions[0]!.inputSchema, { type: "object", properties: { original: { type: "string" } } });
  const signal = new AbortController().signal;
  await definitions[0]!.execute({}, { abortSignal: signal } as PilotDeckToolRuntimeContext);
  assert.deepEqual(calls, [["one", "inspect", {}, { signal, timeoutMs: undefined }]]);
  assert.equal(discoveries, 0);
});
