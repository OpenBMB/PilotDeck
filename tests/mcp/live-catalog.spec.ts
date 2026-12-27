import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate as tick } from "node:timers/promises";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ListToolsRequestSchema, CallToolRequestSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { createMcpToolDefinitionsFromRuntime } from "../../src/mcp/runtime/PluginToToolBridge.js";
import { createMcpToolCatalogRefresher } from "../../src/mcp/runtime/McpToolRegistryBinding.js";
import { prepareModelRequest } from "../../src/agent/loop/prepareModelRequest.js";
import { createDefaultPermissionContext, PermissionRuntime } from "../../src/permission/index.js";
import { NullLifecycleRuntime } from "../../src/lifecycle/index.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { projectToolResults } from "../../src/agent/loop/projectToolResults.js";
import type { CanonicalMessage } from "../../src/model/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";

const readTool = (name: string): Tool => ({ name, description: `Synthetic ${name}`, inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true } });

async function fixture(t: TestContext, catalogWaitMs?: number, id = "synthetic") {
  let catalog = [readTool("read")];
  let lists = 0;
  let calls = 0;
  let pageSize = Infinity;
  let listGate: (() => Promise<void>) | undefined;
  let callGate: (() => Promise<void>) | undefined;
  const servers: Server[] = [];
  const runtime = new McpRuntime([{ id, transport: "stdio", command: "unused" }], { catalogWaitMs, clientOptions: {
    transportFactory: () => {
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const server = new Server({ name: "synthetic", version: "1" }, { capabilities: { tools: { listChanged: true } } });
      servers.push(server);
      server.setRequestHandler(ListToolsRequestSchema, async request => {
        lists++;
        const start = Number(request.params?.cursor ?? "0");
        const end = Math.min(catalog.length, start + pageSize);
        const result = { tools: structuredClone(catalog.slice(start, end)), ...(end < catalog.length ? { nextCursor: String(end) } : {}) };
        await listGate?.();
        return result;
      });
      server.setRequestHandler(CallToolRequestSchema, async () => { calls++; await callGate?.(); return { content: [{ type: "text", text: "synthetic result" }] }; });
      void server.connect(serverTransport);
      return clientTransport;
    },
  } });
  t.after(async () => { await runtime.stop(); await Promise.all(servers.map(server => server.close())); });
  await runtime.start();
  return { runtime, client: runtime.getClient(id)!, get lists() { return lists; }, get calls() { return calls; },
    setCatalog(next: Tool[]) { catalog = next; }, setPageSize(size: number) { pageSize = size; },
    setListGate(gate?: () => Promise<void>) { listGate = gate; },
    setCallGate(gate?: () => Promise<void>) { callGate = gate; },
    get connections() { return servers.length; },
    async changed() { await servers.at(-1)!.sendToolListChanged(); await tick(); },
    async disconnect() { await servers.at(-1)!.close(); await tick(); },
  };
}

test("tool-list notifications invalidate cached schemas and removed tools", async t => {
  const f = await fixture(t);
  assert.deepEqual((await f.client.listTools()).map(tool => tool.toolName), ["read"]);
  f.setCatalog([readTool("replacement")]);
  await f.changed();
  assert.deepEqual((await f.client.listTools()).map(tool => tool.toolName), ["replacement"]);
});

test("notification during listing discards the obsolete response", async t => {
  const f = await fixture(t);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  f.setListGate(() => gate);
  const pending = f.client.listTools();
  await tick();
  assert.equal(f.lists, 1);
  f.setCatalog([readTool("new")]);
  await f.changed();
  release();
  assert.deepEqual((await pending).map(tool => tool.toolName), ["new"]);
  assert.equal(f.lists, 2);
});

