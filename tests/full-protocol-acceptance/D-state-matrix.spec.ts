import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { createMcpToolDefinitionsFromSpecs } from "../../src/mcp/runtime/PluginToToolBridge.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime } from "../../src/permission/index.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { networkFetchJson } from "../../src/network/fetch.js";
import { createElicitationChannelFromAnswerer } from "../../src/tool/elicitation/PilotDeckElicitationChannel.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

const scope = { projectId: "D-project", sessionId: "D-session", actorId: "D-actor" };
function context(): PilotDeckToolRuntimeContext {
  return { sessionId: scope.sessionId, turnId: "D-turn", cwd: process.cwd(), permissionMode: "bypassPermissions",
    permissionContext: { mode: "bypassPermissions", cwd: process.cwd(), additionalWorkingDirectories: [],
      canPrompt: true, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
}

test("D-X08 real stdio effect survives lost reply exactly once through ToolRuntime and authorized query", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-stdio-"));
  const effectFile = join(root, "effects.jsonl");
  const pidFile = join(root, "pid");
  const fixture = fileURLToPath(new URL("./D-mcp-server.ts", import.meta.url));
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "D-turn" }, store);
  const make = () => observation.run(() => new McpRuntime([{ id: "real", transport: "stdio",
    command: process.execPath, args: ["--import", import.meta.resolve("tsx"), fixture, effectFile, pidFile],
    env: { NODE_OPTIONS: "" }, perSession: true }]));
  const old = make();
  let replacement: McpRuntime | undefined;
  t.after(async () => { await old.stop(); await replacement?.stop(); await rm(root, { recursive: true, force: true }); });
  assert.equal((await old.start())[0]?.status, "ready");
  const oldPid = Number(await readFile(pidFile, "utf8"));
  const [definition] = createMcpToolDefinitionsFromSpecs(old, [{ serverId: "real", toolName: "mutate",
    wireName: "mcp__real__mutate", description: "write then disconnect", inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: false } }]);
  const registry = new ToolRegistry(); registry.register(definition!);
  const executor = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, observation);
  const result = await executor.execute({ id: "D-mutation", name: definition!.name, input: {} }, context());
  assert.equal(result.type, "error");
  if (result.type === "error") assert.equal(result.error.code, "result_unknown");
  assert.equal((await readFile(effectFile, "utf8")).trim().split("\n").length, 1);
  await old.stop();
  assert.throws(() => process.kill(oldPid, 0), { code: "ESRCH" });
  replacement = make();
  assert.equal((await replacement.start())[0]?.status, "ready");
  await replacement.callTool("real", "marker", {});
  assert.equal((await readFile(effectFile, "utf8")).trim().split("\n").length, 1, "restart must not replay mutation");
  const query = createEntityQuery({ authorize: async input => {
    for (const key of ["projectId", "sessionId", "actorId"] as const) {
      if (input[key] !== scope[key]) throw Error("forbidden");
    }
    return scope;
  }, resolve: async bound => [store.source(bound)] });
  for (const entityType of ["mcp.call", "tool.execution"]) {
    const records = (await query({ ...scope, entityType })).records.filter(r => r.correlation.logicalCallId === "D-mutation");
    assert.equal(records.length, 2);
    assert.deepEqual(records.map(r => (r.data.entityChange as { phase: string }).phase), ["started", "result_unknown"]);
    assert.equal(new Set(records.map(r => r.correlation.operationId)).size, 1);
  }
  for (const key of ["projectId", "sessionId", "actorId"] as const) {
    await assert.rejects(query({ ...scope, [key]: "foreign", entityType: "mcp.call" }), /forbidden/);
  }
  t.diagnostic(JSON.stringify({ oldPid, replacementPid: Number(await readFile(pidFile, "utf8")), effects: 1,
    entry: "ToolRuntime -> bridge -> McpRuntime -> SDK stdio", query: "composition entityQuery; Gateway/SDK pending E" }));
});

