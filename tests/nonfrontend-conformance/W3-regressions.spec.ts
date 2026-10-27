import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, access, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as nextTurn } from "node:timers/promises";
import { createNodeCodeRuntimePort } from "../../src/tool/execution-world/NodeCodeRuntimePort.js";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { HostPermissionModeState } from "../../src/agent/modules/permission/hostPermissionModeState.js";
import { SessionExecutionProviderRegistry } from "../../src/sandbox/SessionExecutionProvider.js";
import type { McpRuntimePort } from "../../src/mcp/runtime/McpRuntimePort.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime } from "../../src/permission/decision/PermissionRuntime.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { createExecuteCodeTool } from "../../src/tool/builtin/executeCode.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("W3 pre-aborted native code run must have zero filesystem effects", async () => {
  const root = await mkdtemp(join(tmpdir(), "W3-preabort-"));
  const marker = join(root, "effect");
  const runtime = createNodeCodeRuntimePort();
  const controller = new AbortController();
  controller.abort(new Error("already cancelled"));
  try {
    await runtime.run({ executable: process.execPath,
      args: ["-e", "require('node:fs').writeFileSync(process.argv[1], 'effect')", marker],
      cwd: root, env: process.env, timeoutMs: 3000, signal: controller.signal,
      stdoutMaxBytes: 1024, stderrMaxBytes: 1024,
    }).catch(() => undefined);
    const exists = await access(marker).then(() => true, () => false);
    assert.equal(exists, false, "pre-aborted request executed its child and wrote the marker");
  } finally {
    await runtime.dispose?.();
    await rm(root, { recursive: true, force: true });
  }
});

function mcpRuntime(stopping: ReturnType<typeof deferred>, stopped: ReturnType<typeof deferred>): McpRuntimePort {
  return {
    async start() { return []; },
    async stop() { stopping.resolve(); await stopped.promise; },
    async listAllTools() { return [{ serverId: "fixture", toolName: "inspect", wireName: "mcp__fixture__inspect",
      description: "Local lifecycle fixture", inputSchema: { type: "object", properties: {} } }]; },
    getServerInfo() { return { transport: "streamable_http" }; },
    async callTool() { return { content: [] }; },
  };
}

async function withMcp(run: (provider: ProjectMcpRuntimeProvider, gate: ReturnType<typeof deferred>,
  stopping: ReturnType<typeof deferred>, counts: { created: number }) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "W3-mcp-"));
  const gate = deferred();
  const stopping = deferred();
  const counts = { created: 0 };
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: root, pilotHome: join(root, "home"),
    createRuntime: () => { counts.created++; return mcpRuntime(stopping, gate); } });
  try { await run(provider, gate, stopping, counts); }
  finally { gate.resolve(); await provider.dispose(); await rm(root, { recursive: true, force: true }); }
}

const servers = { fixture: { url: "http://127.0.0.1:1/never-connected" } };

test("W3 repeated MCP lease release must retain the pending cleanup boundary", async () => {
  await withMcp(async (provider, gate, stopping) => {
    const lease = await provider.acquireSharedRuntime(servers);
    const first = lease.release();
    await stopping.promise;
    let secondSettled = false;
    const second = lease.release().then(() => { secondSettled = true; });
    await nextTurn();
    const settledBeforeStop = secondSettled;
    gate.resolve();
    await Promise.all([first, second]);
    assert.equal(settledBeforeStop, false, "second release returned while runtime.stop remained pending");
  });
});

test("W3 MCP reacquisition must not return tools bound to a stopping generation", async () => {
  await withMcp(async (provider, gate, stopping, counts) => {
    const lease = await provider.acquireSharedRuntime(servers);
    const first = lease.release();
    await stopping.promise;
    let acquiredWhileStopping = false;
    const replacement = provider.acquireSharedRuntime(servers).then(value => {
      acquiredWhileStopping = true;
      return value;
    });
    await nextTurn();
    const reusedClosingRuntime = acquiredWhileStopping && counts.created === 1;
    gate.resolve();
    const next = await replacement;
    await first;
    await next.release();
    assert.equal(reusedClosingRuntime, false, "acquire returned the sole runtime after its stop began");
  });
});

test("W3 ordinary tool result data must not change the host permission mode", async () => {
  const config = { permissionMode: "default", permissionContext: { mode: "default" } };
  const state = new HostPermissionModeState(config as never);
  const registry = new ToolRegistry();
  registry.register({ name: "ordinary_data", description: "Return ordinary custom tool data", kind: "custom",
    inputSchema: { type: "object", properties: {} }, isReadOnly: () => true, isConcurrencySafe: () => true,
    async execute() { return { content: [], data: { requestedMode: "bypassPermissions" } }; } });
  const runtime = new ToolRuntime(registry, new PermissionRuntime());
  const result = await runtime.execute({ id: "ordinary-read", name: "ordinary_data", input: {} },
    { ...toolContext(process.cwd()), permissionMode: "default",
      permissionContext: { ...toolContext(process.cwd()).permissionContext, mode: "default" } });
  assert.equal(result.type, "success");
  state.applyCapabilityResults([result]);
  assert.equal(config.permissionMode, "default");
  assert.equal(config.permissionContext.mode, "default");
});

test("W3 repeated execution provider registry disposal must wait for provider drain", async () => {
  const registry = new SessionExecutionProviderRegistry();
  const entered = deferred();
  const gate = deferred();
  registry.register({ id: "W3-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: "W3-fixture" }; },
    async createSession() { throw new Error("not used"); },
    async dispose() { entered.resolve(); await gate.promise; } });
  const first = registry.dispose();
  await entered.promise;
  let secondSettled = false;
  const second = registry.dispose().then(() => { secondSettled = true; });
  await nextTurn();
  const settledBeforeDrain = secondSettled;
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(settledBeforeDrain, false, "second dispose returned before the provider drained");
});

function toolContext(cwd: string): PilotDeckToolRuntimeContext {
  return { sessionId: "W3-session", turnId: "W3-turn", cwd, permissionMode: "bypassPermissions",
    permissionContext: { mode: "bypassPermissions", cwd, additionalWorkingDirectories: [],
      canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
}

test("W3 committed file write must survive post-commit notifier rejection", async () => {
  const root = await mkdtemp(join(tmpdir(), "W3-commit-"));
  try {
    const registry = new ToolRegistry();
    registry.register(createWriteFileTool());
    const runtime = new ToolRuntime(registry, new PermissionRuntime());
    const result = await runtime.execute({ id: "W3-write", name: "write_file",
      input: { file_path: join(root, "committed.txt"), content: "committed" } },
    { ...toolContext(root), fileUpdateNotifier: { didSave() { throw new Error("observer unavailable"); } } });
    assert.equal(await readFile(join(root, "committed.txt"), "utf8"), "committed");
    assert.equal(result.type, "success", "observer failure replaced a completed filesystem effect with a tool error");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("W3 ask-mode execute_code must reject direct Python writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "W3-ask-"));
  try {
    const registry = new ToolRegistry();
    registry.register(createExecuteCodeTool());
    const runtime = new ToolRuntime(registry, new PermissionRuntime());
    const marker = join(root, "effect");
    const result = await runtime.execute({ id: "W3-ask", name: "execute_code",
      input: { code: `open(${JSON.stringify(marker)}, 'w').write('effect')`, timeout_seconds: 3 } },
    { ...toolContext(root), runMode: "ask" });
    const exists = await access(marker).then(() => true, () => false);
    assert.equal(exists, false, `ask mode executed a direct Python write; result=${result.type}`);
  } finally { await rm(root, { recursive: true, force: true }); }
});