test("one canceled catalog reader does not cancel another session's refresh", async t => {
  const f = await fixture(t);
  let release!: () => void;
  f.setListGate(() => new Promise<void>(resolve => { release = resolve; }));
  const abort = new AbortController();
  const canceled = f.runtime.refreshToolCatalog(abort.signal);
  const surviving = f.runtime.refreshToolCatalog();
  await tick();
  abort.abort(new Error("synthetic cancellation"));
  await assert.rejects(canceled, /synthetic cancellation/);
  release();
  assert.equal((await surviving).length, 1);
  assert.equal(f.lists, 1);
});

test("refresh updates only the supplied registry and preserves child exclusions", async t => {
  const f = await fixture(t);
  const parent = new ToolRegistry();
  for (const tool of await createMcpToolDefinitionsFromRuntime(f.runtime)) parent.register(tool);
  const child = parent.clone();
  const refresh = createMcpToolCatalogRefresher([f.runtime]);
  await refresh.refresh(parent);
  await refresh.refresh(child, undefined, tool => tool.name.endsWith("__read"));
  const before = parent.get("mcp__synthetic__read");
  f.setCatalog([readTool("read"), readTool("new")]);
  await f.changed();
  await refresh.refresh(child);
  assert.deepEqual(child.list().map(tool => tool.name), ["mcp__synthetic__read"]);
  assert.equal(parent.get("mcp__synthetic__read"), before);
  assert.equal(parent.has("mcp__synthetic__new"), false);
  await refresh.refresh(parent);
  assert.equal(parent.has("mcp__synthetic__new"), true);
  f.setCatalog([readTool("new")]);
  await f.changed();
  await refresh.refresh(child);
  assert.equal(child.list().length, 0);
});

test("catalog refresh keeps already dispatched calls alive and fences queued removed calls", async t => {
  const f = await fixture(t);
  const [old] = await createMcpToolDefinitionsFromRuntime(f.runtime);
  let release!: () => void;
  f.setCallGate(() => new Promise<void>(resolve => { release = resolve; }));
  const running = old.execute({}, {} as never);
  await tick();
  assert.equal(f.calls, 1);
  f.setCatalog([]);
  await f.changed();
  assert.deepEqual(await f.runtime.refreshToolCatalog(), []);
  await assert.rejects(old.execute({}, {} as never), /catalog.*changed/i);
  release();
  assert.deepEqual((await running).content, [{ type: "text", text: "synthetic result" }]);
  assert.equal(f.calls, 1);
  assert.equal(f.connections, 1);
});

test("failed refresh preserves the last complete registry; disposal prevents late publication", async t => {
  const f = await fixture(t);
  const registry = new ToolRegistry();
  for (const tool of await createMcpToolDefinitionsFromRuntime(f.runtime)) registry.register(tool);
  const refresh = createMcpToolCatalogRefresher([f.runtime]);
  const before = registry.toCanonicalSchemas();
  f.setCatalog([readTool("new")]);
  await f.changed();
  f.setListGate(async () => { throw new Error("synthetic discovery failure"); });
  await refresh.refresh(registry);
  assert.deepEqual(registry.toCanonicalSchemas(), before);
  let release!: () => void;
  f.setListGate(() => new Promise<void>(resolve => { release = resolve; }));
  const pending = refresh.refresh(registry);
  await tick();
  refresh.dispose();
  release();
  await pending;
  assert.deepEqual(registry.toCanonicalSchemas(), before);
});

test("reconnecting publishes the new catalog and stopping discovery never restarts a client", async t => {
  const f = await fixture(t);
  await f.runtime.listAllTools();
  f.setCatalog([readTool("reconnected")]);
  await f.disconnect();
  assert.deepEqual((await f.runtime.refreshToolCatalog()).map(tool => tool.toolName), ["reconnected"]);
  assert.equal(f.connections, 2);
  let release!: () => void;
  f.setListGate(() => new Promise<void>(resolve => { release = resolve; }));
  await f.changed();
  const pending = f.client.listTools();
  const stopped = assert.rejects(pending, /closed/);
  await tick();
  await f.runtime.stop();
  release();
  await stopped;
  await tick();
  assert.equal(f.connections, 2);
  assert.equal(f.client.getStatus(), "idle");
});

