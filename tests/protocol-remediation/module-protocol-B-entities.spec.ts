import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation, observeGenerator } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { ContextStore } from "../../src/agent/runtime/context/ContextStore.js";
import { BackgroundTaskRuntime } from "../../src/task/runtime/BackgroundTaskRuntime.js";
import { BackgroundSubagentRuntime } from "../../src/agent/sub/BackgroundSubagentRuntime.js";
import { createNativeGoalRuntime } from "../../src/goal/runtime/NativeGoalRuntime.js";
import { createNativePlanTodoRuntime } from "../../src/plan-todo/runtime/NativePlanTodoRuntime.js";
import { InMemorySessionEventStore } from "../../src/session/events/InMemorySessionEventStore.js";
import { createDefaultSessionProjectionRegistry } from "../../src/session/projection/BuiltinSessionProjections.js";
import { SessionProjectionDriver } from "../../src/session/projection/SessionProjectionDriver.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { domainModuleAssembly } from "../../src/agent/runtime/DomainModuleAssembly.js";
import { WorkflowRun } from "../../src/workflow/runtime/WorkflowRun.js";
import { InMemoryWorkflowEventStore } from "../../src/workflow/storage/InMemoryWorkflowEventStore.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { SopExecutionClient, type SopCall } from "../../src/sop/execution/SopExecutionClient.js";
import { SopExecutionHost } from "../../src/sop/execution/SopExecutionHost.js";
import { SopStateStore } from "../../src/sop/staffdeck/SopStateStore.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";

function fixture() {
  const store = new RuntimeEntityStore();
  const scope = { projectId: "p", sessionId: "s", actorId: "actor" };
  const observation = new RuntimeObservation({ ...scope, turnId: "t", operationId: "op" }, store);
  const query = createEntityQuery({ async authorize(input) {
    if (input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) throw new Error("forbidden");
    return scope;
  }, async resolve(selected) { return [store.source(selected)]; } });
  return { store, scope, observation, query };
}

test("original Context producer reaches authorized query with mutation receipts and revisions", async () => {
  const f = fixture();
  const context = new ContextStore([], f.observation, { contextId: "context" });
  const receipt = context.apply({ type: "append", messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] }, { operationId: "mutation", actor: "host", reason: "accepted" }, 0);
  const page = await f.query({ ...f.scope, entityType: "context", operationId: "mutation" });
  assert.equal(page.records.length, 1);
  assert.equal((page.records[0].data.entityChange as { receiptId: string }).receiptId, receipt.mutationId);
  assert.equal((page.records[0].data.entityChange as { afterRevision: number }).afterRevision, 1);
  assert.equal((await f.query({ ...f.scope, entityType: "context.message", entityId: receipt.added[0].messageId })).records.length, 1);
  assert.equal((await f.query({ ...f.scope, operationId: "foreign" })).records.length, 0);
  await assert.rejects(f.query({ projectId: "p", sessionId: "foreign" }), /forbidden/);
  assert.notEqual(page.completeness, "complete");
});

test("Goal and PlanTodo emit after original durable write; rejected writes never confirm", async () => {
  const f = fixture();
  const events = new InMemorySessionEventStore();
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const transcript = new InMemoryTranscriptWriter({ eventStore: events });
  await events.append("s", "t", { type: "turn_started" });
  const goal = createNativeGoalRuntime({ sessionId: "s", projections, transcript, observation: f.observation }).forSession("s");
  await goal.create("objective", { id: "goal", turnId: "t" });
  await goal.update({ action: "clear", turnId: "t" });
  assert.equal((await f.query({ ...f.scope, entityType: "goal", entityId: "goal" })).records.length, 2);
  const todos = createNativePlanTodoRuntime({ sessionId: "s", projections, transcript, observation: f.observation }).forSession("s");
  await todos.writeTodos([{ id: "todo", content: "work", status: "pending" }], { turnId: "t" });
  const before = (await f.query({ ...f.scope, entityType: "plan-todo" })).records.length;
  transcript.recordSessionEvent = async () => { throw new Error("write rejected"); };
  await assert.rejects(todos.writeTodos([], { turnId: "t" }), /write rejected/);
  assert.equal((await f.query({ ...f.scope, entityType: "plan-todo" })).records.length, before);
  projections.dispose();
});

test("Task and Subagent retain trusted actor and operation through original settlement", async () => {
  const f = fixture();
  let finish!: (exit: { exitCode: number; exitSignal: null }) => void;
  const runtime = new BackgroundTaskRuntime({ observation: f.observation, shell: { async start() { return { exit: new Promise(resolve => { finish = resolve; }), terminate() { finish({ exitCode: 0, exitSignal: null }); } }; } } });
  const task = await f.observation.run(() => runtime.start({ command: "gate", cwd: "/tmp", sessionId: "s" }));
  finish({ exitCode: 0, exitSignal: null }); await runtime.waitFor(task.taskId);
  const page = await f.query({ ...f.scope, entityType: "task", entityId: task.taskId, operationId: "op" });
  assert.ok(page.records.length >= 2);
  assert.ok(page.records.every(record => record.correlation.turnId === "t"));
  assert.ok(f.store.query({ ...f.scope, entityType: "task" }).records.every(record => record.correlation.actorId === "actor"));
  const sub = new BackgroundSubagentRuntime({ projectId: "p", entityObservationSink: f.store });
  const child = f.observation.run(() => sub.start({ sessionId: "s", parentTurnId: "t", subagentId: "child", subagentType: "agent", async run() {} }));
  await sub.shutdown();
  assert.ok((await f.query({ ...f.scope, entityType: "subagent.task", entityId: child.taskId })).records.length >= 2);
  await runtime.dispose();
});

