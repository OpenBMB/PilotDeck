import assert from "node:assert/strict";
import test from "node:test";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import type { FsPort } from "../../src/tool/execution-world/FsPort.js";
import { createKnowledgeAgentTools } from "../../src/composition/knowledgeAgentTools.js";
import type { ExternalModuleBinding } from "../../src/composition/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const request = { workspaceRoot: process.cwd(), filePath: "index.ts", operation: "hover" as const,
  position: { line: 0, character: 0 } };
function provider(id = "language") {
  return { id, extensionToLanguage: { ".ts": "typescript" }, query: async () => ({ kind: "hover" as const, hover: null }) };
}
const fs = { stat: async (path: string) => ({ kind: path === process.cwd() ? "directory" : "file", size: 5 }),
  realpath: async (path: string) => path, readFile: async () => "local" } as unknown as FsPort;

test("W3 original LSP registration holds replacement keys until pending preparation drains", async () => {
  const entered = deferred(), proceed = deferred(), service = new LspService();
  let spawns = 0;
  const original = createNodeStdioLspProvider({ ...provider(), command: process.execPath,
    sessionExecution: { workspaceRoot: process.cwd(), fs,
      prepareSubprocess: async command => { entered.resolve(); await proceed.promise; return command; } },
    spawn: ((...args: Parameters<typeof spawn>) => { spawns++; return spawn(...args); }) as typeof spawn });
  const release = service.registerProvider(original);
  const querying = service.query(request);
  const rejected = assert.rejects(querying, { code: "LSP_DISPOSED" });
  try {
    await entered.promise;
    const retiring = release();
    assert.equal(release(), retiring);
    assert.throws(() => service.registerProvider(provider()), /conflicts/);
    await assert.rejects(service.query(request), /disposing/);
    assert.throws(() => service.bindSession({ workspaceRoot: process.cwd(), fs, prepareSubprocess: async command => command }), /disposing/);
    let done = false; void retiring.then(() => { done = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(done, false);
    proceed.resolve(); await retiring; await rejected;
    const replacementRelease = service.registerProvider(provider());
    await release();
    assert.deepEqual(await service.query(request), { kind: "hover", hover: null });
    await replacementRelease();
    await assert.rejects(service.query(request), { code: "LSP_UNAVAILABLE" });
    assert.equal(spawns, 0);
  } finally { proceed.resolve(); await rejected; await service.dispose(); }
});

test("W3 original LSP registration awaits active child close before replacement and never reuses stale bindings", async () => {
  const service = new LspService(), started = deferred();
  let child: ChildProcess | undefined;
  const original = createNodeStdioLspProvider({ ...provider(), command: process.execPath,
    args: ["-e", "process.stdin.resume()"], requestTimeoutMs: 2000, shutdownTimeoutMs: 20,
    sessionExecution: { workspaceRoot: process.cwd(), fs, prepareSubprocess: async command => command },
    spawn: ((...args: Parameters<typeof spawn>) => {
      const process = spawn(...args); child = process; process.once("spawn", started.resolve); return process;
    }) as typeof spawn });
  const release = service.registerProvider(original);
  const query = service.query(request);
  const rejected = assert.rejects(query);
  try {
    await started.promise;
    const retiring = release();
    assert.throws(() => service.registerProvider(provider()), /conflicts/);
    await retiring; await rejected;
    assert.ok(child && (child.exitCode !== null || child.signalCode !== null), "original native child has exited");
    const replacementRelease = service.registerProvider(provider());
    await release();
    assert.deepEqual(await service.query(request), { kind: "hover", hover: null });
    await replacementRelease();
    await assert.rejects(service.query(request), { code: "LSP_UNAVAILABLE" });
  } finally { await service.dispose(); await rejected; }
});

test("W3 invalid LSP registration publishes no binding and missing session binding fails explicitly", async () => {
  const service = new LspService();
  try {
    assert.throws(() => service.registerProvider({ ...provider(), query: undefined } as never), /invalid Port/);
    await assert.rejects(service.query(request), { code: "LSP_UNAVAILABLE" });
    const release = service.registerProvider(provider());
    assert.throws(() => service.bindSession({ workspaceRoot: process.cwd(), fs, prepareSubprocess: async command => command }), /cannot bind/);
    await release();
    assert.throws(() => service.registerProvider({ ...provider(), extensionToLanguage: {} }), /no extensions/);
    await assert.rejects(service.query(request), { code: "LSP_UNAVAILABLE" });
  } finally { await service.dispose(); }
});

test("W3 knowledge reconstruction filters updated capabilities without inheriting management privileges", async t => {
  let reads = 0;
  let operations = { query: { method: "POST", path: "/api/km/v1/query" },
    delete_document: { method: "DELETE", path: "/api/km/v1/documents/{document_id}" } } as Record<string, unknown>;
  const server = createServer((_req, res) => {
    reads++; res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ api_protocol: "knowledge-core/v1", modules: {}, operations }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const binding: ExternalModuleBinding = { enabled: true, manifestPath: "/manifest", callPath: "/call",
    contract: "knowledge-core/v1", transport: "rest-http-v1", implementationId: "knowledge-core",
    methods: ["query", "delete_document"], endpoint: `http://127.0.0.1:${(server.address() as { port: number }).port}` };
  const original = await createKnowledgeAgentTools({ ...binding, agentMethods: binding.methods });
  assert.deepEqual(original.map(tool => tool.name), ["knowledge_query", "knowledge_delete_document"]);
  const beforeDisable = reads;
  assert.deepEqual(await createKnowledgeAgentTools({ ...binding, agentMethods: [] }), []);
  assert.equal(reads, beforeDisable);
  assert.deepEqual((await createKnowledgeAgentTools(binding)).map(tool => tool.name), ["knowledge_query"]);
  assert.deepEqual((await createKnowledgeAgentTools({ ...binding, agentMethods: binding.methods, readOnly: true }))
    .map(tool => tool.name), ["knowledge_query"]);
  operations = { query: operations.query };
  assert.deepEqual((await createKnowledgeAgentTools({ ...binding, agentMethods: binding.methods })).map(tool => tool.name), ["knowledge_query"]);
  operations = {};
  assert.deepEqual(await createKnowledgeAgentTools(binding), []);
  assert.deepEqual(original.map(tool => tool.name), ["knowledge_query", "knowledge_delete_document"], "local construction cannot revoke captured production registrations");
});
