import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { WorkflowRun } from "../../src/workflow/runtime/WorkflowRun.js";
import { InMemoryWorkflowEventStore } from "../../src/workflow/storage/InMemoryWorkflowEventStore.js";
import { BackgroundSubagentRuntime } from "../../src/agent/sub/BackgroundSubagentRuntime.js";
import { BackgroundTaskRuntime } from "../../src/task/runtime/BackgroundTaskRuntime.js";
import { CronFire, type CronActiveRun } from "../../src/cron/runtime/CronFire.js";
import { CronRuntime } from "../../src/cron/runtime/CronRuntime.js";
import { defaultCronConfig } from "../../src/cron/config/parseCronConfig.js";
import { CronTaskStore } from "../../src/cron/storage/CronTaskStore.js";
import { resolveCronPaths } from "../../src/cron/storage/CronPaths.js";
import type { CronResultDelivery, CronTask } from "../../src/cron/protocol/types.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { createNativePlanTodoRuntime } from "../../src/plan-todo/runtime/NativePlanTodoRuntime.js";
import { InMemorySessionEventStore } from "../../src/session/events/InMemorySessionEventStore.js";
import { createDefaultSessionProjectionRegistry } from "../../src/session/projection/BuiltinSessionProjections.js";
import { SessionProjectionDriver } from "../../src/session/projection/SessionProjectionDriver.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { DiscoveryFire, type DiscoveryFireDependencies } from "../../src/always-on/runtime/DiscoveryFire.js";
import { SessionConfigOverrides } from "../../src/always-on/runtime/SessionConfigOverrides.js";
import type { WorkCycleRecord } from "../../src/always-on/protocol/types.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";

