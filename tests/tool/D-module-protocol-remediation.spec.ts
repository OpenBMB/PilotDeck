import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import test from "node:test";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { McpClient } from "../../src/mcp/client/McpClient.js";
import { createMcpToolDefinitionsFromSpecs } from "../../src/mcp/runtime/PluginToToolBridge.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime } from "../../src/permission/index.js";
import { createAskUserQuestionTool } from "../../src/tool/builtin/askUserQuestion.js";
import { createDurableElicitationChannel } from "../../src/agent/modules/interaction/durableElicitationChannel.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { networkFetchJson } from "../../src/network/fetch.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import type { FsPort } from "../../src/tool/execution-world/FsPort.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createDurablePermissionAuditRecorder } from "../../src/agent/modules/permission/durablePermissionAudit.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

function deferred() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
}

function context(): PilotDeckToolRuntimeContext {
  return { sessionId: "session", turnId: "parent-turn", cwd: process.cwd(), permissionMode: "bypassPermissions",
    permissionContext: { mode: "bypassPermissions", cwd: process.cwd(), additionalWorkingDirectories: [],
      canPrompt: true, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
}

test("MCP dispatched mutation is not replayed and retains unknown at ToolRuntime", async () => {
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ projectId: "project", sessionId: "session", actorId: "actor" }, store);
  const servers: Server[] = [];
  let effects = 0;
  const runtime = new McpRuntime([{ id: "local", transport: "stdio", command: "unused" }], { clientOptions: {
    transportFactory: () => {
      const [client, transport] = InMemoryTransport.createLinkedPair();
      const server = new Server({ name: "fixture", version: "1" }, { capabilities: { tools: {} } });
      server.setRequestHandler(CallToolRequestSchema, async () => {
        effects++;
        throw new Error("session expired after local effect");
      });
      servers.push(server); void server.connect(transport); return client;
    },
  } });
  try {
    const tools = createMcpToolDefinitionsFromSpecs(runtime, [{ serverId: "local", toolName: "write", wireName: "mcp__local__write",
      description: "write", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: false } }]);
    const registry = new ToolRegistry(); registry.register(tools[0]!);
    const executor = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, observation);
    const result = await executor.execute({ id: "call", name: tools[0]!.name, input: {} }, context());
    assert.equal(effects, 1);
    const history = store.query({ projectId: "project", sessionId: "session" });
    const tool = history.records.find(record => record.name === "tool.execution");
    const mcp = history.records.find(record => record.name === "mcp.call");
    assert.equal(mcp?.correlation.parentOperationId, tool?.correlation.operationId);
    assert.ok(history.records.some(record => record.name === "mcp.call" && (record.data.entityChange as any).phase === "result_unknown"));
    const scope = { projectId: "project", sessionId: "session", actorId: "actor" };
    const query = createEntityQuery({ authorize: async () => scope, resolve: async bound => [store.source(bound)] });
    for (const entityType of ["mcp.call", "tool.execution"]) {
      const page = await query({ ...scope, entityType });
      assert.equal(page.records.length, 2);
      assert.equal((page.records[1]?.data.entityChange as any).phase, "result_unknown");
      assert.equal(page.records[1]?.correlation.logicalCallId, "call");
    }
    assert.equal(result.type, "error");
    if (result.type === "error") {
      assert.equal(result.error.code, "result_unknown");
      assert.equal(result.error.details?.toolCallId, "call");
    }
    const aborted = context(); aborted.abortSignal = AbortSignal.abort();
    const rejected = await executor.execute({ id: "pre-abort", name: tools[0]!.name, input: {} }, aborted);
    assert.equal(rejected.type, "error");
    if (rejected.type === "error") assert.equal(rejected.error.code, "tool_aborted");
    assert.equal(effects, 1);
  } finally { await runtime.stop(); await Promise.allSettled(servers.map(server => server.close())); }
});

