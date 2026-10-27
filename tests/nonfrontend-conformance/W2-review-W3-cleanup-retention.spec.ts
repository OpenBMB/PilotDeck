import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { SessionExecutionProviderRegistry } from "../../src/sandbox/SessionExecutionProvider.js";

test("review W3 MCP failed stop must retain its owner rather than permit a fresh generation", async () => {
  const root = await mkdtemp(join(tmpdir(), "W2-review-mcp-"));
  const failure = new Error("original runtime not released");
  let creates = 0;
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: root, pilotHome: join(root, "home"), createRuntime: () => {
    creates++;
    return { start: async () => [], listAllTools: async () => [], getServerInfo: () => undefined,
      callTool: async () => ({ content: [] }), stop: async () => { throw failure; } };
  } });
  try {
    const servers = { fixture: { url: "http://127.0.0.1:1/never-connected" } };
    const lease = await provider.acquireSharedRuntime(servers);
    await assert.rejects(lease.release(), error => error === failure);
    const replacement = await provider.acquireSharedRuntime(servers).then(value => ({ value }), error => ({ error }));
    const createdAfterFailure = creates;
    if ("value" in replacement) await replacement.value.release().catch(() => {});
    assert.equal(createdAfterFailure, 1, "failed stop erased the retained owner and admitted a new runtime");
    assert.ok("error" in replacement && replacement.error === failure);
  } finally { await provider.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); }
});

test("review W3 execution registry failed disposal must retain the original provider ownership", async () => {
  const registry = new SessionExecutionProviderRegistry(), failure = new Error("provider still owns a resource");
  const provider = { id: "fixture", contractVersion: 1 as const, probe: async () => ({ ready: true, providerId: "fixture" }),
    createSession: async () => { throw new Error("unused"); }, dispose: async () => { throw failure; } };
  registry.register(provider);
  const first = registry.dispose();
  await assert.rejects(first, error => error === failure);
  assert.equal(registry.dispose(), first);
  assert.deepEqual(registry.list(), [provider], "failed cleanup cannot establish release or discard original ownership");
});