async function queryOriginal(store: RuntimeEntityStore, projectId: string, sessionId: string, entityType: string) {
  const query = createEntityQuery({ async authorize(input) {
    if (input.projectId !== projectId || input.sessionId !== sessionId) throw new Error("forbidden");
    return { projectId, sessionId };
  }, async resolve(scope) { return [store.source(scope)]; } });
  await assert.rejects(query({ projectId, sessionId: "foreign", entityType }), /forbidden/);
  return query({ projectId, sessionId, entityType });
}

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const outcome of ["completed", "unknown"] as const) test(`workflow retains ${outcome} after cancellation and all disposal calls drain`, async () => {
  const entered = gate(), release = gate();
  const events = new InMemoryWorkflowEventStore();
  let effects = 0;
  const run = await WorkflowRun.create({ runId: outcome, ownerId: "o", definition: { id: "f", version: "1", steps: [{ id: "effect" }, { id: "next", dependsOn: ["effect"] }] }, input: {}, eventStore: events,
    adapter: { async execute() { entered.resolve(); await release.promise; effects++; return outcome === "completed" ? { outcome, output: { confirmed: true } } : { outcome, code: "RESULT_UNKNOWN", message: "query original" }; } } });
  const work = run.start(); await entered.promise;
  let firstDone = false, secondDone = false;
  const first = run.dispose().then(() => { firstDone = true; });
  const second = run.dispose().then(() => { secondDone = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(firstDone, false); assert.equal(secondDone, false);
  release.resolve(); await Promise.all([first, second, work]);
  const snapshot = run.getSnapshot();
  assert.equal(effects, 1); assert.equal(snapshot.steps[0].status, outcome);
  assert.equal(snapshot.steps[1].status, "pending");
  assert.equal(snapshot.status, outcome === "unknown" ? "unknown" : "cancelled");
  assert.ok((await events.read(outcome)).some(event => event.type === `step_${outcome}`));
});

test("background subagent stop preserves in-flight status and immutable query snapshots", async () => {
  const entered = gate(), release = gate(); let effects = 0;
  const runtime = new BackgroundSubagentRuntime();
  const task = runtime.start({ sessionId: "s", parentTurnId: "t", subagentId: "c", subagentType: "a", async run() { entered.resolve(); await release.promise; effects++; } });
  await entered.promise; runtime.get(task.taskId)!.sessionId = "foreign";
  assert.equal(runtime.get(task.taskId)?.sessionId, "s");
  assert.equal(runtime.stop(task.taskId), true);
  assert.equal(runtime.get(task.taskId)?.status, "running");
  assert.equal(runtime.get(task.taskId)?.endedAt, undefined);
  release.resolve(); await runtime.stopAndWait(task.taskId);
  assert.equal(effects, 1); assert.equal(runtime.get(task.taskId)?.status, "completed");
  await runtime.shutdown();
});

test("task query aliases cannot mutate owner state", async () => {
  let finish!: (exit: { exitCode: number; exitSignal: null }) => void;
  const runtime = new BackgroundTaskRuntime({ shell: { async start() { return { exit: new Promise(resolve => { finish = resolve; }), terminate() { finish({ exitCode: 0, exitSignal: null }); } }; } } });
  const task = await runtime.start({ command: "gate", cwd: "/tmp", sessionId: "s" });
  task.sessionId = "wrong"; runtime.get(task.taskId)!.status = "completed"; runtime.list()[0].sessionId = "wrong";
  assert.equal(runtime.get(task.taskId)?.sessionId, "s"); assert.equal(runtime.get(task.taskId)?.status, "running");
  finish({ exitCode: 0, exitSignal: null }); await runtime.waitFor(task.taskId); await runtime.dispose();
});

test("plan todo merges serialize the read and async write", async () => {
  const events = new InMemorySessionEventStore();
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new InMemoryTranscriptWriter({ eventStore: events });
  await events.append("s", "t", { type: "turn_started" });
  const release = gate();
  const transcript: InMemoryTranscriptWriter = Object.create(writer);
  transcript.recordSessionEvent = async (...args: Parameters<typeof writer.recordSessionEvent>) => { await release.promise; return writer.recordSessionEvent(...args); };
  const handle = createNativePlanTodoRuntime({ sessionId: "s", transcript, projections }).forSession("s");
  const a = handle.writeTodos([{ id: "a", content: "A", status: "pending" }], { turnId: "t", merge: true });
  const b = handle.writeTodos([{ id: "b", content: "B", status: "pending" }], { turnId: "t", merge: true });
  release.resolve(); await Promise.all([a, b]);
  assert.deepEqual(handle.getSnapshot().todos.map(todo => todo.id), ["a", "b"]);
  projections.dispose();
});

for (const mode of ["success", "failed", "aborted", "max_turns", "truncated", "unknown-event", "unknown-throw", "persist-failed"] as const) test(`cron preserves ${mode} and recovery facts`, async () => {
  const root = await mkdtemp(join(tmpdir(), "B-cron-fixed-"));
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: root, projectKey: root }));
  const scheduled: CronTask = { schemaVersion: 1, taskId: "task", message: "effect", schedule: { type: "once", runAt: "2026-10-23T00:00:00Z" }, status: "scheduled", sessionKey: "cron:task", channelKey: "cron", projectKey: root, createdAt: "2026-10-22T00:00:00Z", updatedAt: "2026-10-22T00:00:00Z", nextRunAt: "2026-10-23T00:00:00Z", revision: 0 };
  await store.putTask(scheduled);
  let active: CronActiveRun | undefined, delivered: CronResultDelivery | undefined;
  const entities = new RuntimeEntityStore();
  if (mode === "persist-failed") store.appendRun = async () => { throw new Error("terminal persistence failed"); };
  const fire = new CronFire({ store, entityObservationSink: entities, onPhaseEvent() { throw new Error("phase observer failed"); }, now: () => new Date("2026-10-23T00:00:00Z"), runTimeoutMs: 100, defaultTimezone: "UTC", registerActiveRun: run => { active = run; }, unregisterActiveRun: () => { const old = active; active = undefined; return old; }, getActiveRun: () => active, releaseTaskSession: async () => {}, onResultDelivery: result => { delivered = result; },
    gateway: { async *submitTurn() { yield { type: "turn_started", runId: "r" };
      if (mode === "unknown-throw") throw Object.assign(new Error("unknown"), { code: "RESULT_UNKNOWN" });
      if (mode === "unknown-event") { yield { type: "error", code: "result_unknown", message: "unknown", recoverable: false }; return; }
      if (mode === "truncated") return;
      yield { type: "turn_completed", usage: {}, resultType: mode === "failed" ? "error" : mode === "aborted" ? "aborted" : mode === "max_turns" ? "max_turns" : "success", finishReason: mode === "failed" ? "model_error" : mode === "aborted" ? "aborted_tools" : mode === "max_turns" ? "max_turns" : "completed" };
    }, async abortTurn() {}, async closeSession() {} } });
  try {
    if (mode === "persist-failed") { await assert.rejects(fire.runTask(scheduled, "r"), /terminal persistence failed/); assert.equal(delivered, undefined); assert.equal((await store.getTask("task"))?.status, "running"); }
    else {
      await fire.runTask(scheduled, "r");
      const unknown = mode.startsWith("unknown") || mode === "truncated";
      assert.equal(delivered?.outcome, unknown ? "result_unknown" : mode === "success" ? "completed" : mode === "aborted" ? "aborted" : "failed");
      assert.equal((await store.getTask("task"))?.status, unknown ? "result_unknown" : undefined);
    }
    assert.equal(active, undefined);
    const page = await queryOriginal(entities, root, scheduled.sessionKey, "cron.run");
    assert.equal(page.records.length, 2);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("cron stop drains admitted fire even when abort and close return early", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-cron-stop-fixed-")); let now = new Date("2026-10-22T00:00:00Z");
  const entered = gate(), release = gate(); let stopped = false;
  const runtime = new CronRuntime({ pilotHome: root, projectKey: root, config: { ...defaultCronConfig(), enabled: true }, skipToolCreation: true, now: () => now });
  runtime.bindAgentGateway({ async *submitTurn() { entered.resolve(); await release.promise; yield { type: "turn_completed", usage: {}, resultType: "success", finishReason: "completed" }; }, async abortTurn() {}, async closeSession() {} });
  try {
    await runtime.createTask({ message: "gate", schedule: { type: "once", runAt: "2026-10-22T00:01:00Z" } }); now = new Date("2026-10-22T00:02:00Z");
    await runtime.runTickOnce(); await entered.promise;
    const stop = runtime.stop().then(() => { stopped = true; }); await new Promise<void>(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    await assert.rejects(runtime.createTask({ message: "late", schedule: { type: "delay", amount: 1, unit: "minute" } }), /draining/);
    release.resolve(); await stop; assert.equal(runtime.getActiveRunCount(), 0);
  } finally { release.resolve(); await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

for (const mode of ["success", "failed", "unknown", "truncated", "disconnect"] as const) test(`always on apply classifies ${mode} despite throwing observer`, async () => {
  const root = await mkdtemp(join(tmpdir(), "B-always-fixed-")); const workspace = join(root, "workspace"), project = join(root, "project"); await mkdir(workspace); await mkdir(project);
  const phases: string[] = [];
  const entities = new RuntimeEntityStore();
  const cycle = { id: "c", status: "active", workspace: { strategy: "snapshot-copy", cwd: workspace, metadata: {} } } as WorkCycleRecord;
  const deps = { projectKey: project, entityObservationSink: entities, config: { language: "en" }, cycleStore: { async updateStatus(_id: string, status: WorkCycleRecord["status"]) { cycle.status = status; return cycle; } }, sessionTranscriptReader: {}, sessionOverrides: new SessionConfigOverrides(), uuid: () => "event", now: () => new Date(), eventStore: { async appendEvent(event: { phase: string }) { phases.push(event.phase); } }, reportStore: { async appendRunEvent() {} },
    onTurnEvent() { throw new Error("observer failed"); }, gateway: { async *submitTurn(): AsyncGenerator<GatewayEvent> {
      yield { type: "turn_started", runId: "r" };
      if (mode === "disconnect") throw new Error("stream disconnected after effect");
      if (mode === "truncated") return;
      if (mode === "unknown") { yield { type: "error", code: "result_unknown", recoverable: false, message: "unknown" }; return; }
      yield { type: "turn_completed", usage: {}, resultType: mode === "success" ? "success" : "error", finishReason: mode === "success" ? "completed" : "model_error" };
    }, async closeSession() {} } } as unknown as DiscoveryFireDependencies;
  try {
    const fire = new DiscoveryFire(deps);
    const result = await fire.runApplyPhase({ runId: "r", cycle, plans: [], projectName: "p", projectRoot: project });
    assert.equal(result.error?.code, mode === "success" ? undefined : mode === "failed" ? "model_error" : "result_unknown");
    assert.equal(phases.includes("apply_completed"), mode === "success");
    assert.equal((await queryOriginal(entities, project, result.sessionKey, "always-on.phase")).records.length, 1);
    if (["unknown", "truncated", "disconnect"].includes(mode)) {
      assert.equal(cycle.status, "result_unknown");
      assert.equal((await fire.runApplyPhase({ runId: "retry", cycle, plans: [], projectName: "p", projectRoot: project })).error?.code, "result_unknown");
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