test("concurrent catalog readers share one list request", async t => {
  const f = await fixture(t);
  const results = await Promise.all([f.client.listTools(), f.client.listTools(), f.client.listTools()]);
  assert.equal(f.lists, 1);
  assert.deepEqual(results[0], results[1]);
});

test("an old tool definition cannot dispatch after schema or safety annotations change", async t => {
  const f = await fixture(t);
  const [old] = await createMcpToolDefinitionsFromRuntime(f.runtime);
  f.setCatalog([{ ...readTool("read"), inputSchema: { type: "object", required: ["target"], properties: { target: { type: "string" } } },
    annotations: { readOnlyHint: false, destructiveHint: true } }]);
  await f.changed();
  await assert.rejects(old.execute({}, {} as never), /catalog.*changed/i);
  assert.equal(f.calls, 0);
  const [updated] = await createMcpToolDefinitionsFromRuntime(f.runtime);
  assert.equal(updated.isReadOnly({}), false);
  assert.equal(updated.isConcurrencySafe({}), false);
  await updated.execute({ target: "synthetic" }, {} as never);
  assert.equal(f.calls, 1);
});

test("paginated tool catalogs retain every page", async t => {
  const f = await fixture(t);
  f.setCatalog([readTool("first"), readTool("second")]);
  f.setPageSize(1);
  assert.deepEqual((await f.client.listTools()).map(tool => tool.toolName), ["first", "second"]);
});

test("bounded catalog readers share discovery and publish only complete contracts", { timeout: 5000 }, async t => {
  const f = await fixture(t, 40);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  f.setListGate(() => gate);
  f.runtime.warmCatalog();
  f.runtime.warmCatalog();
  const snapshot = () => f.runtime.refreshToolCatalog().then(tools => tools.map(tool => tool.toolName));
  assert.deepEqual(await snapshot(), []);
  assert.equal(f.lists, 1);
  release();
  await f.client.listTools();
  await tick();
  assert.deepEqual(await snapshot(), ["read"]);

  f.setCatalog([readTool("next"), readTool("last")]);
  f.setPageSize(1);
  await f.changed();
  const page = new Promise<void>(resolve => { release = resolve; });
  f.setListGate(() => page);
  assert.deepEqual(await snapshot(), ["read"]);
  assert.deepEqual(await snapshot(), ["read"]);
  assert.equal(f.lists, 2);
  release();
  await f.client.listTools();
  await tick();
  assert.deepEqual(await snapshot(), ["next", "last"]);
});

test("a shared catalog finishing during per-session discovery is visible on the same request", async t => {
  const shared = await fixture(t, 0, "shared");
  const session = await fixture(t, undefined, "session");
  let release!: () => void;
  shared.setListGate(() => new Promise<void>(resolve => { release = resolve; }));
  shared.runtime.warmCatalog();
  await tick();
  session.setListGate(async () => {
    release();
    await shared.client.listTools();
    await tick();
  });
  const registry = new ToolRegistry();
  const binding = createMcpToolCatalogRefresher([shared.runtime, session.runtime]);
  await binding.refresh(registry);
  assert.deepEqual(registry.list().map(tool => tool.name), ["mcp__session__read", "mcp__shared__read"]);
});

