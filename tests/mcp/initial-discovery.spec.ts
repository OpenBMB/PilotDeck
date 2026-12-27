import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, InitializeRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { createMcpToolCatalogRefresher } from "../../src/mcp/runtime/McpToolRegistryBinding.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";

async function project(t: TestContext) {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let online = false;
  let attempts = 0;
  const calls: string[] = [];
  const servers: Server[] = [];
  const runtime = new McpRuntime([
    { id: "late", transport: "stdio", command: "unused" },
    { id: "ready", transport: "stdio", command: "unused" },
  ], { catalogWaitMs: 750, clientOptions: {
    transportFactory: ({ id }) => {
      const [client, transport] = InMemoryTransport.createLinkedPair();
      const server = new Server({ name: id, version: "1" }, { capabilities: { tools: {} } });
      servers.push(server);
      if (id === "late") {
        attempts++;
        if (!online) server.setRequestHandler(InitializeRequestSchema, async () => { throw new Error("offline"); });
      }
      server.setRequestHandler(ListToolsRequestSchema, async () => ({
        tools: [{ name: "read", inputSchema: { type: "object" as const } }],
      }));
      server.setRequestHandler(CallToolRequestSchema, async () => {
        calls.push(id);
        return { content: [{ type: "text", text: id }] };
      });
      void server.connect(transport);
      return client;
    },
  } });
  t.after(async () => { await runtime.stop(); await Promise.all(servers.map(server => server.close())); });
  runtime.warmCatalog();
  await runtime.pendingDiscovery();
  assert.equal(runtime.getClient("late")?.getStatus(), "error");
  const session = () => {
    const registry = new ToolRegistry();
    const binding = createMcpToolCatalogRefresher([runtime]);
    return { registry, refresh: (signal?: AbortSignal) => binding.refresh(registry, signal) };
  };
  return {
    runtime, calls, session, get attempts() { return attempts; },
    recover() { online = true; },
    advance(ms: number) { now += ms; },
  };
}

test("two sessions share recovery after the first MCP handshake fails", async t => {
  const f = await project(t);
  const a = f.session();
  await a.refresh();
  assert.equal(a.registry.has("mcp__late__read"), false);
  assert.deepEqual((await a.registry.get("mcp__ready__read")!.execute({}, {} as never)).content,
    [{ type: "text", text: "ready" }]);
  f.recover();
  f.advance(5_000);
  const b = f.session();
  await Promise.all([a.refresh(), b.refresh()]);
  assert.equal(f.attempts, 2);
  assert.deepEqual(f.calls, ["ready"]);
  for (const { registry } of [a, b]) {
    const read = registry.get("mcp__late__read");
    assert.ok(read);
    assert.deepEqual((await read.execute({}, {} as never)).content, [{ type: "text", text: "late" }]);
  }
  assert.deepEqual(f.calls, ["ready", "late", "late"]);
});

test("persistent initial failure backs off on demand and cannot restart after stop", async t => {
  const f = await project(t);
  const a = f.session();
  for (const delay of [5_000, 10_000, 20_000, 40_000, 60_000, 60_000]) {
    const before = f.attempts;
    f.advance(delay - 1);
    await a.refresh();
    assert.equal(f.attempts, before);
    f.advance(1);
    assert.equal(f.attempts, before);
    await a.refresh();
    assert.equal(f.attempts, before + 1);
    assert.ok(a.registry.has("mcp__ready__read"));
    assert.equal(a.registry.has("wait_for_mcp_tools"), false);
  }
  await f.runtime.stop();
  f.advance(60_000);
  await assert.rejects(a.refresh(), /stopped/);
  assert.equal(f.attempts, 7);
  assert.deepEqual(f.calls, []);
});

test("canceling a retry reader leaves the other session and later reconnects intact", async t => {
  const f = await project(t);
  f.recover();
  f.advance(5_000);
  const abort = new AbortController();
  const canceled = f.session().refresh(abort.signal);
  const other = f.session();
  const surviving = other.refresh();
  abort.abort(new Error("reader left"));
  await assert.rejects(canceled, /reader left/);
  await surviving;
  assert.ok(other.registry.has("mcp__late__read"));
  assert.equal(f.attempts, 2);
  await f.runtime.getClient("late")!.close();
  await other.refresh();
  assert.equal(f.attempts, 3);
});

test("closing an unpublished client leaves it idle on later catalog reads", async t => {
  const f = await project(t);
  const a = f.session();
  f.recover();
  await f.runtime.getClient("late")!.close();
  await a.refresh();
  f.advance(60_000);
  await a.refresh();
  assert.equal(f.attempts, 1);
  assert.equal(f.runtime.getClient("late")!.getStatus(), "idle");
  assert.equal(a.registry.has("mcp__late__read"), false);
  assert.ok(a.registry.has("mcp__ready__read"));
});
