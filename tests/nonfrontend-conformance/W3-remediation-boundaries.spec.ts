import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as nextTurn } from "node:timers/promises";
import { HostPermissionModeState } from "../../src/agent/modules/permission/hostPermissionModeState.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../../src/tool/builtin/planMode.js";
import { createExecuteCodeTool } from "../../src/tool/builtin/executeCode.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { PermissionRuntime } from "../../src/permission/decision/PermissionRuntime.js";
import { SessionExecutionProviderRegistry } from "../../src/sandbox/SessionExecutionProvider.js";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { networkFetchBytes } from "../../src/network/fetch.js";
import { getURLMarkdownContent } from "../../src/tool/builtin/web/urlFetcher.js";
import { WebFetchUrlCache } from "../../src/tool/builtin/web/urlContentCache.js";
import type { PilotDeckToolRuntimeContext, PilotDeckToolDefinition } from "../../src/tool/protocol/types.js";

function context(cwd: string): PilotDeckToolRuntimeContext {
  return { sessionId: "w3-r", turnId: "turn", cwd, permissionMode: "bypassPermissions",
    permissionContext: { mode: "bypassPermissions", cwd, additionalWorkingDirectories: [], canPrompt: false,
      bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
}
function runtime(tool: PilotDeckToolDefinition) {
  const registry = new ToolRegistry(); registry.register(tool);
  return new ToolRuntime(registry, new PermissionRuntime());
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("W3 host accepts original builtin plan transition but rejects copied and forged data", async () => {
  const config = { permissionMode: "default", permissionContext: { mode: "default" } };
  const state = new HostPermissionModeState(config as never);
  const output = await createEnterPlanModeTool().execute({}, { ...context(process.cwd()), permissionMode: "default" });
  const result = { type: "success" as const, toolCallId: "enter", toolName: "enter_plan_mode", content: output.content,
    data: output.data, startedAt: "now", completedAt: "now" };
  state.applyCapabilityResults([{ ...result, data: structuredClone(output.data) }]);
  assert.equal(config.permissionMode, "default");
  state.applyCapabilityResults([result]);
  assert.equal(config.permissionMode, "plan");
  state.applyCapabilityResults([{ ...result, data: { requestedMode: "bypassPermissions" } }]);
  assert.equal(config.permissionMode, "plan");
  const exit = await createExitPlanModeTool().execute({ plan_file_path: "plan.md" }, {
    ...context(process.cwd()), permissionMode: "plan",
    planDirectory: { path: "/plans", resolve: () => "/plans/plan.md", read: () => "# Plan\nImplement." } as never,
    elicitation: { askUser: async () => ({ type: "answered", answers: { action: "execute_plan" } }) } as never,
  });
  state.applyCapabilityResults([{ ...result, toolName: "exit_plan_mode", data: exit.data }]);
  assert.equal(config.permissionMode, "default");
  assert.equal(config.permissionContext.mode, "default");
  state.applyCapabilityResults([result]);
  assert.equal(config.permissionMode, "default", "a consumed enter result cannot re-enter plan mode");
});

test("W3 ask blocks arbitrary Python before validation or runtime acquisition", async () => {
  let dispatched = 0;
  const tool = createExecuteCodeTool({ codeRuntime: {
    resolveExecutable: async () => { dispatched++; return process.execPath; },
    run: async () => { dispatched++; throw new Error("must not dispatch"); },
  } });
  const result = await runtime(tool).execute({ id: "ask", name: tool.name, input: { code: "print(1)" } },
    { ...context(process.cwd()), runMode: "ask" });
  assert.equal(result.type, "error");
  assert.match(result.content.map(value => value.type === "text" ? value.text : "").join(""), /ASK_MODE_VIOLATION/);
  assert.equal(dispatched, 0);
});

test("W3 repeated registry dispose shares rejection and refuses new registrations while draining", async () => {
  const registry = new SessionExecutionProviderRegistry();
  const gate = deferred(), entered = deferred(), failure = new Error("drain failed");
  let disposals = 0;
  const provider = { id: "fixture", contractVersion: 1 as const,
    probe: async () => ({ ready: true, providerId: "fixture" }), createSession: async () => { throw new Error("unused"); },
    dispose: async () => { disposals++; entered.resolve(); await gate.promise; throw failure; } };
  registry.register(provider);
  const first = registry.dispose(); await entered.promise;
  const second = registry.dispose(); assert.equal(first, second);
  assert.throws(() => registry.register({ ...provider, id: "late" }), /draining/);
  const settled = Promise.allSettled([first, second]); gate.resolve();
  for (const value of await settled) { assert.equal(value.status, "rejected"); if (value.status === "rejected") assert.equal(value.reason, failure); }
  assert.equal(disposals, 1);
  await assert.rejects(registry.dispose(), error => error === failure);
});

test("W3 repeated MCP release shares failed stop and replacement waits for its generation", async () => {
  const root = await mkdtemp(join(tmpdir(), "w3-mcp-release-"));
  const gate = deferred(), entered = deferred(), failure = new Error("stop failed");
  let stops = 0, starts = 0;
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: root, pilotHome: join(root, "home"), createRuntime: () => ({
    start: async () => { starts++; return []; }, listAllTools: async () => [], getServerInfo: () => undefined,
    callTool: async () => ({ content: [] }), stop: async () => { stops++; entered.resolve(); await gate.promise; throw failure; },
  }) });
  try {
    const lease = await provider.acquireSharedRuntime({ fixture: { url: "http://127.0.0.1:1" } });
    const first = lease.release(); await entered.promise;
    const second = lease.release(); assert.equal(first, second);
    let replaced = false;
    const replacement = provider.acquireSharedRuntime({ fixture: { url: "http://127.0.0.1:1" } }).finally(() => { replaced = true; });
    const all = Promise.allSettled([first, second, replacement]);
    await nextTurn(); assert.equal(replaced, false); gate.resolve();
    for (const value of await all) { assert.equal(value.status, "rejected"); if (value.status === "rejected") assert.equal(value.reason, failure); }
    assert.equal(starts, 1); assert.equal(stops, 1);
  } finally {
    gate.resolve();
    await assert.rejects(provider.dispose(), error => error === failure);
    await rm(root, { recursive: true, force: true });
  }
});

test("W3 notifier failures preserve bytes and diagnostics while required history failure remains an error", async () => {
  const root = await mkdtemp(join(tmpdir(), "w3-notifier-"));
  try {
    const tool = createWriteFileTool(), events: string[] = [];
    const registry = new ToolRegistry(); registry.register(tool);
    const execute = new ToolRuntime(registry, new PermissionRuntime(), undefined,
      event => { if (event.type === "warning") events.push(event.code); });
    let changes = 0, saves = 0;
    const success = await execute.execute({ id: "save", name: "write_file", input: { file_path: "saved.txt", content: "saved" } }, {
      ...context(root), fileUpdateNotifier: {
        didChange: () => { changes++; throw new Error("change failed"); },
        didSave: async () => { saves++; throw new Error("save failed"); },
      },
    });
    assert.equal(success.type, "success"); assert.equal(await readFile(join(root, "saved.txt"), "utf8"), "saved");
    assert.equal(changes, 1); assert.equal(saves, 1); assert.deepEqual(events, ["file_update_notifier_failed", "file_update_notifier_failed"]);
    const failed = await execute.execute({ id: "history", name: "write_file", input: { file_path: "history.txt", content: "committed" } }, {
      ...context(root), fileHistory: { trackEdit: async () => {}, markEditCommitted: async () => { throw new Error("history required"); } },
    });
    assert.equal(failed.type, "error"); assert.equal(await readFile(join(root, "history.txt"), "utf8"), "committed");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("W3 bytes fetch keeps deadline and parent abort through real partial HTTP bodies without redispatch", async () => {
  let requests = 0;
  const server = createServer((_req, res) => { requests++; res.writeHead(200); res.write("partial"); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/body`;
  try {
    await assert.rejects(networkFetchBytes(url, {}, { timeoutMs: 50, retry: { maxRetries: 2, baseDelayMs: 1 } }), { code: "network_timeout" });
    assert.equal(requests, 1);
    const controller = new AbortController();
    server.once("request", () => setImmediate(() => controller.abort()));
    await assert.rejects(networkFetchBytes(url, {}, { signal: controller.signal, timeoutMs: 1000 }), { code: "network_abort" });
    assert.equal(requests, 2);
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test("W3 URL success remains cached and cancellation refuses cached success", async () => {
  const cache = new WebFetchUrlCache(), parent = new AbortController(); let calls = 0;
  const options = { cache, fetchHook: async () => { calls++; return { status: 200, statusText: "OK", headers: { "content-type": "text/plain" },
    arrayBuffer: async () => new TextEncoder().encode("content").buffer }; } };
  const first = await getURLMarkdownContent("https://fixture.invalid/ok", parent.signal, options);
  const second = await getURLMarkdownContent("https://fixture.invalid/ok", parent.signal, options);
  assert.ok("fromCache" in first && !first.fromCache); assert.ok("fromCache" in second && second.fromCache); assert.equal(calls, 1);
  parent.abort(); await assert.rejects(getURLMarkdownContent("https://fixture.invalid/ok", parent.signal, options));
  assert.equal(calls, 1);
});
