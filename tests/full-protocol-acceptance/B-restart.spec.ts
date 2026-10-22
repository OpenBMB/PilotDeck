import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, readFile, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assertCandidate, worker, eventually } from "./B-support.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

assertCandidate();

test("B10 B11 original goal and plan/todo restore through native transcript and projections in another process", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-domain-cold-"));
  const first = worker("domain-write", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    const original = await first.ready; assert.equal((await first.done).code, 0);
    second = worker("domain-restore", root);
    const restored = await second.ready; assert.equal((await second.done).code, 0);
    assert.deepEqual(restored, original);
    assert.equal((restored.goal as { goal: { phase: string } }).goal.phase, "paused");
    assert.deepEqual((restored.todo as { todos: Array<{ id: string }> }).todos.map(todo => todo.id), ["one", "two"]);
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

for (const terminal of [false, true]) test(`B12 JSONL real process restart preserves ${terminal ? "confirmed completion" : "unknown effect"}`, async () => {
  const root = await mkdtemp(join(tmpdir(), "B-accept-workflow-"));
  const first = worker(terminal ? "workflow-complete" : "workflow-interrupt", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    await first.ready;
    if (terminal) assert.equal((await first.done).code, 0); else await first.stop();
    second = worker("workflow-restore", root);
    const restored = await second.ready;
    assert.equal((await second.done).code, 0);
    assert.equal((restored.snapshot as { status: string }).status, terminal ? "completed" : "unknown");
    assert.equal(String(restored.effects), "effect\n");
    assert.equal((restored.events as { type: string }[]).filter(event => event.type === "step_started").length, 1);
    assert.equal(await readFile(join(root, "effects"), "utf8"), "effect\n");
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B09 real shell completion survives process restart without invoking shell again", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-accept-task-"));
  const first = worker("task-complete", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    await first.ready; assert.equal((await first.done).code, 0);
    second = worker("task-restore", root);
    const restored = await second.ready;
    assert.equal((await second.done).code, 0);
    assert.equal(restored.spawns, 0);
    assert.equal((restored.tasks as { status: string }[])[0].status, "completed");
    assert.equal((restored.output as { content: string }[])[0].content, "original-output");
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B15 crash after Gateway effect restores the original Cron task as unknown without second submission", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-accept-cron-"));
  const first = worker("cron-interrupt", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    await first.ready; await first.stop();
    second = worker("cron-restore", root);
    const restored = await second.ready;
    assert.equal((await second.done).code, 0);
    assert.equal(restored.submits, 0);
    const tasks = restored.tasks as { status: string; lastRunId: string }[];
    assert.equal(tasks.length, 1); assert.equal(tasks[0].status, "result_unknown");
    assert.ok(tasks[0].lastRunId);
    assert.equal(await readFile(join(root, "effects"), "utf8"), "effect\n");
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B09 admitted running task recovers unknown in a new process without recreating its provider resource", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-task-unknown-"));
  const first = worker("task-interrupt", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    await first.ready; await first.stop();
    second = worker("task-restore", root);
    const restored = await second.ready;
    assert.equal((await second.done).code, 0);
    assert.equal(restored.spawns, 0);
    assert.equal((restored.tasks as { status: string }[])[0].status, "unknown");
    assert.equal((restored.output as { content: string }[])[0].content, "original-output");
    assert.equal(await readFile(join(root, "effects"), "utf8"), "effect\n");
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B16 real store crash after apply effect must fence a second public apply in a new process", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-always-crash-"));
  const first = worker("always-interrupt", root);
  let second: ReturnType<typeof worker> | undefined;
  try {
    await first.ready; await first.stop();
    second = worker("always-restore", root);
    const restored = await second.ready;
    assert.equal((await second.done).code, 0);
    assert.equal(restored.submits, 0, "an interrupted apply cannot be assumed not executed");
    assert.equal((restored.result as { error?: { code: string } }).error?.code, "result_unknown");
    assert.equal(await readFile(join(root, "effects"), "utf8"), "effect\n");
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});

for (const scenario of ["before", "after", "failure", "cancel"]) test(`BX02 native compaction ${scenario} ${scenario === "before" ? "rejects unresolved original execution" : "restores actual durable request"} in a new process`, async () => {
  const root = await mkdtemp(join(tmpdir(), "B-compact-cold-"));
  const phase = scenario === "before" ? "before-commit" : scenario === "after" ? "after-commit" : `summary-${scenario}`;
  const first = worker(`compact-${phase}:${scenario}`, root);
  void first.ready.catch(() => {});
  let second: ReturnType<typeof worker> | undefined;
  try {
    if (scenario === "before" || scenario === "after") {
      await eventually(async () => { try { await access(join(root, `${scenario}.${phase}.ready.json`)); return true; } catch { return false; } }, "native compaction commit boundary");
      await first.stop();
    } else { await first.ready; assert.equal((await first.done).code, 0); }
    if (scenario === "before" || scenario === "after") {
      const blocked = worker(`compact-recover:${scenario}`, root);
      await assert.rejects(blocked.ready, /active or residual lock requires explicit owner cleanup/);
      assert.equal((await blocked.done).code, 1);
      await blocked.stop();
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: `native-compaction-process-${scenario}` });
      const lockPath = `${storage.transcriptPath}.writer.lock`;
      assert.equal(JSON.parse(await readFile(lockPath, "utf8")).pid, first.child.pid);
      assert.equal((await first.done).signal, "SIGKILL");
      // Explicit cleanup is limited to this fixture's confirmed-dead original owner.
      await rm(lockPath);
    }
    second = worker(`compact-recover:${scenario}`, root);
    if (scenario === "before") {
      await assert.rejects(second.ready, /session_execution_unresolved/);
      assert.equal((await second.done).code, 1);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "native-compaction-process-before" });
      const history = await readTranscript(storage.transcriptPath);
      assert.equal(history.entries.filter(entry => entry.type === "control_boundary").length, 0);
      assert.match(JSON.stringify(history.entries), /Original request must survive/);
      assert.equal(history.entries.filter(entry => entry.turnId === "post-restart").length, 0);
      return;
    }
    const { report } = await second.ready;
    assert.equal((await second.done).code, 0);
    const restored = report as { diagnostics: unknown[]; compactBoundaries: number; requests: Array<Array<{ content: Array<{ text?: string }> }>> };
    assert.deepEqual(restored.diagnostics, []);
    assert.equal(restored.compactBoundaries, scenario === "after" ? 1 : 0);
    assert.equal(restored.requests.length, 1);
    const serialized = JSON.stringify(restored.requests[0]);
    assert.match(serialized, /Continue after the child process restart/);
    if (scenario !== "after") { assert.match(serialized, /Original request must survive/); assert.equal(restored.requests[0].length, 17); }
    else assert.match(serialized, /Native checkpoint/);
  } finally { await first.stop(); await second?.stop(); await rm(root, { recursive: true, force: true }); }
});
