import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";

const server = String.raw`
let buffer = Buffer.alloc(0);
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const split = buffer.indexOf('\r\n\r\n');
    if (split < 0) return;
    const size = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString('ascii'))[1]);
    const start = split + 4;
    if (buffer.length < start + size) return;
    const message = JSON.parse(buffer.subarray(start, start + size).toString('utf8'));
    buffer = buffer.subarray(start + size);
    if (message.method === 'exit') process.exit(0);
    if (message.id === undefined) continue;
    const result = message.method === 'initialize' ? { capabilities: { hoverProvider: true } }
      : message.method === 'textDocument/hover' ? { contents: 'original value' } : null;
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
    process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n');
    process.stdout.write(body);
  }
});`;
const scope = { projectId: "W3-project", sessionId: "W3-session", actorId: "W3-actor" };

async function fixture(capacity = 32, stalled = false) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "W3-lsp-entity-")));
  await writeFile(join(root, "source.ts"), "const value = 1;\n");
  const store = new RuntimeEntityStore(capacity);
  const project = new RuntimeObservation({ ...scope, sessionId: "$project" }, store);
  const observation = new RuntimeObservation({ ...scope, turnId: "original-turn", logicalCallId: "original-call", operationId: "original-tool-operation" }, store);
  const children: ReturnType<typeof spawn>[] = [];
  const service = project.run(() => {
    const service = new LspService();
    service.registerProvider(createNodeStdioLspProvider({ id: "original-provider", command: process.execPath,
      args: ["-e", stalled ? "process.stdin.resume()" : server], extensionToLanguage: { ".ts": "typescript" },
      requestTimeoutMs: stalled ? 40 : 1000, shutdownTimeoutMs: 40,
      spawn: ((...args: Parameters<typeof spawn>) => { const child = spawn(...args); children.push(child); return child; }) as typeof spawn }));
    return service;
  });
  const bound = observation.run(() => service.bindSession({ workspaceRoot: root,
    fs: { ...createNodeFsPort(), realpath: path => realpath(path) }, prepareSubprocess: async request => request }));
  const request = { operation: "hover" as const, workspaceRoot: root, filePath: "source.ts", position: { line: 0, character: 0 } };
  return { root, store, observation, service, bound, request, children,
    close: async () => { await bound.dispose(); await service.dispose(); await rm(root, { recursive: true, force: true }); } };
}

test("W3 original session-bound LSP facts reach authorized paged query with unchanged identity and no redispatch", async () => {
  const f = await fixture();
  try {
    const result = await f.observation.run(() => f.bound.query(f.request));
    assert.deepEqual(result, { kind: "hover", hover: { contents: "original value" } });
    const original = f.store.query({ ...scope, entityType: "lsp.query" }).records;
    assert.equal(original.length, 2);
    assert.deepEqual(original.map(record => (record.data.entityChange as unknown as EntityChange).phase), ["started", "confirmed"]);
    const operationId = original[0]!.correlation.operationId!;
    const entity = (original[0]!.data.entityChange as unknown as EntityChange).entity;
    assert.equal(entity.id, operationId);
    assert.equal(entity.owner, "NodeStdioLspProvider");
    assert.equal(entity.scope, scope.sessionId);
    assert.equal(original[1]!.correlation.operationId, operationId);
    assert.equal(original[1]!.correlation.parentOperationId, original[0]!.correlation.parentOperationId);
    assert.equal((original[1]!.data.entityChange as unknown as EntityChange).entity.id, entity.id);
    for (const record of original) {
      assert.equal(record.correlation.projectId, scope.projectId);
      assert.equal(record.correlation.sessionId, scope.sessionId);
      assert.equal(record.correlation.actorId, scope.actorId);
      assert.equal(record.correlation.logicalCallId, "original-call");
      assert.equal(record.correlation.turnId, "original-turn");
      assert.ok(record.correlation.parentOperationId);
      assert.notEqual(record.correlation.parentOperationId, operationId);
    }
    let resolves = 0, authorizations = 0;
    const query = createEntityQuery({ authorize: async input => {
      authorizations++;
      if (input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) throw new Error("forbidden");
      return scope;
    }, resolve: async authorized => { resolves++; return [f.store.source(authorized)]; } });
    const filter = { ...scope, entityType: "lsp.query", entityId: entity.id, operationId, limit: 1 };
    const first = await query(filter);
    assert.equal(first.durability, "memory"); assert.equal(first.completeness, "process_local");
    assert.ok(first.reasons.includes("memory_history_process_local")); assert.ok(first.nextCursor);
    const second = await query({ ...filter, cursor: first.nextCursor });
    assert.equal(second.nextCursor, undefined);
    const projected = [...first.records, ...second.records];
    for (let index = 0; index < original.length; index++) {
      assert.equal(projected[index]!.eventId, original[index]!.eventId);
      assert.equal(projected[index]!.producerId, original[index]!.producerId);
      assert.equal(projected[index]!.producerSequence, original[index]!.producerSequence);
      assert.equal(projected[index]!.correlation.operationId, operationId);
      assert.equal((projected[index]!.data.entityChange as unknown as EntityChange).entity.id, entity.id);
    }
    assert.equal((await query(filter)).records[0]!.eventId, original[0]!.eventId);
    const before = resolves;
    await assert.rejects(query({ ...filter, sessionId: "foreign" }), /forbidden/);
    assert.equal(resolves, before); assert.equal(authorizations, 4);
    assert.equal(f.children.length, 1);
    assert.deepEqual(f.store.query({ ...scope, entityType: "lsp.query" }).records, original);
    assert.notEqual(f.children[0]!.exitCode, null);
  } finally { await f.close(); }
});

