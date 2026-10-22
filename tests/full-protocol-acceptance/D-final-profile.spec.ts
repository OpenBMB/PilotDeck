import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import type { PilotDeckToolDefinition } from "../../src/tool/protocol/types.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";
import { SessionMcpRuntimeBundle } from "../../src/cli/SessionMcpRuntimeBundle.js";
import { GatewaySessionResourceLeaseBundle } from "../../src/cli/GatewaySessionResourceLeaseBundle.js";
import { SessionMcpRuntimeRegistry } from "../../src/mcp/runtime/SessionMcpRuntimeRegistry.js";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";

test("D-C06 registry clone retains executable deferred definitions, aliases and independent visibility", async () => {
  const original = new ToolRegistry();
  const definition: PilotDeckToolDefinition = { name: "deferred", aliases: ["d"], description: "D deferred", kind: "custom",
    inputSchema: { type: "object", properties: {} }, isReadOnly: () => true, isConcurrencySafe: () => true,
    execute: async () => ({ content: [] }) };
  const registration = original.register(definition);
  assert.equal(original.hide("d"), true);
  assert.equal(original.has("d"), true);
  assert.deepEqual(original.toCanonicalSchemas(), []);
  const copy = original.clone();
  assert.equal(copy.get("d"), definition);
  assert.deepEqual(copy.listAll(), [definition]);
  assert.deepEqual(copy.list(), []);
  assert.equal(copy.isHidden("d"), true);
  assert.equal(copy.reveal("d"), true);
  assert.deepEqual(copy.toCanonicalSchemas().map(row => row.name), ["deferred"]);
  assert.deepEqual(original.list(), []);
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: "/unused-D-clone", pilotHome: "/unused-D-clone" });
  const resources = new GatewaySessionResourceLeaseBundle();
  const perSessionRuntimes = new SessionMcpRuntimeRegistry();
  const composed = await new SessionMcpRuntimeBundle({ sessionKey: "D-clone", baseTools: original, mcpProvider: provider,
    mcpServers: {}, resources, perSessionRuntimes, maxPerSessionInstances: 1 }).compose();
  assert.equal(composed.get("d"), definition);
  assert.equal(composed.isHidden("d"), true);
  assert.deepEqual(composed.list(), []);
  composed.dispose();
  await resources.release();
  await provider.dispose();
  await perSessionRuntimes.dispose();
  copy.markUnavailable({ toolName: "missing", code: "unavailable", reason: "D unavailable" }, ["m"]);
  assert.equal(copy.getUnavailable("m")?.toolName, "missing");
  assert.deepEqual(copy.listUnavailableEntries()[0]?.aliases, ["m"]);
  const diagnostics = copy.listUnavailableEntries();
  diagnostics[0]!.aliases.push("not-owned");
  assert.deepEqual(copy.listUnavailableEntries()[0]?.aliases, ["m"]);
  copy.dispose();
  assert.equal(registration.active, true);
  assert.equal(original.get("d"), definition);
  assert.throws(() => copy.clone(), /disposed/);
  original.dispose();
});

test("D-X09 session-bound native LSP maps guest locations and rejects foreign workspace before prepare", async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pd-D-bound-lsp-")));
  const source = join(root, "source.ts");
  const pidFile = join(root, "pids");
  await writeFile(source, "const value = 1;\n");
  const service = new LspService();
  const provider = createNodeStdioLspProvider({ id: "D-bound", command: process.execPath,
    args: [fileURLToPath(new URL("./D-lsp-server.mjs", import.meta.url)), pidFile, "normal"],
    extensionToLanguage: { ".ts": "typescript" }, requestTimeoutMs: 1000, shutdownTimeoutMs: 50 });
  service.registerProvider(provider);
  let prepared = 0;
  const fs = { ...createNodeFsPort(), realpath: (path: string) => realpath(path) };
  const bound = service.bindSession({ workspaceRoot: root, fs, prepareSubprocess: async request => { prepared++; return request; } });
  t.after(async () => { await bound.dispose(); await service.dispose(); await rm(root, { recursive: true, force: true }); });
  const request = { workspaceRoot: root, filePath: source, operation: "goToDefinition" as const, position: { line: 0, character: 6 } };
  const result = await bound.query(request);
  assert.equal(result.kind, "locations");
  if (result.kind === "locations") {
    assert.equal(result.locations[0]?.uri, pathToFileURL(source).href);
    assert.equal(result.resolvedWorkspaceUri, pathToFileURL(root).href);
  }
  const wire = (await readFile(pidFile + ".wire", "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.equal(wire.find(row => row.method === "textDocument/definition").params.textDocument.uri, "file:///workspace/source.ts");
  await assert.rejects(bound.query({ ...request, workspaceRoot: join(root, "foreign"), filePath: "source.ts" }), { code: "LSP_WORKSPACE_REQUIRED" });
  assert.equal(prepared, 1);
  await bound.dispose();
  for (const pid of (await readFile(pidFile, "utf8")).trim().split("\n").map(Number)) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  await assert.rejects(bound.query(request), { code: "LSP_DISPOSED" });
});

test("D-C04 LSP service preserves independent provider cleanup errors and coalesces disposal", async () => {
  const service = new LspService();
  const errors = [new Error("D cleanup one"), new Error("D cleanup two")];
  const releases = [0, 0];
  for (let index = 0; index < errors.length; index++) service.registerProvider({ id: `D-cleanup-${index}`,
    extensionToLanguage: { [`.d${index}`]: "D" }, query: async () => ({ kind: "hover", hover: { contents: "D" } }),
    dispose: async () => { releases[index]++; throw errors[index]; } });
  const closing = service.dispose();
  assert.equal(service.dispose(), closing);
  await assert.rejects(closing, error => error instanceof AggregateError && errors.every(item => error.errors.includes(item)));
  await assert.rejects(service.dispose(), AggregateError);
  assert.deepEqual(releases, [1, 1]);
  await assert.rejects(service.query({ operation: "hover", workspaceRoot: "/workspace", filePath: "a.d0", position: { line: 0, character: 0 } }), { code: "LSP_DISPOSED" });
});