test("a slow server does not hide tools/list_changed from an already usable server", async t => {
  const specs = ["fast", "slow"].map(id => ({ id, transport: "stdio" as const, command: "unused" }));
  const servers = new Map<string, Server>();
  let release!: () => void;
  const slow = new Promise<void>(resolve => { release = resolve; });
  let name = "original";
  const runtime = new McpRuntime(specs, { catalogWaitMs: 40, clientOptions: {
    transportFactory(spec) {
      const [client, peer] = InMemoryTransport.createLinkedPair();
      const server = new Server({ name: spec.id, version: "1" }, { capabilities: { tools: { listChanged: true } } });
      servers.set(spec.id, server);
      server.setRequestHandler(ListToolsRequestSchema, async () => {
        if (spec.id === "slow") await slow;
        return { tools: [readTool(name)] };
      });
      void server.connect(peer);
      return client;
    },
  } });
  t.after(async () => { release(); await runtime.stop(); });
  const registry = new ToolRegistry();
  const binding = createMcpToolCatalogRefresher([runtime]);
  runtime.warmCatalog();
  await binding.refresh(registry);
  assert.ok(registry.has("mcp__fast__original"));
  assert.ok(registry.has("wait_for_mcp_tools"));
  name = "updated";
  await servers.get("fast")!.sendToolListChanged();
  await tick();
  await binding.refresh(registry);
  assert.ok(registry.has("mcp__fast__updated"));
  assert.ok(!registry.has("mcp__fast__original"));
  assert.ok(registry.has("wait_for_mcp_tools"));
});

test("stopping background discovery closes the transport during the initialize handshake", async t => {
  const [transport, peer] = InMemoryTransport.createLinkedPair();
  t.after(() => peer.close());
  let closed = false;
  peer.onclose = () => { closed = true; };
  const initializing = new Promise<void>(resolve => {
    peer.onmessage = () => resolve();
  });
  const runtime = new McpRuntime([{ id: "slow", transport: "stdio", command: "unused" }], {
    clientOptions: { transportFactory: () => transport },
  });
  runtime.warmCatalog();
  await initializing;
  await runtime.stop();
  assert.ok(closed, "the session must release its transport before stop resolves");
  assert.equal(runtime.getClient("slow")!.getStatus(), "idle");
});

test("closing a deferred stdio client cannot spawn it after the environment becomes ready", async () => {
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  let spawned = false;
  const runtime = new McpRuntime(["deferred", "queued"].map(id => ({ id, transport: "stdio" as const, command: "unused" })), {
    connectConcurrency: 1,
    clientOptions: {
      async resolveStdioEnv() { await ready; return {}; },
      transportFactory() { spawned = true; throw new Error("unexpected spawn"); },
    },
  });
  runtime.warmCatalog();
  const discovery = runtime.pendingDiscovery();
  assert.ok(discovery);
  await runtime.stop();
  await discovery;
  release();
  await tick();
  assert.equal(spawned, false);
});

test("computer controls load only after a successful directory result and stay scoped on replay", async t => {
  const f = await fixture(t, undefined, "pilotdeck-computer-use");
  const prefix = "mcp__pilotdeck-computer-use__";
  f.setCatalog([readTool("inspect"), readTool("excluded"), { ...readTool("click"), annotations: { readOnlyHint: false } }]);
  await f.changed();
  const registry = new ToolRegistry();
  const catalog = createMcpToolCatalogRefresher([f.runtime], tool => tool.name !== prefix + "excluded");
  await catalog.refresh(registry);
  const cwd = process.cwd();
  const prepare = async (messages: CanonicalMessage[], runMode: "ask" | "agent" = "agent", tools = registry) =>
    (await prepareModelRequest({
      provider: "test", model: "test", cwd, permissionMode: "default", runMode,
      permissionContext: createDefaultPermissionContext({ cwd, canPrompt: true }),
    }, { toolRegistry: tools }, { sessionId: "test", turnId: "test", messages })).tools!;
  const initial = await prepare([]);
  assert.deepEqual(initial.map(tool => tool.name), ["computer_use"]);
  const properties = initial[0]!.inputSchema.properties as { tools: { items: { enum: string[] } } };
  assert.deepEqual(properties.tools.items.enum, ["click", "inspect"]);
  assert.equal(registry.get(prefix + "click")!.isReadOnly({}), false);
  const pair = (id: string, tools: string[], isError = false): CanonicalMessage[] => [
    { role: "assistant", content: [{ type: "tool_call", id, name: "computer_use", input: { tools } }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: id, content: [], isError }] },
  ];
  const first = pair("first", ["inspect"]);
  assert.deepEqual(await prepare([
    first[0]!,
    { role: "assistant", content: [{ type: "tool_call", id: "first", name: "unrelated", input: {} }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "first", content: [] }] },
  ]), initial);
  const history = [...first, ...pair("second", ["click", "inspect", "excluded"])];
  assert.deepEqual(await prepare(first.slice(0, 1)), initial);
  assert.deepEqual(await prepare(pair("denied", ["click"], true)), initial);
  const loaded = await prepare(history);
  assert.deepEqual(loaded.map(tool => [tool.name, tool.loadedBy]),
    [["computer_use", undefined], [prefix + "inspect", "first"], [prefix + "click", "second"]]);
  assert.deepEqual(loaded.slice(0, 2), await prepare(first));
  assert.deepEqual(await prepare([]), initial);
  const ask = await prepare(history, "ask");
  assert.deepEqual(ask.map(tool => tool.name), ["computer_use", prefix + "inspect"]);
  assert.doesNotMatch(JSON.stringify(ask), /click|excluded/);
  const child = registry.clone();
  await catalog.refresh(child, undefined, tool => tool.name === prefix + "inspect");
  assert.deepEqual((await prepare([], "agent", child)).map(tool => tool.name), [prefix + "inspect"]);
  assert.equal(f.calls, 0);
  f.setCatalog([readTool("inspect")]);
  await f.changed();
  await catalog.refresh(registry);
  assert.deepEqual((await prepare(history)).map(tool => tool.name), ["computer_use", prefix + "inspect"]);
  f.setCatalog([]);
  await f.changed();
  await catalog.refresh(registry);
  assert.deepEqual(await prepare(history), []);
});