test("LSP dispose drains preparation and never spawns after closing", async () => {
  const entered = deferred(), release = deferred();
  let spawns = 0;
  const root = process.cwd();
  const provider = createNodeStdioLspProvider({ id: "gated", command: process.execPath,
    extensionToLanguage: { ".ts": "typescript" }, sessionExecution: { workspaceRoot: root,
      fs: { stat: async (path: string) => ({ kind: path === root ? "directory" : "file", size: 5 }),
        realpath: async (path: string) => path, readFile: async () => "local" } as unknown as FsPort,
      prepareSubprocess: async request => { entered.resolve(); await release.promise; return request; } },
    spawn: ((...args: Parameters<typeof spawn>) => { spawns++; return spawn(...args); }) as typeof spawn });
  const query = provider.query({ workspaceRoot: root, filePath: "index.ts", operation: "hover",
    languageId: "typescript", position: { line: 0, character: 0 } });
  const rejected = assert.rejects(query, { code: "LSP_DISPOSED" });
  await entered.promise;
  const disposal = provider.dispose!();
  assert.equal(disposal, provider.dispose!());
  let disposed = false; void Promise.resolve(disposal).then(() => { disposed = true; });
  await new Promise<void>(done => setImmediate(done));
  assert.equal(disposed, false);
  release.resolve(); await rejected; await disposal;
  assert.equal(spawns, 0);
});

test("MCP close coalesces and reports a rejected transport release", async () => {
  const [transport, peer] = InMemoryTransport.createLinkedPair();
  const server = new Server({ name: "fixture", version: "1" }, { capabilities: {} });
  await server.connect(peer);
  const client = new McpClient({ id: "close", transport: "stdio", command: "unused" }, { transportFactory: () => transport });
  await client.start();
  const release = transport.close.bind(transport);
  transport.close = async () => { await release(); throw new Error("release rejected"); };
  const disposal = client.close();
  assert.equal(disposal, client.close());
  await assert.rejects(disposal, AggregateError);
  await assert.rejects(client.start(), /closing/);
  await server.close();
});

test("question preserves parent turn and tool call in the original transcript", async () => {
  const store = new RuntimeEntityStore();
  const scope = { projectId: "project", sessionId: "session", actorId: "actor" };
  const observation = new RuntimeObservation(scope, store);
  const transcript = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(transcript);
  await recorder.startTurn("session", "parent-turn");
  const channel = createDurableElicitationChannel({ askUser: async () => ({ type: "answered", answers: { "Choose?": "A" } }) },
    recorder, { sessionId: "session", observation });
  const registry = new ToolRegistry(); registry.register(createAskUserQuestionTool());
  const ctx = context(); ctx.elicitation = channel;
  const result = await new ToolRuntime(registry, new PermissionRuntime()).execute({ id: "actual-call", name: "ask_user_question",
    input: { questions: [{ question: "Choose?", header: "Choice", options: [{ label: "A", description: "A" }, { label: "B", description: "B" }] }] } }, ctx);
  assert.equal(result.type, "success");
  const start = transcript.entries.find(entry => entry.type === "question_started");
  assert.equal(start?.turnId, "parent-turn");
  assert.ok(start?.type === "question_started");
  assert.equal(start.toolCallId, "actual-call");
  await assert.rejects(channel.askUser({ toolCallId: "call-without-turn", toolName: "test", questions: [] }), /parent turnId/);
  assert.equal(transcript.entries.length, 3);
  const query = createEntityQuery({ authorize: async () => scope, resolve: async bound => [store.source(bound)] });
  const page = await query({ ...scope, entityType: "interaction.question" });
  assert.equal(page.records.length, 2);
  assert.equal(page.records[0]?.correlation.logicalCallId, "actual-call");
  assert.equal(page.records[0]?.correlation.turnId, "parent-turn");
});