test("W3 failed and pre-aborted LSP queries retain original terminal identity without confirmed or repeated dispatch", async () => {
  const f = await fixture(32, true);
  try {
    await assert.rejects(f.observation.run(() => f.bound.query(f.request)), { code: "LSP_TIMEOUT" });
    const cancellation = new Error("original cancellation");
    await assert.rejects(f.observation.run(() => f.bound.query(f.request, AbortSignal.abort(cancellation))), error => error === cancellation);
    const history = f.store.query({ ...scope, entityType: "lsp.query" }).records;
    assert.equal(history.length, 4);
    const operations = new Set(history.map(record => record.correlation.operationId));
    assert.equal(operations.size, 2);
    for (const operationId of operations) {
      const pair = history.filter(record => record.correlation.operationId === operationId);
      assert.deepEqual(pair.map(record => (record.data.entityChange as unknown as EntityChange).phase), ["started", "failed"]);
      assert.equal((pair[0]!.data.entityChange as unknown as EntityChange).entity.id, operationId);
      assert.equal((pair[1]!.data.entityChange as unknown as EntityChange).entity.id, operationId);
    }
    const query = createEntityQuery({ authorize: async () => scope, resolve: async authorized => [f.store.source(authorized)] });
    assert.equal((await query({ ...scope, entityType: "lsp.query" })).records.length, 4);
    assert.equal(f.children.length, 1);
    assert.ok(f.children[0]!.exitCode !== null || f.children[0]!.signalCode !== null);
  } finally { await f.close(); }
});

test("W3 LSP live source reports eviction and cold unavailability without manufacturing historical facts", async () => {
  const f = await fixture(2);
  try {
    await f.observation.run(() => f.bound.query(f.request));
    const query = createEntityQuery({ authorize: async () => scope, resolve: async authorized => [f.store.source(authorized)] });
    const first = await query({ ...scope, entityType: "lsp.query", limit: 1 });
    assert.ok(first.nextCursor);
    await f.observation.run(() => f.bound.query(f.request));
    const lost = await query({ ...scope, entityType: "lsp.query", limit: 1, cursor: first.nextCursor });
    assert.equal(lost.completeness, "incomplete"); assert.equal(lost.records.length, 0);
    assert.ok(lost.reasons.includes("memory_cursor_history_lost"));
    const current = await query({ ...scope, entityType: "lsp.query" });
    assert.equal(current.completeness, "incomplete"); assert.ok(current.reasons.includes("buffer_overflow"));
    const cold = createEntityQuery({ authorize: async () => scope, resolve: async authorized => [new RuntimeEntityStore().source(authorized)] });
    const absent = await cold({ ...scope, entityType: "lsp.query" });
    assert.equal(absent.durability, "memory"); assert.equal(absent.completeness, "unavailable");
    assert.equal(absent.records.length, 0); assert.ok(absent.reasons.includes("entity_history_unavailable"));
    assert.equal(f.children.length, 2);
  } finally { await f.close(); }
});
