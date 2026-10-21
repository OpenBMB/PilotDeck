import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createAgentProjectSessionStorage, validateAgentProjectSessionLoad } from "../../src/session/storage/ProjectSessionStorage.js";
import { ProjectSessionFactory } from "../../src/cli/ProjectSessionFactory.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "a-feature-load-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "feature-load" });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const scope = { sessionId: "feature-load", projectRoot: root, workspaceCwd: root };
  const seed = () => storage.transcript.recordSessionMetadata(scope.sessionId, "scope", {
    sessionScope: { version: 1, projectRoot: root, workspaceCwd: root },
  });
  return { root, storage, scope, seed };
}

function worker(root: string, mode: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = fork(new URL("./fixtures/A-feature-load-worker.ts", import.meta.url), [root, mode], {
      execArgv: ["--import", "tsx"], stdio: ["ignore", "ignore", "pipe", "ipc"],
    });
    let message: unknown;
    let stderr = "";
    child.on("message", value => { message = value; });
    child.stderr!.on("data", value => { stderr += value; });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolve(message) : reject(new Error(`worker exit ${code}: ${stderr}`)));
  });
}

test("explicit load cold reads original history in a new process without writer acquisition", { timeout: 15000 }, async t => {
  const { root, storage, scope } = await fixture(t);
  await worker(root, "write");
  const before = await readFile(storage.transcriptPath, "utf8");
  const cold = await worker(root, "read") as { pid: number; messages: unknown[]; canContinue: boolean; unresolved: unknown[] };
  assert.notEqual(cold.pid, process.pid);
  assert.equal(cold.canContinue, true);
  assert.equal(cold.messages.length, 2);
  const warm = await validateAgentProjectSessionLoad(storage, scope);
  assert.deepEqual(cold.messages, warm.messages);
  assert.deepEqual(cold.unresolved, []);
  assert.equal(storage.events.snapshotState().sequence, 0);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
});

test("load rejects missing, unscoped and mismatched scope without creating or changing history", async t => {
  const { storage, scope, seed } = await fixture(t);
  await assert.rejects(validateAgentProjectSessionLoad(storage, scope), { code: "session_not_found" });
  await assert.rejects(readFile(storage.transcriptPath), { code: "ENOENT" });
  await storage.transcript.recordSessionMetadata(scope.sessionId, "old", { title: "legacy" });
  await assert.rejects(validateAgentProjectSessionLoad(storage, scope), { code: "session_scope_mismatch" });
  await seed();
  const before = await readFile(storage.transcriptPath, "utf8");
  await assert.rejects(validateAgentProjectSessionLoad(storage, { ...scope, projectRoot: join(scope.projectRoot, "other") }), { code: "session_scope_mismatch" });
  await assert.rejects(validateAgentProjectSessionLoad(storage, { ...scope, workspaceCwd: join(scope.workspaceCwd, "other") }), { code: "session_scope_mismatch" });
  await assert.rejects(validateAgentProjectSessionLoad(storage, { ...scope, sessionId: "wrong" }), /identity conflict/);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
});

test("load keeps incomplete turn and unknown operation readable but ineligible for continuation", async t => {
  const { storage, scope, seed } = await fixture(t);
  await seed();
  await storage.transcript.recordSessionEvent(scope.sessionId, "pending", { type: "turn_started" });
  const identity = { runId: "run", operationId: "operation", requestId: "request",
    binding: { moduleInstanceId: "module", connectionGeneration: "generation" } };
  await storage.transcript.recordSessionEvent(scope.sessionId, "pending", { type: "agent_loop_operation_started", ...identity });
  await storage.transcript.recordSessionEvent(scope.sessionId, "pending", { type: "agent_loop_operation_terminal", ...identity,
    streamId: "stream", lastAppliedSequence: 0, outcome: "result_unknown" });
  const result = await validateAgentProjectSessionLoad(storage, scope);
  assert.equal(result.canContinue, false);
  assert.deepEqual(result.unresolved, [
    { kind: "turn", id: "pending", state: "incomplete" },
    { kind: "operation", id: "operation", state: "result_unknown" },
  ]);
});

test("legacy accepted input without its terminal stays readable but cannot resume execution", async t => {
  const { storage, scope, seed } = await fixture(t);
  await seed();
  await storage.transcript.recordAcceptedInput(scope.sessionId, "legacy", [{ role: "user", content: [{ type: "text", text: "pending" }] }]);
  const result = await validateAgentProjectSessionLoad(storage, scope);
  assert.equal(result.canContinue, false);
  assert.equal(result.messages.length, 1);
  assert.deepEqual(result.unresolved, [{ kind: "turn", id: "legacy", state: "incomplete" }]);
});

for (const [name, content] of [["corrupt", "{broken\n"], ["future", JSON.stringify({ transcriptFormatVersion: 999 }) + "\n"]]) {
  test(`load rejects ${name} history and leaves bytes untouched`, async t => {
    const { storage, scope, seed } = await fixture(t);
    await seed();
    await storage.dispose();
    await writeFile(storage.transcriptPath, content!);
    await assert.rejects(validateAgentProjectSessionLoad(storage, scope), /error diagnostics/);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), content);
  });
}

test("Factory unregisters server fact access and awaits admitted writes before configured resource release", async () => {
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let startDispose!: () => Promise<void>;
  const factory = new ProjectSessionFactory({ registerServerTaskFacts: () => {
    order.push("registered");
    return () => { order.push("unregistered"); return gate; };
  } } as never);
  const handle = { sessionId: "session", state: "active", addDisposeStartListener(listener: () => Promise<void>) {
    startDispose = listener; return () => { order.push("listener-removed"); };
  } };
  const prepared = { runtime: {}, resources: { release: async () => { order.push("resources"); } } };
  const compose = (factory as unknown as { composeDisposer(...args: unknown[]): (input: unknown) => () => Promise<void> }).composeDisposer.bind(factory);
  const dispose = compose(prepared, () => async () => { order.push("configured"); }, {})({ handle, storage: {}, dependencies: {} });
  const start = startDispose();
  const disposing = dispose();
  await Promise.resolve();
  assert.deepEqual(order, ["registered", "unregistered"]);
  release(); await start; await disposing;
  assert.deepEqual(order, ["registered", "unregistered", "configured", "listener-removed", "resources"]);
});