test("D-X10 real HTTP partial body abort stays inside budget without redispatch", async t => {
  let dispatched = 0;
  const server = createServer((_request, response) => {
    dispatched++;
    response.writeHead(200, { "content-type": "application/json" });
    response.write('{"incomplete":');
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  await assert.rejects(networkFetchJson(endpoint, { method: "POST", body: "effect" },
    { timeoutMs: 80, retry: { maxRetries: 2, retryOnPost: true, baseDelayMs: 1 } }), { code: "network_timeout" });
  assert.equal(dispatched, 1, "body consumption failure must not replay dispatched POST");
  await assert.rejects(networkFetchJson(endpoint, {}, { signal: AbortSignal.abort() }), { code: "network_abort" });
  assert.equal(dispatched, 1, "pre-cancelled request must not reach HTTP server");
});

test("D-X04 answerer channel rejects pre-cancelled work before invoking receiver", async () => {
  let dispatched = 0;
  const channel = createElicitationChannelFromAnswerer({ answer: async () => {
    dispatched++; return { type: "answered", answers: {} };
  } });
  try {
    const result = await channel.askUser({ toolCallId: "pre-cancel", toolName: "question", questions: [], signal: AbortSignal.abort() })
      .then(value => value, error => error);
    assert.equal(dispatched, 0, "pre-cancelled question must not dispatch to answerer");
    assert.ok(result instanceof Error || result.type === "cancelled");
  } finally { await channel.dispose?.(); }
});

test("D-X10 retries retain the original network deadline rather than resetting each attempt", async t => {
  let attempts = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const server = createServer((_request, response) => {
    const attempt = ++attempts;
    const timer = setTimeout(() => {
      timers.delete(timer);
      response.writeHead(attempt === 1 ? 503 : 200, { "content-type": "application/json" });
      response.end('{"ok":true}');
    }, 70);
    timers.add(timer);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { for (const timer of timers) clearTimeout(timer); server.closeAllConnections(); server.close(); });
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  await assert.rejects(networkFetchJson(endpoint, {}, { timeoutMs: 110,
    retry: { maxRetries: 1, baseDelayMs: 1 } }), { code: "network_timeout" });
  assert.equal(attempts, 2);
});

test("D-C04 answerer channel concurrent dispose shares completion boundary and drains accepted answer", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const channel = createElicitationChannelFromAnswerer({ answer: async () => {
    await gate; return { type: "answered", answers: {} };
  } });
  const pending = channel.askUser({ toolCallId: "accepted", toolName: "question", questions: [] });
  await new Promise<void>(resolve => setImmediate(resolve));
  const first = channel.dispose?.();
  const duplicate = channel.dispose?.();
  try {
    assert.equal(first, duplicate, "concurrent callers must receive the same disposal completion");
    await assert.rejects(channel.askUser({ toolCallId: "late", toolName: "question", questions: [] }), /draining|disposed/);
  } finally { release(); await pending; await Promise.all([first, duplicate]); }
});

test("D-X04 dispose forwards cancellation and drains receiver before rejecting late answer", async () => {
  let release!: () => void;
  let receivedSignal: AbortSignal | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const channel = createElicitationChannelFromAnswerer({ answer: async request => {
    receivedSignal = request.signal;
    await gate;
    return { type: "answered", answers: { late: "ignored" } };
  } });
  const pending = channel.askUser({ toolCallId: "in-flight", toolName: "question", questions: [] });
  await new Promise<void>(resolve => setImmediate(resolve));
  const closing = channel.dispose?.();
  let settled = false;
  void Promise.resolve(closing).then(() => { settled = true; });
  try {
    assert.equal(receivedSignal?.aborted, true);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(settled, false, "cancellation request is not actual receiver drain");
  } finally { release(); }
  assert.equal((await pending).type, "cancelled");
  await closing;
  await assert.rejects(channel.askUser({ toolCallId: "late", toolName: "question", questions: [] }), /disposed/);
});
