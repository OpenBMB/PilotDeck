import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { createGatewayAsyncTranscriptStorageAdapter } from "../../src/gateway/storage/AsyncTranscriptStorageAdapter.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

const input = { projectRoot: resolve("project"), pilotHome: resolve("pilot-home") };
function fixture(options: { readFailure?: unknown; closeFailure?: unknown } = {}) {
  const created: string[] = []; const disposed: string[] = []; const reads: string[] = [];
  const ids = ["ordinary-first", "always-on-discovery:internal", "always-on-workspace-internal", "always-on-report:internal", "ordinary-last"];
  const adapter = createGatewayAsyncTranscriptStorageAdapter({
    store: { append() { assert.fail("listing cannot append"); }, async list() { return ids.map((sessionId, index) => ({ sessionId, lastModified: 10 - index })); },
      async read(key) { reads.push(key.sessionId); if (options.readFailure !== undefined && key.sessionId === ids[0]) throw options.readFailure;
        return { entries: [{ type: "session_metadata", sessionId: key.sessionId, id: "original", sequence: 1, createdAt: "2026-10-23T00:00:00.000Z", metadata: { title: key.sessionId } } as any], diagnostics: [] }; },
    },
    createSessionStorage(value) { created.push(value.sessionId); const root = resolve("layout", value.sessionId);
      return { transcriptPath: resolve(root, "session.jsonl"), subagentTranscriptPath: () => resolve(root, "subagent.jsonl"),
        async dispose() { disposed.push(value.sessionId); if (options.closeFailure !== undefined && value.sessionId === ids[0]) throw options.closeFailure; },
      } as any; },
  });
  return { adapter, created, disposed, reads, ids };
}

test("Async host list excludes internal sessions before read and pagination and releases temporary storage", async () => {
  const f = fixture(); const result = await f.adapter.listSessions!({ ...input, offset: 1, limit: 1 });
  assert.deepEqual(result.map(item => item.sessionId), ["ordinary-last"]);
  assert.deepEqual(f.reads, ["ordinary-first", "ordinary-last"]); assert.deepEqual(f.created, f.reads); assert.deepEqual(f.disposed, f.reads);
});

test("Async host includeInternal and unlimited listing retain index order and release all temporary storage", async () => {
  const f = fixture(); const result = await f.adapter.listSessions!({ ...input, includeInternal: true, limit: 0 });
  assert.deepEqual(result.map(item => item.sessionId), f.ids); assert.deepEqual(f.disposed, f.ids);
});

test("Async host list releases each temporary storage when original read rejects", async () => {
  const original = new Error("original host read failure"); const f = fixture({ readFailure: original });
  await assert.rejects(f.adapter.listSessions!({ ...input, includeInternal: true }), error => error === original);
  assert.deepEqual(f.disposed, f.created); assert.equal(f.created.length, f.ids.length);
});

test("Async host list retains original read and storage release failures together", async () => {
  const readFailure = new Error("original host read failure"); const closeFailure = new Error("original temporary storage release failure");
  const f = fixture({ readFailure, closeFailure });
  await assert.rejects(f.adapter.listSessions!({ ...input }), error => error instanceof AggregateError && error.errors[0] === readFailure && error.errors[1] === closeFailure);
  assert.deepEqual(f.disposed, f.created);
});

test("Async host list reports storage release failure after successful read", async () => {
  const original = new Error("original temporary storage release failure"); const f = fixture({ closeFailure: original });
  await assert.rejects(f.adapter.listSessions!({ ...input }), error => error === original); assert.deepEqual(f.disposed, f.created);
});

test("Async host list waits held sibling release before reporting original read failure", async () => {
  const original = new Error("original first read failure"); let release!: () => void; let entered!: () => void;
  const gate = new Promise<void>(done => { release = done; }); const started = new Promise<void>(done => { entered = done; }); let disposed = 0;
  const adapter = createGatewayAsyncTranscriptStorageAdapter({ store: { append() {}, async list() { return [{ sessionId: "failed", lastModified: 1 }, { sessionId: "held", lastModified: 2 }]; },
    async read(key) { if (key.sessionId === "failed") throw original; return { entries: [], diagnostics: [] }; } },
    createSessionStorage(value) { return { transcriptPath: resolve("layout", value.sessionId, "session.jsonl"), async dispose() {
      if (value.sessionId === "held") { entered(); await gate; } disposed++;
    } } as any; },
  });
  const pending = adapter.listSessions!(input).then(value => value, error => error); let settled = false; void pending.then(() => { settled = true; }); await started;
  try { await new Promise<void>(done => setImmediate(done)); assert.equal(settled, false); release(); assert.equal(await pending, original); assert.equal(disposed, 2); }
  finally { release(); await pending; }
});

test("Async host list uses and releases original default ProjectSessionStorage without writing host records", async () => {
  const reads: string[] = []; let appends = 0;
  const adapter = createGatewayAsyncTranscriptStorageAdapter({ store: { append() { appends++; }, async list() { return [{ sessionId: "ordinary", lastModified: 2 }]; },
    async read(key) { reads.push(key.sessionId); return { entries: [{ type: "session_metadata", sessionId: key.sessionId, id: "original", sequence: 1,
      createdAt: "2026-10-23T00:00:00.000Z", metadata: { title: "original host title" } } as any], diagnostics: [] }; } } });
  assert.equal((await adapter.listSessions!(input))[0]?.summary, "original host title"); assert.deepEqual(reads, ["ordinary"]); assert.equal(appends, 0);
});

test("Async host list closes each original injected ProjectSessionStorage backend", async () => {
  let closes = 0; let appends = 0;
  const adapter = createGatewayAsyncTranscriptStorageAdapter({ store: { append() { appends++; }, async list() { return [{ sessionId: "ordinary", lastModified: 2 }]; }, async read() { return { entries: [], diagnostics: [] }; } },
    createSessionStorage(value) { return createAgentProjectSessionStorage({ ...value, storageProvider: { create() { return {
      persistence: { load: async () => ({ entries: [], diagnostics: [] }), append() { appends++; }, flush: async () => {}, close: async () => { closes++; } },
      projectionCheckpointStore: { load: async () => undefined, save: async () => {} },
    }; } } }); },
  });
  assert.deepEqual(await adapter.listSessions!(input), []); assert.equal(closes, 1); assert.equal(appends, 0);
});