test("assembly rejects missing consumed dependency before any factory work", () => {
  assert.throws(() => domainModuleAssembly({ moduleId: "test", implementation: { run() {} }, scope: { kind: "operation", id: "test" }, methods: ["run"],
    dependencies: [{ port: "storage", value: {}, methods: ["write"] }], state: [], entities: [],
    lifecycle: { activate: "constructor", ready: "checked", stopAccepting: "owner", drain: "owner", dispose: "owner", rollback: "no resources" } }), /storage requires method write/);
});

test("Workflow committed events and provider generations use the original shared query", async () => {
  const f = fixture();
  const run = await WorkflowRun.create({ runId: "workflow", ownerId: "host", input: {}, definition: { id: "flow", version: "1", steps: [{ id: "one" }] },
    observation: f.observation, eventStore: new InMemoryWorkflowEventStore(), adapter: { async execute() { return { outcome: "completed", output: {} }; } } });
  await run.start();
  assert.ok((await f.query({ ...f.scope, entityType: "workflow.step" })).records.length >= 2);
  const registry = f.observation.run(() => new SubagentProviderRegistry());
  registry.register("provider", { name: "provider", capabilities: { continuation: false, depthLimit: true, toolFilter: true } });
  await registry.dispose();
  assert.equal((await f.query({ ...f.scope, entityType: "subagent.provider" })).records.length, 3);
  await run.dispose();
});

test("SOP Host records confirmed original submit, preserving run/call identity", async () => {
  const f = fixture();
  let claimed = false, finish!: () => void;
  const submitted = new Promise<void>(resolve => { finish = resolve; });
  const client = new SopExecutionClient("http://unused", "test");
  client.preflight = async () => {};
  client.request = async <T>(path: string): Promise<T> => {
    if (path === "/healthz") return { maxConcurrency: 1 } as T;
    if (path === "/v4/worker/claim") {
      const calls = claimed ? [] : [{ id: "call", runId: "run", attempt: 1, lease: { token: "test" } } as SopCall];
      claimed = true; return { calls } as T;
    }
    finish(); return { accepted: true } as T;
  };
  const host = new SopExecutionHost(client, async () => ({ status: "completed" }), undefined, 1, 1000, () => f.observation);
  await host.start(); await submitted; await host.dispose();
  const page = await f.query({ ...f.scope, entityType: "sop.call", entityId: "call", operationId: "call" });
  assert.equal(page.records.length, 2);
  assert.equal((page.records[1].data.entityChange as { action: string }).action, "submitted");
});

test("legacy SOP state emits only from its original successful persistence", async () => {
  const f = fixture(), root = await mkdtemp(join(tmpdir(), "B-sop-entity-"));
  try {
    const store = new SopStateStore(root);
    await f.observation.run(() => store.loadOrCreate("s", { sops: [{ id: "example" }] }, "example"));
    const page = await f.query({ ...f.scope, entityType: "sop.session", entityId: "s" });
    assert.equal(page.records.length, 1);
    assert.equal((page.records[0].data.entityChange as { action: string }).action, "initialized");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("original TurnRunner unit producer reaches the shared authorized query", async () => {
  const f = fixture();
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
    const result = { type: "success" as const, stopReason: "completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" };
    yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
    return { result, messages: input.turn.messages };
  } };
  const runner = new TurnRunner(loop, new InMemoryTranscriptWriter(), undefined, undefined, undefined, { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  for await (const _event of runner.run({ sessionId: "s", turnId: "t", messages: [], input: { type: "text", text: "hello" }, observation: f.observation })) {}
  const page = await f.query({ ...f.scope, entityType: "host.unit.invocation" });
  assert.ok(page.records.length >= 2);
  assert.ok(page.records.some(record => (record.data.entityChange as { action: string }).action === "completed"));
  await runner.dispose();
});

test("original Loop plugin unit producer reaches the shared authorized query", async () => {
  const f = fixture();
  const runtime = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => { throw new Error("unexpected status"); } },
  [{ id: "policy", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => ({}) } }) }]);
  const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };
  try {
    await runtime.initialize(input);
    for await (const _event of observeGenerator(f.observation, runtime.dispatch("beforeRequest", { input, messages: [] }))) {}
    const page = await f.query({ ...f.scope, entityType: "host.unit.invocation", operationId: "op" });
    assert.equal(page.records.length, 2);
    assert.ok(f.store.query({ ...f.scope, entityType: "host.unit.invocation" }).records.every(record => record.correlation.unitId === "policy.beforeRequest"));
    assert.equal((page.records[1].data.entityChange as { action: string }).action, "completed");
    assert.equal((await f.query({ ...f.scope, entityType: "host.unit.invocation", operationId: "foreign" })).records.length, 0);
    await assert.rejects(f.query({ projectId: "p", sessionId: "foreign" }), /forbidden/);
  } finally { await runtime.dispose(); }
});
