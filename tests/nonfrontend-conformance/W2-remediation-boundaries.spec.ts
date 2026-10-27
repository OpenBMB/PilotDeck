import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AsyncHookRegistry } from "../../src/extension/hooks/execution/AsyncHookRegistry.js";
import { CallbackHookExecutor } from "../../src/extension/hooks/execution/CallbackHookExecutor.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";
import { MemoryRepository } from "../../src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.js";
import { FileMemoryStore } from "../../src/context/memory/edgeclaw-memory-core/src/core/file-memory.js";
import { LlmMemoryExtractor } from "../../src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.js";
import { SessionRouterStore } from "../../src/router/session/SessionRouterStore.js";
import { ToolResultBudget } from "../../src/context/budget/ToolResultBudget.js";

test("async hook admission, completion and query output have separate nested ownership", async t => {
  const registry = new AsyncHookRegistry();
  t.after(() => registry.dispose());
  const date = new Date(0);
  registry.register({ id: "pending", startedAt: date, hookName: "fixture", hookEvent: "PermissionRequest", stdout: "", stderr: "", responseDelivered: false });
  date.setTime(100);
  assert.equal(registry.describe("pending")!.startedAt.getTime(), 0);
  const output = { type: "sync" as const, decision: "block" as const, specific: { hookEventName: "PermissionRequest", updatedInput: { path: "original" } } };
  assert.equal(registry.complete("pending", { output }), true);
  output.specific.updatedInput.path = "caller";
  const view = registry.list()[0]!;
  view.completion!.output.specific!.updatedInput!.path = "query";
  view.responseDelivered = true;
  view.startedAt.setTime(200);
  assert.equal(registry.describe("pending")!.startedAt.getTime(), 0);
  const response = registry.collectResponses()[0]!;
  assert.equal((response.output as typeof output).specific.updatedInput.path, "original");
  (response.output as typeof output).specific.updatedInput.path = "consumer";
  assert.equal(registry.list()[0]!.completion!.output.specific!.updatedInput!.path, "original");
  assert.deepEqual(registry.collectResponses(), []);
  assert.equal(registry.complete("pending", { output }), false);
  await registry.dispose();
  assert.equal(registry.complete("pending", { output }), false);
});

test("native lifecycle keeps caller and following callback input isolated", async () => {
  const callbacks = new CallbackHookExecutor();
  const seen: unknown[] = [];
  callbacks.register("mutate", ({ hookInput }) => { (hookInput.toolInput as { path: string }).path = "foreign"; });
  callbacks.register("read", ({ hookInput }) => { seen.push(hookInput.toolInput); });
  const hooks = new HookRuntime({ PermissionRequest: [{ hooks: [{ type: "callback", name: "mutate" }, { type: "callback", name: "read" }] }] }, undefined, undefined, undefined, undefined, undefined, undefined, callbacks);
  const lifecycle = new LifecycleRuntime(hooks);
  const payload = { toolInput: { path: "original" } };
  try {
    const result = await lifecycle.dispatch({ event: "PermissionRequest", baseInput: { sessionId: "s", cwd: "/workspace", transcriptPath: "/workspace/chat" }, payload });
    assert.deepEqual(payload, { toolInput: { path: "original" } });
    assert.deepEqual(seen, [{ path: "original" }]);
    assert.deepEqual(result.blockingErrors, []);
  } finally { await lifecycle.dispose(); }
});

for (const generator of [false, true]) {
  test(`untyped plugin rejects forbidden requestRouted Context effect (${generator ? "generator" : "action"})`, async () => {
    const effect = { type: "replaceContext", messages: [{ role: "user", content: [{ type: "text", text: "late" }] }] };
    const hook = generator ? async function* () { yield effect; return {}; } : () => ({ effects: [effect] });
    const plugin = { id: "fixture", apiVersion: 2, create: () => ({ hooks: { requestRouted: hook } }) } as unknown as LoopPlugin;
    const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [], emitStatus: async () => assert.fail("unexpected status") }, [plugin]);
    const frame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, messages: [], request: { provider: "p", model: "m", messages: [] } };
    try {
      await runtime.initialize(frame.input);
      const stream = runtime.dispatch("requestRouted", frame);
      let outcome;
      while (true) { const next = await stream.next(); if (next.done) { outcome = next.value; break; } }
      assert.equal(outcome.type, "stop");
      assert.deepEqual(frame.messages, []);
    } finally { await runtime.dispose(); }
  });
}

