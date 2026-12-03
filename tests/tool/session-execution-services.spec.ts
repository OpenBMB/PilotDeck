import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSessionMcpRuntime } from "../../src/sandbox/SessionExecutionServices.js";
import type { SessionExecutionHandle } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";
import { createBuiltinRegistry } from "../../src/tool/registry/createBuiltinRegistry.js";
import { createSessionExecutionTools } from "../../src/sandbox/SessionExecutionTools.js";
import { createMcpToolDefinitionsFromRuntime } from "../../src/mcp/runtime/PluginToToolBridge.js";
import { createMcpToolCatalogRefresher } from "../../src/mcp/runtime/McpToolRegistryBinding.js";
import { createNodeStdioLspProvider } from "../../src/lsp/index.js";

const server = fileURLToPath(new URL("./fixtures/session-protocol-server.cjs", import.meta.url));

test("stdio MCP reconnects with session env and refreshed catalog retains deny policy", async () => {
  const home = await mkdtemp(join(tmpdir(), "pd-session-services-"));
  let preparations = 0;
  const handle = {
    hostWorkspaceRoot: home,
    toolPolicy: { deny: ["mcp__fixture__blocked"] },
    async prepareSubprocess(request: Parameters<NonNullable<SessionExecutionHandle["prepareSubprocess"]>>[0]) {
      preparations++;
      return { ...request, env: { SESSION_NAME: "synthetic-session", PATH: process.env.PATH } };
    },
    world: { fs: createNodeFsPort(), subprocess: {}, codeRuntime: {}, executionTransport: {}, executionWorkspace: {} },
  } as unknown as SessionExecutionHandle;
  const runtime = createSessionMcpRuntime(handle, [
    { id: "fixture", transport: "stdio", command: process.execPath, args: [server, "mcp"] },
  ]);
  try {
    assert.equal((await runtime.start())[0].status, "ready");
    const source = createBuiltinRegistry();
    for (const tool of await createMcpToolDefinitionsFromRuntime(runtime)) source.register(tool);
    const registry = createSessionExecutionTools(source, handle, [], ["mcp__fixture__session", "mcp__fixture__blocked"]);
    const refresher = createMcpToolCatalogRefresher([runtime],
      tool => !handle.toolPolicy!.deny!.includes(tool.name));
    await refresher.refresh(registry);
    assert.equal(registry.has("mcp__fixture__blocked"), false);
    assert.equal(registry.has("mcp__fixture__session"), true);
    const response = await runtime.getClient("fixture")!.callTool("session", {});
    assert.match(JSON.stringify(response), /synthetic-session/);
    await runtime.getClient("fixture")!.close();
    await runtime.getClient("fixture")!.start();
    assert.equal(preparations, 2);
    await refresher.refresh(registry);
    assert.equal(registry.has("mcp__fixture__blocked"), false);
    refresher.dispose();
  } finally { await runtime.stop(); await rm(home, { recursive: true, force: true }); }
});

test("closing a stdio transport during preparation never spawns a service", async () => {
  let ready!: () => void;
  const gate = new Promise<void>(resolve => { ready = resolve; });
  const handle = {
    hostWorkspaceRoot: "/tmp",
    async prepareSubprocess() {
      await gate;
      throw new Error("preparation cancelled");
    },
  } as unknown as SessionExecutionHandle;
  const runtime = createSessionMcpRuntime(handle, [{ id: "fixture", transport: "stdio", command: "unused" }]);
  const starting = runtime.start();
  const stopping = runtime.stop();
  ready();
  await starting;
  await stopping;
  assert.equal((await runtime.listAllTools()).length, 0);
});

test("LSP queries support the four operations and reject new work after disposal", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-lsp-"));
  await writeFile(join(root, "source.ts"), "const value = 1;");
  const provider = createNodeStdioLspProvider({
    id: "fixture", command: process.execPath, args: [server, "lsp"], extensionToLanguage: { ".ts": "typescript" },
  });
  try {
    for (const operation of ["goToDefinition", "findReferences", "goToImplementation", "hover"] as const) {
      const result = await provider.query({ operation, filePath: "source.ts", workspaceRoot: root,
        position: { line: 0, character: 0 }, languageId: "typescript" });
      assert.equal(result.kind, operation === "hover" ? "hover" : "locations");
    }
    await provider.dispose?.();
    await assert.rejects(provider.query({ operation: "hover", filePath: "source.ts", workspaceRoot: root,
      position: { line: 0, character: 0 }, languageId: "typescript" }), /disposed/);
  } finally { await provider.dispose?.(); await rm(root, { recursive: true, force: true }); }
});