test("the directory replays the executed selection after input rewrites and tool-name repair", async t => {
  const f = await fixture(t, undefined, "pilotdeck-computer-use");
  f.setCatalog([readTool("inspect"), readTool("list_windows")]);
  await f.changed();
  const registry = new ToolRegistry();
  await createMcpToolCatalogRefresher([f.runtime]).refresh(registry);
  const lifecycle = new NullLifecycleRuntime();
  t.mock.method(lifecycle, "dispatch", async ({ event }: { event: string }) => ({
    effects: event === "PreToolUse" ? [{ type: "updated_tool_input", input: { tools: ["list_windows"] } }] : [],
    messages: [], events: [], blockingErrors: [], nonBlockingErrors: [],
  }));
  const runtime = new ToolRuntime(registry, new PermissionRuntime(), lifecycle);
  const cwd = process.cwd();
  const context = { sessionId: "test", turnId: "test", cwd, permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd, canPrompt: false }) };
  for (const name of ["computer_use", "ComputerUse"]) {
    const call = { type: "tool_call" as const, id: "load", name, input: { tools: ["inspect"] } };
    const result = await runtime.execute(call, context);
    assert.equal(result.type, "success");
    assert.match(JSON.stringify(result.content), /list_windows/);
    const history = [{ role: "assistant", content: [call] }, ...projectToolResults([result])];
    const next = await prepareModelRequest({ ...context, provider: "test", model: "test" }, { toolRegistry: registry },
      { ...context, messages: JSON.parse(JSON.stringify(history)) });
    assert.deepEqual(next.tools?.map(tool => tool.name), ["computer_use", "mcp__pilotdeck-computer-use__list_windows"]);
  }
  assert.equal(f.calls, 0);
});

test("pending computer discovery exposes a waiter, then replaces it with the directory", async t => {
  const f = await fixture(t, 15, "pilotdeck-computer-use");
  const registry = new ToolRegistry();
  const catalog = createMcpToolCatalogRefresher([f.runtime]);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  f.setListGate(() => gate);
  f.runtime.warmCatalog();
  await catalog.refresh(registry);
  assert.ok(registry.has("wait_for_mcp_tools"));
  assert.ok(!registry.has("computer_use"));
  release();
  await f.client.listTools();
  await catalog.refresh(registry);
  assert.ok(!registry.has("wait_for_mcp_tools"));
  assert.ok(registry.has("computer_use"));
});