test("original permission, network and world producers reach the authorized shared query", async () => {
  const scope = { projectId: "project", sessionId: "session", actorId: "actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "parent-turn" }, store);
  const transcript = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(transcript);
  await recorder.startTurn("session", "parent-turn");
  const audit = createDurablePermissionAuditRecorder(undefined, recorder, { sessionId: "session", observation });
  await recorder.recordModelRequest("session", "parent-turn", { request: {} } as never);
  await audit.recordPermissionStarted!({ type: "permission_started", sessionId: "session", turnId: "parent-turn",
    toolCallId: "call", operationId: "permission-op", toolName: "fixture", mode: "bypassPermissions", createdAt: new Date().toISOString() });
  await audit.recordPermission({ type: "permission", sessionId: "session", turnId: "parent-turn", toolCallId: "call",
    operationId: "permission-op", toolName: "fixture", mode: "bypassPermissions", decision: "allow",
    reason: { type: "runtime", message: "fixture" }, createdAt: new Date().toISOString() });
  await observation.run(async () => {
    await networkFetchJson("http://fixture.invalid", {}, { fetchImpl: async () => new Response('{"ok":true}') });
    const world = createNodeExecutionWorldBundle();
    await world.dispose();
  });
  let resolves = 0;
  const query = createEntityQuery({ authorize: async input => {
    if (input.sessionId !== scope.sessionId) throw new Error("forbidden");
    return scope;
  }, resolve: async bound => { resolves++; return [store.source(bound)]; } });
  for (const entityType of ["permission.decision", "network.request", "execution.world"]) {
    const page = await query({ ...scope, entityType });
    assert.ok(page.records.length > 0, entityType);
    assert.ok(page.records.some(record => (record.data.entityChange as any).phase === "confirmed"), entityType);
    assert.equal(page.sourceId, "runtime-live");
  }
  const before = resolves;
  await assert.rejects(query({ ...scope, sessionId: "foreign", entityType: "permission.decision" }), /forbidden/);
  assert.equal(resolves, before);
});

test("throwing observation sink cannot change a successful tool result", async () => {
  const registry = new ToolRegistry();
  registry.register({ name: "fixture", description: "fixture", inputSchema: { type: "object", properties: {} },
    kind: "custom", isReadOnly: () => true, isConcurrencySafe: () => true,
    execute: async () => ({ content: [{ type: "text", text: "ok" }] }) });
  const observation = new RuntimeObservation({ projectId: "project", sessionId: "session" }, { emit() { throw new Error("sink offline"); } });
  const result = await new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, observation)
    .execute({ id: "call", name: "fixture", input: {} }, context());
  assert.equal(result.type, "success");
  assert.equal(observation.droppedRecords, 2);
});

test("project world lifecycle uses its explicit project namespace", async () => {
  const scope = { projectId: "project", sessionId: "$project", actorId: "actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, store);
  const world = createNodeExecutionWorldBundle({ observation });
  await world.dispose();
  const query = createEntityQuery({ authorize: async input => ({ ...scope, sessionId: input.sessionId }), resolve: async bound => [store.source(bound)] });
  const page = await query({ ...scope, entityType: "execution.world" });
  assert.equal(page.records.length, 3);
  assert.equal((await query({ ...scope, sessionId: "business-session", entityType: "execution.world" })).records.length, 0);
});

test("tool replacement rejects conflicting aliases without mutating registrations", () => {
  const registry = new ToolRegistry(); const first = createAskUserQuestionTool();
  const registration = registry.register(first);
  registry.register({ ...first, name: "second", aliases: ["taken"] });
  assert.throws(() => registry.replace({ ...first, aliases: ["taken"] }), /already registered/);
  assert.equal(registry.get("taken")?.name, "second");
  assert.equal(registry.get(first.name), first);
  assert.equal(registration.active, true);
  assert.throws(() => registry.replace({ ...first, aliases: ["second"] }), /existing tool name/);
  registry.replace({ ...first, aliases: ["own"] });
  assert.equal(registry.get("own")?.name, first.name);
  assert.equal(registration.active, false);
});

for (const mode of ["abort", "timeout"] as const) {
  test(`JSON body ${mode} stays within the request scope`, async () => {
    const body = deferred(), received = deferred();
    const server = createServer(async (_request, response) => {
      response.writeHead(200, { "content-type": "application/json" }); response.flushHeaders();
      await body.promise; response.end('{"ok":true}');
    });
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    const address = server.address(); assert.ok(address && typeof address !== "string");
    const controller = new AbortController();
    const pending = networkFetchJson(`http://127.0.0.1:${address.port}`, {}, { signal: controller.signal,
      timeoutMs: mode === "timeout" ? 60 : 1000,
      fetchImpl: async (...args) => { const response = await fetch(...args); received.resolve(); return response; } });
    const rejected = assert.rejects(pending, { code: mode === "abort" ? "network_abort" : "network_timeout" });
    try {
      await received.promise; await new Promise<void>(done => setImmediate(done));
      if (mode === "abort") controller.abort();
      await rejected;
    } finally {
      body.resolve(); server.closeAllConnections();
      await new Promise<void>(done => server.close(() => done()));
    }
  });
}