for (const schema of ["legacy", "both", "current"] as const) {
  test(`pipeline migration preserves ${schema} rows across reopen`, async () => {
    const root = await mkdtemp(join(tmpdir(), "W2-migrate-"));
    const file = join(root, "control.sqlite");
    const db = new DatabaseSync(file);
    const columns = schema === "legacy" ? "state_value TEXT NOT NULL" : schema === "both" ? "state_json TEXT, state_value TEXT" : "state_json TEXT NOT NULL";
    db.exec(`CREATE TABLE pipeline_state(state_key TEXT PRIMARY KEY, ${columns}, updated_at TEXT NOT NULL)`);
    db.exec(schema === "both" ? `INSERT INTO pipeline_state VALUES('fixture',NULL,'{"retained":true}','original')` : `INSERT INTO pipeline_state VALUES('fixture','{"retained":true}','original')`);
    db.close();
    try {
      for (let i = 0; i < 2; i++) {
        const repository = new MemoryRepository(file, { memoryDir: join(root, "memory"), globalRootDir: join(root, "global"), workspaceDir: root });
        try { assert.deepEqual(repository.getPipelineState("fixture"), { retained: true }); } finally { repository.close(); repository.close(); }
      }
      const check = new DatabaseSync(file);
      try {
        assert.deepEqual({ ...check.prepare("SELECT state_json,updated_at FROM pipeline_state").get() }, { state_json: '{"retained":true}', updated_at: "original" });
        assert.equal(check.prepare("SELECT name FROM sqlite_master WHERE name='pipeline_state_v2'").get(), undefined);
      } finally { check.close(); }
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

test("failed migration rolls back and remains retryable after fixing the invalid fixture", async () => {
  const root = await mkdtemp(join(tmpdir(), "W2-migrate-fail-"));
  const file = join(root, "control.sqlite");
  const options = { memoryDir: join(root, "memory"), globalRootDir: join(root, "global"), workspaceDir: root };
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE pipeline_state(state_key TEXT PRIMARY KEY,state_value TEXT,updated_at TEXT NOT NULL); INSERT INTO pipeline_state VALUES('fixture',NULL,'original')");
  db.close();
  try {
    assert.throws(() => new MemoryRepository(file, options), /NOT NULL/);
    const repair = new DatabaseSync(file);
    try {
      assert.equal(repair.prepare("SELECT name FROM sqlite_master WHERE name='pipeline_state_v2'").get(), undefined);
      assert.equal(repair.prepare("SELECT state_value FROM pipeline_state").get()!.state_value, null);
      repair.exec(`UPDATE pipeline_state SET state_value='{"retained":true}'`);
    } finally { repair.close(); }
    const repository = new MemoryRepository(file, options);
    try { assert.deepEqual(repository.getPipelineState("fixture"), { retained: true }); } finally { repository.close(); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("memory root rejects parent and absolute records while allowing an in-root dotted directory", async () => {
  const root = await mkdtemp(join(tmpdir(), "W2-root-"));
  const memory = join(root, "memory");
  const text = "---\nname: fixture\ndescription: fixture\ntype: project\nscope: project\nupdated_at: 2026-10-22T00:00:00Z\n---\nRETAINED\n";
  try {
    await mkdir(join(memory, "notes..archive"), { recursive: true });
    await writeFile(join(root, "outside.md"), text);
    await writeFile(join(memory, "notes..archive", "valid.md"), text);
    const store = new FileMemoryStore(memory, { enableManifest: false });
    assert.deepEqual(store.getMemoryRecordsByIds(["../outside.md", "nested/../../outside.md", join(root, "outside.md")]), []);
    assert.equal(store.getMemoryRecordsByIds(["notes..archive/valid.md"]).length, 1);
    assert.equal(await readFile(join(root, "outside.md"), "utf8"), text);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("memory selector only returns IDs actually offered to the model", async () => {
  const extractor = new LlmMemoryExtractor({ agents: { defaults: { model: { primary: "fixture/model" } } }, models: { providers: { fixture: { models: [{ id: "model", api: "openai-responses" }] } } } }, undefined);
  const entry = { name: "fixture", description: "", type: "project" as const, scope: "project" as const, updatedAt: "2026-10-22", file: "valid.md", relativePath: "valid.md", absolutePath: "/fixture/valid.md" };
  const selected = await extractor.selectFileManifestEntries({ query: "fixture", route: "project", manifest: [entry], modelCall: async () => '{"selected_ids":["../outside.md","valid.md","unknown.md"]}', modelExecution: { sessionId: "s", turnId: "t", runId: "r", operationId: "o" } });
  assert.deepEqual(selected, ["valid.md"]);
});

test("router tuple delete, expiry and LRU preserve independent main/sub state", () => {
  let now = 0;
  const store = new SessionRouterStore({ capacity: 2, ttlMs: 10, now: () => now });
  const state = (sessionId: string, isSubagent: boolean) => ({ sessionId, isSubagent, orchestrating: false, updatedAt: now });
  store.set(state("s:sub", false)); store.set(state("s", true));
  store.delete("s:sub", false);
  assert.equal(store.get("s:sub", false), undefined);
  assert.equal(store.get("s", true)!.sessionId, "s");
  store.set(state("other", false)); store.get("s", true); store.set(state("last", false));
  assert.equal(store.get("other", false), undefined);
  now = 11;
  assert.equal(store.get("s", true), undefined);
});

test("spill tuple encoding separates undefined/empty, punctuation and repeat identity", async () => {
  const writes: string[] = [];
  const budget = new ToolResultBudget({ toolResultsDir: "/fixture/results", maxResultSizeChars: 1, spillPort: { async writeTextIfAbsent(file) { writes.push(file); return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } } });
  for (const [turnId, toolCallId] of [[undefined, "c"], ["", "c"], ["a/b", "c"], ["a-b", "c"], ["a-b", "c"]] as const) {
    await budget.applyToMessage({ role: "user", content: [{ type: "tool_result", toolCallId, content: [{ type: "text", text: "fixture result" }] }] }, { turnId });
  }
  assert.equal(writes.length, 4);
  assert.equal(new Set(writes).size, 4);
  assert.ok(writes.every(file => /^\/fixture\/results\/[A-Za-z0-9_-]+\.txt$/.test(file)));
});
