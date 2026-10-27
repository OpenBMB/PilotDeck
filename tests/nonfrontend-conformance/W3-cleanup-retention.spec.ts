import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { SessionExecutionProviderRegistry } from "../../src/sandbox/SessionExecutionProvider.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";

test("W3 MCP failed retired owner blocks reacquire while global disposal releases healthy owners and shares failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "W3-retain-mcp-"));
  const failure = new Error("failed owner remains");
  const creates: string[] = [], stops: string[] = [];
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: root, pilotHome: join(root, "home"), createRuntime: servers => {
    const id = servers[0].id; creates.push(id);
    return { start: async () => [], listAllTools: async () => [], getServerInfo: () => undefined,
      callTool: async () => ({ content: [] }), stop: async () => { stops.push(id); if (id === "failed") throw failure; } };
  } });
  try {
    const failed = await provider.acquireSharedRuntime({ failed: { url: "http://127.0.0.1:1" } });
    const healthy = await provider.acquireSharedRuntime({ healthy: { url: "http://127.0.0.1:2" } });
    await assert.rejects(failed.release(), error => error === failure);
    for (let attempt = 0; attempt < 2; attempt++) {
      await assert.rejects(provider.acquireSharedRuntime({ failed: { url: "http://127.0.0.1:1" } }), error => error === failure);
    }
    const disposal = provider.dispose();
    assert.equal(provider.dispose(), disposal);
    await assert.rejects(disposal, error => error === failure);
    assert.equal(provider.state, "draining");
    await assert.rejects(provider.dispose(), error => error === failure);
    await assert.rejects(provider.acquireSharedRuntime({ new: { url: "http://127.0.0.1:3" } }), /draining/);
    await healthy.release();
    assert.deepEqual(creates, ["failed", "healthy"]);
    assert.deepEqual(stops, ["failed", "healthy"]);
  } finally { await provider.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); }
});

test("W3 registry retains only failed owners while draining and never retries their cleanup", async () => {
  const registry = new SessionExecutionProviderRegistry();
  const firstFailure = new Error("async failed"), secondFailure = new Error("sync failed");
  const calls: string[] = [];
  const provider = (id: string, dispose: () => Promise<void>) => ({ id, contractVersion: 1 as const,
    probe: async () => ({ ready: true, providerId: id }), createSession: async () => { throw new Error("unused"); }, dispose });
  const asyncFailed = provider("async", async () => { calls.push("async"); throw firstFailure; });
  const syncFailed = provider("sync", () => { calls.push("sync"); throw secondFailure; });
  const healthy = provider("healthy", async () => { calls.push("healthy"); });
  registry.register(asyncFailed); registry.register(healthy); registry.register(syncFailed);
  const disposal = registry.dispose();
  assert.equal(registry.dispose(), disposal);
  let original: AggregateError | undefined;
  await assert.rejects(disposal, error => {
    assert.ok(error instanceof AggregateError); original = error;
    assert.deepEqual(error.errors, [firstFailure, secondFailure]); return true;
  });
  assert.deepEqual(registry.list(), [asyncFailed, syncFailed]);
  assert.throws(() => registry.get("async"), /draining/);
  assert.throws(() => registry.register(healthy), /draining/);
  await assert.rejects(registry.dispose(), error => error === original);
  assert.deepEqual(calls, ["async", "healthy", "sync"]);
});

test("W3 LSP failed release retains binding ownership and global disposal shares failure while draining healthy providers", async () => {
  const service = new LspService(), failure = new Error("LSP cleanup failed");
  const calls: string[] = [];
  const provider = (id: string, extension: string, dispose: () => void) => ({ id,
    extensionToLanguage: { [extension]: id }, query: async () => ({ kind: "hover" as const, hover: null }), dispose });
  const failed = provider("failed", ".ts", () => { calls.push("failed"); throw failure; });
  const release = service.registerProvider(failed);
  service.registerProvider(provider("healthy", ".js", () => { calls.push("healthy"); }));
  const releasing = release();
  assert.equal(release(), releasing);
  await assert.rejects(releasing, error => error === failure);
  assert.throws(() => service.registerProvider({ ...failed, id: "replacement" }), /conflicts/);
  await assert.rejects(service.query({ operation: "hover", workspaceRoot: "/workspace", filePath: "a.ts", position: { line: 0, character: 0 } }), /disposing/);
  const disposal = service.dispose();
  assert.equal(service.dispose(), disposal);
  await assert.rejects(disposal, error => error === failure);
  await assert.rejects(service.dispose(), error => error === failure);
  assert.deepEqual(calls, ["failed", "healthy"]);
});

test("W3 LSP synchronous cleanup failure does not skip independent providers or retry cleanup", async () => {
  const service = new LspService(), first = new Error("first"), last = new Error("last");
  const calls: string[] = [];
  for (const [id, failure] of [["first", first], ["healthy", undefined], ["last", last]] as const) {
    service.registerProvider({ id, extensionToLanguage: { [`.${id}`]: id },
      query: async () => ({ kind: "hover", hover: null }), dispose: () => { calls.push(id); if (failure) throw failure; } });
  }
  let original: unknown;
  await assert.rejects(service.dispose(), error => {
    original = error; assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [first, last]); return true;
  });
  await assert.rejects(service.dispose(), error => error === original);
  assert.deepEqual(calls, ["first", "healthy", "last"]);
});
