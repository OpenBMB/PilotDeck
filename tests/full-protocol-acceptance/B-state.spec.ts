import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ContextStore } from "../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext, persistLoopMessage, appendLoopContext, recoverCommittedProjection, commitContextCompaction } from "../../src/agent/runtime/context/loopContext.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { AgentLoopInput } from "../../src/agent/loop/AgentLoopInput.js";
import { CronRuntime } from "../../src/cron/runtime/CronRuntime.js";
import { defaultCronConfig } from "../../src/cron/config/parseCronConfig.js";
import { assertCandidate, deferred } from "./B-support.js";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { EdgeClawMemoryService } from "../../src/context/memory/edgeclaw-memory-core/src/service.js";
import { createNativeAlwaysOnProjectStorageProvider } from "../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js";
import { dirname } from "node:path";
import { WorkflowRun, JsonlWorkflowEventStore } from "../../src/workflow/index.js";
import { SubagentProviderRegistry, type SubagentProvider } from "../../src/agent/sub/index.js";

assertCandidate();
const text = (value: string) => ({ role: "user" as const, content: [{ type: "text" as const, text: value }] });

test("B12 public resume preserves durable step boundaries and rejects malformed JSONL without writes", async t => {
  const root = await mkdtemp(join(tmpdir(), "B-workflow-methods-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new JsonlWorkflowEventStore({ directory: root });
  const entered = deferred(), release = deferred();
  const executed: string[] = [];
  const run = await WorkflowRun.create({ runId: "resume", ownerId: "owner", input: null,
    definition: { id: "bounded", version: "1", steps: [{ id: "first" }, { id: "second", dependsOn: ["first"] }] },
    eventStore: store, adapter: { async execute(step) {
      executed.push(step.id);
      if (step.id === "first") { entered.resolve(); await release.promise; }
      return { outcome: "completed" };
    } } });
  try {
    const starting = run.start();
    await entered.promise; await run.pause(); release.resolve(); await starting;
    assert.equal(run.getSnapshot().status, "paused");
    assert.deepEqual(executed, ["first"]);
    await run.resume(); await run.resume();
    assert.equal(run.getSnapshot().status, "completed");
    assert.deepEqual(executed, ["first", "second"]);
    const events = await store.read("resume");
    assert.equal(events.filter(event => event.type === "run_resumed").length, 1);
    assert.equal(events.filter(event => event.type === "run_completed").length, 1);
  } finally { release.resolve(); await run.dispose(); }
  const path = join(root, `${Buffer.from("resume").toString("base64url")}.jsonl`);
  const valid = await readFile(path, "utf8");
  for (const corrupt of ["{broken", JSON.stringify({ runId: "resume", ownerId: "owner", type: "future_event", sequence: 1 }),
    valid.replace('"sequence":1', '"sequence":2')]) {
    await writeFile(path, corrupt);
    await assert.rejects(WorkflowRun.restore({ runId: "resume", ownerId: "owner", eventStore: new JsonlWorkflowEventStore({ directory: root }),
      adapter: { async execute() { throw new Error("corrupt log must not execute"); } } }), /invalid JSON|invalid event|non-contiguous/);
    assert.equal(await readFile(path, "utf8"), corrupt);
  }
  await writeFile(path, valid);
  const restored = await WorkflowRun.restore({ runId: "resume", ownerId: "owner", eventStore: store,
    adapter: { async execute() { throw new Error("completed restore must not execute"); } } });
  await restored.resume(); await restored.dispose();
  assert.equal(restored.getSnapshot().status, "completed");
  assert.equal(await readFile(path, "utf8"), valid);
});

test("B06 B02 original subscriptions stop events after repeated unsubscribe and preserve owners", async () => {
  const registry = new SubagentProviderRegistry();
  const events: string[] = [], active: string[] = [];
  let disposed = 0;
  const provider = (name: string): SubagentProvider => ({ name,
    capabilities: { continuation: false, depthLimit: true, toolFilter: true },
    start: async () => { throw new Error("no subagent admission expected"); }, dispose: () => { disposed++; } });
  const subscription = registry.subscribeLifecycle(event => events.push(event.type));
  registry.subscribeLifecycle(event => active.push(event.type));
  registry.register("first", provider("first"));
  assert.deepEqual(events, ["registered"]);
  subscription.dispose(); subscription.dispose(); assert.equal(subscription.active, false);
  const replacement = registry.replace("first", provider("first"));
  await replacement.previousDisposed;
  await registry.unregister("first");
  registry.register("second", provider("second"));
  await registry.dispose();
  assert.deepEqual(events, ["registered"]);
  assert.ok(active.filter(value => value === "registered").length >= 3);
  assert.equal(disposed, 3);
  const runtime = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [], emitStatus: async () => { throw new Error("unexpected status"); } },
    [{ id: "subscribed", apiVersion: 2, create: () => ({ hooks: { beforeRequest: () => ({}) } }) }]);
  let count = 0;
  const unsubscribe = runtime.subscribeUnitEvents(() => { count++; });
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [] } };
  try {
    await runtime.initialize(input); await runtime.dispatch("beforeRequest", { input, messages: [] }).next();
    assert.ok(count > 0);
    unsubscribe(); unsubscribe(); const before = count;
    await runtime.dispatch("beforeRequest", { input, messages: [] }).next(); await runtime.finish(undefined);
    assert.equal(count, before);
  } finally { await runtime.dispose(); }
});

test("B02 B06 original cleanup owners continue after observer finish and dispose failures", async () => {
  const calls: string[] = [];
  const runtime = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [], emitStatus: async () => { throw new Error("unexpected status"); } },
    ["first", "second"].map(id => ({ id, apiVersion: 2 as const, create: () => ({
      observe: () => { calls.push(`observe:${id}`); throw new Error("observe failed"); },
      finish: () => { calls.push(`finish:${id}`); throw new Error("finish failed"); },
      dispose: () => { calls.push(`dispose:${id}`); if (id === "second") throw new Error("dispose failed"); },
      snapshot: () => ({ version: 1, value: { id } }),
    }) })));
  await runtime.initialize({ turn: { sessionId: "s", turnId: "t", messages: [] } });
  await runtime.observe({ type: "model_request_started", sessionId: "s", turnId: "t", provider: "fixture", model: "fixture" });
  const before = runtime.snapshot();
  await runtime.finish(undefined); await runtime.finish(undefined);
  await runtime.dispose(); await runtime.dispose();
  assert.deepEqual(calls.filter(value => value.startsWith("observe")), ["observe:first", "observe:second"]);
  assert.deepEqual(calls.filter(value => value.startsWith("finish")), ["finish:second", "finish:first"]);
  assert.deepEqual(calls.filter(value => value.startsWith("dispose")), ["dispose:second", "dispose:first"]);
  assert.deepEqual(before, { first: { version: 1, value: { id: "first" } }, second: { version: 1, value: { id: "second" } } });
  const registry = new SubagentProviderRegistry();
  const released: string[] = [];
  for (const name of ["good", "bad"]) registry.register(name, { name,
    capabilities: { continuation: false, depthLimit: true, toolFilter: true },
    start: async () => { throw new Error("no start"); }, dispose: () => { released.push(name); if (name === "bad") throw new Error("provider dispose failed"); } });
  const disposing = registry.dispose();
  assert.equal(registry.dispose(), disposing);
  await assert.rejects(disposing, AggregateError);
  assert.deepEqual(released.sort(), ["bad", "good"]);
  assert.equal(registry.state, "disposed");
  assert.deepEqual(registry.list(), []);
});

test("B10 B11 native create guards and todo reminder use original projection transitions", async () => {
  const { createAgentProjectSessionStorage } = await import("../../src/session/storage/ProjectSessionStorage.js");
  const { createNativeGoalRuntime } = await import("../../src/goal/runtime/NativeGoalRuntime.js");
  const { createNativePlanTodoRuntime } = await import("../../src/plan-todo/runtime/NativePlanTodoRuntime.js");
  const root = await mkdtemp(join(tmpdir(), "B-goal-todo-validation-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
  try {
    await storage.transcript.recordSessionEvent("s", "t", { type: "turn_started" });
    const goal = createNativeGoalRuntime({ sessionId: "s", transcript: storage.transcript, projections: storage.projections }).forSession("s");
    const todo = createNativePlanTodoRuntime({ sessionId: "s", transcript: storage.transcript, projections: storage.projections }).forSession("s");
    const count = async () => (await storage.events.read()).entries.length;
    const initial = await count();
    for (const objective of ["", "  "]) await assert.rejects(goal.create(objective), /objective/);
    for (const maxGoalRounds of [0, -1, 1.5, Number.NaN]) await assert.rejects(goal.create("goal", { maxGoalRounds }), /positive integer/);
    assert.equal(await count(), initial);
    await goal.create("goal", { turnId: "t", maxGoalRounds: 2 });
    const before = goal.getSnapshot(), beforeDuplicate = await count();
    await assert.rejects(goal.create("duplicate", { turnId: "t" }), /already exists/);
    assert.deepEqual(goal.getSnapshot(), before); assert.equal(await count(), beforeDuplicate);
    await todo.markPlanApproved("plan", { turnId: "t" });
    await todo.writeTodos([{ id: "one", content: "task", status: "pending" }], { turnId: "t" });
    const todoBefore = todo.getSnapshot(), invalidBefore = await count();
    await assert.rejects(todo.writeTodos([{ id: "two", content: "other" }], { turnId: " " }), /turn id/);
    assert.deepEqual(todo.getSnapshot(), todoBefore); assert.equal(await count(), invalidBefore);
    for (let i = 0; i < 9; i++) await todo.markToolProgressChanged("write_file", { turnId: "t" });
    assert.equal(todo.buildPromptAddendum(), undefined);
    await todo.markToolProgressChanged("write_file", { turnId: "t" });
    assert.match(todo.buildPromptAddendum()!, /10 tool calls/);
    assert.equal(todo.blockingMessageFor("write_file", false), undefined);
    await todo.writeTodos([{ id: "one", status: "completed" }], { turnId: "t", merge: true });
    assert.equal(todo.getSnapshot().toolCallsSinceLastTodoWrite, 0);
    assert.equal(todo.buildPromptAddendum(), undefined);
    assert.equal(todo.getSnapshot().todos[0].content, "task");
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("B09 original task subscription and agent filter retain foreign owner and reject bad snapshot formats", async () => {
  const { BackgroundTaskRuntime } = await import("../../src/task/runtime/BackgroundTaskRuntime.js");
  const { JsonFileBackgroundTaskSnapshotStore } = await import("../../src/task/storage/BackgroundTaskSnapshotStore.js");
  const root = await mkdtemp(join(tmpdir(), "B-task-methods-"));
  const exits = [deferred<{ exitCode: number | null; exitSignal: NodeJS.Signals | null }>(), deferred<{ exitCode: number | null; exitSignal: NodeJS.Signals | null }>()];
  const signals: NodeJS.Signals[][] = [[], []];
  let started = 0;
  const runtime = new BackgroundTaskRuntime({ shell: { async start() {
    const index = started++;
    return { exit: exits[index].promise, terminate(signal) { signals[index].push(signal); exits[index].resolve({ exitCode: null, exitSignal: signal }); } };
  } } });
  try {
    let removedCount = 0, retainedCount = 0;
    const subscription = runtime.subscribeCompletionEvents(() => { removedCount++; });
    runtime.subscribeCompletionEvents(() => { retainedCount++; });
    const own = await runtime.start({ command: "own", cwd: root, agentId: "own", sessionId: "s" });
    const foreign = await runtime.start({ command: "foreign", cwd: root, agentId: "foreign", sessionId: "other" });
    subscription.dispose(); subscription.dispose();
    await runtime.killForAgent("own");
    assert.equal(runtime.get(own.taskId)?.status, "cancelled");
    assert.equal(runtime.get(foreign.taskId)?.status, "running");
    assert.deepEqual(signals, [["SIGTERM"], []]);
    exits[1].resolve({ exitCode: 0, exitSignal: null }); await runtime.waitFor(foreign.taskId);
    assert.equal(removedCount, 0); assert.equal(retainedCount, 2); assert.equal(subscription.active, false);
    const path = join(root, "tasks.json");
    for (const payload of ["{broken", JSON.stringify({ version: 2, tasks: [] }), JSON.stringify({ version: 1, tasks: [{}] })]) {
      await writeFile(path, payload);
      assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({ filePath: path }), /valid JSON|unsupported schema|invalid task/);
      assert.equal(await readFile(path, "utf8"), payload);
    }
  } finally {
    for (const exit of exits) exit.resolve({ exitCode: 0, exitSignal: null });
    await runtime.dispose(); await rm(root, { recursive: true, force: true });
  }
});

test("B01 B05 public loop unsubscribe and runner read-state delegation retain original capability", async () => {
  const { AgentLoop } = await import("../../src/agent/loop/AgentLoop.js");
  const { createSidecarAgentTurnCapabilities } = await import("../../src/agent/runtime/createSidecarAgentTurnCapabilities.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  const { TurnRunner } = await import("../../src/agent/turn/TurnRunner.js");
  const { InMemoryTranscriptWriter } = await import("../../src/session/transcript/InMemoryTranscriptWriter.js");
  const config = { provider: "fixture", model: "fixture", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }), agentLoop: { preset: "minimal" as const } };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    toolExecution: { list: () => [], executeAll: async () => [] }, model: {
      prepare: async ({ request }) => ({ request, provider: "fixture", model: "fixture" }),
      async *stream() { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; },
    } } }));
  let notifications = 0;
  const unsubscribe = loop.subscribeUnitEvents(() => { notifications++; });
  const run = async (turnId: string) => { for await (const _ of loop.run({ turn: { sessionId: "s", turnId, messages: [text("input")] } })) {} };
  try {
    await run("first"); assert.ok(notifications > 0);
    unsubscribe(); unsubscribe(); const before = notifications;
    await run("second"); assert.equal(notifications, before);
  } finally { unsubscribe(); }
  const seeded: unknown[] = [];
  const writer = new InMemoryTranscriptWriter();
  const borrowedLoop = { snapshotFileState: () => ({ allowedReadFiles: ["original"] }),
    async seedReadState(path: string, mtime: number) { seeded.push([path, mtime]); return { applied: true }; },
    async *run() { throw new Error("snapshot and seed must not run model"); } };
  const runner = new TurnRunner(borrowedLoop, writer);
  const state = runner.snapshotFileState(); state.allowedReadFiles!.push("caller");
  assert.deepEqual(runner.snapshotFileState(), { allowedReadFiles: ["original"] });
  assert.deepEqual(await runner.seedReadState("original", 123), { applied: true });
  assert.deepEqual(seeded, [["original", 123]]);
  assert.ok(runner.snapshotForRuntimeReload().runtimeContext);
  const unavailable = new TurnRunner({ ...borrowedLoop, seedReadState: undefined }, writer);
  await assert.rejects(unavailable.seedReadState("original", 123), { code: "CAPABILITY_UNAVAILABLE" });
  await runner.dispose(); await unavailable.dispose();
});

function observed() {
  const scope = { projectId: "project", sessionId: "session", actorId: "actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "turn", operationId: "parent" }, store);
  const query = createEntityQuery({ async authorize(input) {
    if (input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) throw new Error("forbidden");
    return scope;
  }, async resolve(selected) { return [store.source(selected)]; } });
  return { scope, store, observation, query };
}

test("B03 reserve spans original host save, projection recovery retains receipt and never saves again", async () => {
  const f = observed(), entered = deferred(), release = deferred();
  const context = new ContextStore([text("original")], f.observation);
  let saves = 0;
  const input: AgentLoopInput = { turn: { sessionId: "session", turnId: "turn", messages: [text("original")] }, host: {
    persistence: { async commitMessage(_message, operationId) {
      saves++; entered.resolve(); await release.promise;
      return { receiptId: "receipt", operationId, owner: "transcript", confirmation: "entries", entries: [{ entryId: "entry", sequence: 1, recordKind: "user_message" }] };
    } } } };
  bindLoopContext(input, context);
  const pending = persistLoopMessage(input, text("saved"));
  await entered.promise;
  assert.throws(() => context.apply({ type: "append", messages: [text("conflict")] }, { operationId: "foreign", actor: "plugin", reason: "late" }, 0), /reserved/);
  assert.equal(context.snapshot().revision, 0);
  release.resolve(); const receipt = await pending;
  const originalApply = context.apply.bind(context); let reject = true;
  context.apply = (...args) => { if (reject) { reject = false; throw new Error("projection interrupted"); } return originalApply(...args); };
  assert.throws(() => appendLoopContext(input, [], [text("saved")], "test"), /projection interrupted/);
  assert.deepEqual(recoverCommittedProjection(input), [text("original"), text("saved")]);
  assert.equal(saves, 1); assert.equal(context.receipts()[0].commitReceiptId, receipt.receiptId);
  const page = await f.query({ ...f.scope, entityType: "context", operationId: receipt.operationId });
  assert.equal(page.records.length, 1);
  assert.equal((page.records[0].data.entityChange as { afterRevision: number }).afterRevision, 1);
  await assert.rejects(f.query({ projectId: "project", sessionId: "foreign" }), /forbidden/);
});

test("B03 compaction preserves all ordered sources and failed save leaves original Context untouched", async () => {
  const f = observed(), context = new ContextStore([text("one"), text("two")], f.observation);
  const input: AgentLoopInput = { turn: { sessionId: "session", turnId: "turn", messages: [] } };
  bindLoopContext(input, context);
  await assert.rejects(commitContextCompaction(input, [text("summary")], async () => { throw new Error("write failed"); }, "compact"), /write failed/);
  assert.equal(context.snapshot().revision, 0);
  await commitContextCompaction(input, [text("summary")], async operationId => ({ receiptId: "compact", operationId, owner: "transcript", confirmation: "entries", entries: [] }), "compact");
  assert.equal(context.snapshot().revision, 1);
  assert.equal(context.receipts()[0].sources[0].sources.length, 2);
  assert.deepEqual(context.messages(), [text("summary")]);
  assert.equal(context.receipts()[0].removed.length, 2);
});

test("B02 missing API version fails before create; disposal during creation releases late instance exactly once", async () => {
  const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };
  let creates = 0, releases = 0;
  const dependencies = { now: () => new Date(), services: {} as never, options: [], emitStatus: async () => { throw new Error("unexpected"); } };
  const invalid = new LoopPluginRuntime(dependencies, [{ id: "bad", apiVersion: 1 as never, create: () => { creates++; return {}; } }]);
  await assert.rejects(invalid.initialize(input), /apiVersion/); assert.equal(creates, 0); await invalid.dispose();
  const entered = deferred(), finish = deferred<{}>();
  const runtime = new LoopPluginRuntime(dependencies, [{ id: "late", apiVersion: 2, create: async () => { entered.resolve(); await finish.promise; return { dispose() { releases++; } }; } }]);
  const initializing = runtime.initialize(input); const rejected = assert.rejects(initializing, /closed|create/);
  await entered.promise; await runtime.dispose(); finish.resolve({}); await rejected;
  await new Promise(resolve => setImmediate(resolve)); await runtime.dispose(); assert.equal(releases, 1);
});

test("B15 public runTaskNow uses the bound business clock without comparing to an unrelated system clock", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-clock-"));
  const runtime = new CronRuntime({ pilotHome: root, projectKey: root, config: { ...defaultCronConfig(), enabled: true }, skipToolCreation: true,
    now: () => new Date("2030-01-01T00:00:00Z") });
  runtime.bindAgentGateway({ async *submitTurn() { yield { type: "turn_completed", usage: {}, resultType: "success", finishReason: "completed" }; }, async abortTurn() {}, async closeSession() {} });
  try {
    const { task } = await runtime.createTask({ message: "manual", schedule: { type: "delay", amount: 1, unit: "minute" } });
    assert.equal((await runtime.runTaskNow({ taskId: task.taskId })).started, true);
  } finally { await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B04 advisory capture failure preserves a successful real Loop turn and filters fork carryover", async () => {
  const { AgentLoop } = await import("../../src/agent/loop/AgentLoop.js");
  const { createSidecarAgentTurnCapabilities } = await import("../../src/agent/runtime/createSidecarAgentTurnCapabilities.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  const captured: unknown[] = [];
  const context = new DefaultContextRuntime({ projectRoot: "/tmp/project", memoryResolver: {
    async retrieve() { throw new Error("optional recall unavailable"); },
    async captureTurn(input) { captured.push(structuredClone(input)); throw new Error("optional capture unavailable"); },
  } });
  const config = { provider: "fixture", model: "fixture", cwd: "/tmp/project", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp/project", canPrompt: false }), agentLoop: { preset: "minimal" as const } };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { context,
    ports: { toolExecution: { list: () => [], executeAll: async () => [] }, model: {
      prepare: async ({ request }) => ({ request, provider: "fixture", model: "fixture" }),
      async *stream() { yield { type: "text_delta", text: "confirmed" }; yield { type: "message_end", finishReason: "stop" }; },
    } } }));
  try {
    const events = [];
    for await (const event of loop.run({ turn: { sessionId: "session", turnId: "turn", messages: [text("input")] } })) events.push(event);
    assert.equal(events.find(event => event.type === "turn_completed")?.result.type, "success");
    assert.equal(captured.length, 1);
    const carried = { ...text("foreign inherited"), metadata: { forkCarryover: { sourceSessionId: "parent" } } };
    await context.captureTurn({ sessionId: "child", turnId: "child-turn", messages: [carried, text("child fact")], errored: false });
    assert.deepEqual((captured[1] as { messages: unknown[] }).messages, [text("child fact")]);
    assert.equal((captured[1] as { sessionId: string }).sessionId, "child");
  } finally { context.dispose(); }
});

test("B04 native memory session deletion preserves other session pending facts", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-memory-scope-"));
  const service = new EdgeClawMemoryService({ workspaceDir: root, rootDir: root });
  try {
    service.captureTurn([{ role: "user", content: "first" }], { sessionKey: "first" });
    service.captureTurn([{ role: "user", content: "second" }], { sessionKey: "second" });
    service.clearSession("first");
    assert.equal(service.repository.listUnindexedL0BySession("first").length, 0);
    assert.equal(service.repository.listUnindexedL0BySession("second").length, 1);
  } finally { service.close(); await rm(root, { recursive: true, force: true }); }
});

test("B16 native authoritative stores reject future and corrupt files instead of presenting empty current state", async () => {
  const root = await mkdtemp(join(tmpdir(), "B-always-format-"));
  try {
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: root, projectKey: root });
    for (const [path, read] of [
      [storage.paths.cycleIndexFile, () => storage.cycleStore.getRecord("cycle")],
      [storage.paths.planIndexFile, () => storage.planStore.readIndex()],
      [storage.paths.stateFile, () => storage.stateStore.read(new Date())],
    ] as const) {
      await mkdir(dirname(path), { recursive: true });
      for (const invalid of ['{"schemaVersion":999,"cycles":[],"plans":[]}', '{"schemaVersion":1,']) {
        await writeFile(path, invalid);
        await assert.rejects(read(), /invalid|unsupported|corrupt|schema|JSON/i);
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("B16 concurrent public apply admits one effect even when both callers read the same active cycle", async () => {
  const { createStandaloneAlwaysOnControl } = await import("../../src/always-on/runtime/createApplyHandler.js");
  const { SessionConfigOverrides } = await import("../../src/always-on/runtime/SessionConfigOverrides.js");
  const root = await mkdtemp(join(tmpdir(), "B-apply-race-"));
  const project = join(root, "project"), workspace = join(root, "workspace");
  await mkdir(project); await mkdir(workspace);
  const native = createNativeAlwaysOnProjectStorageProvider();
  const storage = native.create({ pilotHome: root, projectKey: project });
  await storage.cycleStore.create({ runId: "original", projectKey: project, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "original", "cycle", new Date());
  const bothRead = deferred(), release = deferred(), entered = deferred();
  let reads = 0, submits = 0;
  const provider = { ...native, create(input: Parameters<typeof native.create>[0]) {
    const selected = native.create(input), read = selected.cycleStore.getRecord.bind(selected.cycleStore);
    selected.cycleStore.getRecord = async id => {
      const result = await read(id);
      if (++reads <= 2) { if (reads === 2) bothRead.resolve(); await bothRead.promise; }
      return result;
    };
    return selected;
  } };
  const make = () => createStandaloneAlwaysOnControl({ pilotHome: root, alwaysOnStorageProvider: provider,
    sessionOverrides: new SessionConfigOverrides(), agentGateway: { async *submitTurn() {
      submits++; entered.resolve(); await release.promise;
      yield { type: "turn_completed" as const, usage: {}, resultType: "success" as const, finishReason: "completed" };
    }, async closeSession() {}, async abortTurn() {} } });
  const input = { projectKey: project, workCycleId: "cycle", projectName: "project" };
  const pending = [make().applyCycle(input), make().applyCycle(input)];
  try {
    await entered.promise;
    await Promise.race([Promise.race(pending), new Promise(resolve => setTimeout(resolve, 100))]);
    assert.equal(submits, 1, "one original cycle cannot dispatch two concurrent apply effects");
  } finally {
    release.resolve(); await Promise.allSettled(pending); await rm(root, { recursive: true, force: true });
  }
});

for (const ackLoss of [false, true]) test(`B05 current stdio persist_message retains native receipt without resending after ack loss=${ackLoss}`, async () => {
  const { createAgentProjectSessionStorage } = await import("../../src/session/storage/ProjectSessionStorage.js");
  const { commitTranscript } = await import("../../src/agent/runtime/context/CommitReceipt.js");
  const { classifyDurableMessageEntry } = await import("../../src/session/transcript/TranscriptEntry.js");
  const { resolveAgentLoopDeploymentProfile, createAgentLoopDeploymentFactory } = await import("../../src/agent/modules/transport/AgentLoopDeploymentProfile.js");
  const { createSidecarModuleComposition } = await import("../../src/agent/modules/transport/sidecarHostModulePorts.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  const root = await mkdtemp(join(tmpdir(), "B-stdio-receipt-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  const childEnv = { ...process.env };
  for (const key of ["PILOTDECK_AGENT_LOOP_FACTORY", "PILOTDECK_AGENT_LOOP_SIDECAR_PATH", "PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND", "PILOTDECK_AGENT_LOOP_TRANSPORT"]) delete childEnv[key];
  const profile = resolveAgentLoopDeploymentProfile({ env: childEnv });
  assert.equal(profile.transport, "stdio");
  let sends = 0, calls = 0, writes = 0;
  let committed: { operationId: string; message: import("../../src/model/index.js").CanonicalMessage; receipt: import("../../src/agent/runtime/context/CommitReceipt.js").CommitReceipt } | undefined;
  const factory = createAgentLoopDeploymentFactory(profile);
  const runner = factory({ config: { provider: "fixture", model: "m", cwd: root, permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    sidecarModules: createSidecarModuleComposition({ model: {
      async prepare({ request }) { return { request, provider: "fixture", model: "m" }; },
      async *stream() { sends++; yield { type: "text_delta", text: "original assistant" }; yield { type: "message_end", finishReason: "stop" }; },
    }, toolExecution: { list: () => [], executeAll: async () => [] } }) });
  const save = (message: import("../../src/model/index.js").CanonicalMessage, operationId: string) => commitTranscript(storage.transcript, operationId, message,
    async () => { writes++; await storage.transcript.recordDurableMessage("session", "turn", message); },
    { sessionId: "session", turnId: "turn", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] });
  try {
    await storage.transcript.recordSessionEvent("session", "turn", { type: "turn_started" });
    const iterator = runner.run({ turn: { sessionId: "session", turnId: "turn", messages: [text("input")] },
      execution: { identity: { runId: "run", operationId: "turn" } },
      host: { persistence: { async commitMessage(message, operationId) {
        calls++; const receipt = await save(message, operationId);
        committed = { operationId, message: structuredClone(message), receipt };
        if (ackLoss) throw Object.assign(new Error("host receipt response lost after append"), { code: "AGENT_LOOP_RESULT_UNKNOWN", outcome: "result_unknown" });
        return receipt;
      } } } });
    let result: unknown, failure: unknown;
    try { while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } } }
    catch (error) { failure = error; }
    assert.ok(committed); assert.equal(calls, 1); assert.equal(writes, 1); assert.equal(sends, 1);
    const entries = await storage.transcript.queryCommitEntries!(committed.operationId);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].runtimeCommit?.receiptId, committed.receipt.receiptId);
    assert.deepEqual(await save(committed.message, committed.operationId), committed.receipt);
    assert.equal(writes, 1, "owner reconciliation confirms the original append without another write");
    if (ackLoss) assert.match(JSON.stringify(result) + String(failure), /result_unknown|AGENT_LOOP_RESULT_UNKNOWN/i);
    else { assert.equal(failure, undefined); assert.equal((result as { result: { type: string } }).result.type, "success"); }
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

for (const mode of ["success", "failed", "unknown", "truncated", "disconnect"] as const) test(`B16 native apply ${mode} retains original status and releases the project lock`, async () => {
  const { createStandaloneAlwaysOnControl } = await import("../../src/always-on/runtime/createApplyHandler.js");
  const { SessionConfigOverrides } = await import("../../src/always-on/runtime/SessionConfigOverrides.js");
  const { access } = await import("node:fs/promises");
  const root = await mkdtemp(join(tmpdir(), "B-native-apply-"));
  const project = join(root, "project"), workspace = join(root, "workspace");
  await mkdir(project); await mkdir(workspace);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: root, projectKey: project });
  await storage.cycleStore.create({ runId: "original", projectKey: project, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "original", "cycle", new Date());
  const f = observed(); let submits = 0;
  const control = createStandaloneAlwaysOnControl({ pilotHome: root, entityObservationSink: f.store,
    sessionOverrides: new SessionConfigOverrides(), onTurnEvent() { throw new Error("optional observer failure"); },
    agentGateway: { async *submitTurn() {
      submits++; yield { type: "turn_started" as const, runId: "original-apply" };
      if (mode === "disconnect") throw new Error("connection lost after effect");
      if (mode === "truncated") return;
      if (mode === "unknown") { yield { type: "error" as const, code: "result_unknown", message: "unknown", recoverable: false }; return; }
      yield { type: "turn_completed" as const, usage: {}, resultType: mode === "success" ? "success" as const : "error" as const,
        finishReason: mode === "success" ? "completed" : "model_error" };
    }, async closeSession() {}, async abortTurn() {} } });
  try {
    const input = { projectKey: project, workCycleId: "cycle", projectName: "project" };
    const result = await control.applyCycle(input);
    const unknown = ["unknown", "truncated", "disconnect"].includes(mode);
    assert.equal(result.error?.code, unknown ? "result_unknown" : mode === "failed" ? "model_error" : undefined);
    assert.equal((await storage.cycleStore.getRecord("cycle"))?.status, unknown ? "result_unknown" : "active");
    await assert.rejects(access(storage.paths.discoveryLockFile), { code: "ENOENT" });
    assert.equal(f.store.query({ projectId: project, sessionId: result.sessionKey, entityType: "always-on.phase" }).records.length, 1);
    if (unknown) { assert.equal((await control.applyCycle(input)).error?.code, "result_unknown"); assert.equal(submits, 1); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("B05 current stdio cancel waits for original tool and receipt drain before terminal", async () => {
  const { createAgentProjectSessionStorage } = await import("../../src/session/storage/ProjectSessionStorage.js");
  const { commitTranscript } = await import("../../src/agent/runtime/context/CommitReceipt.js");
  const { classifyDurableMessageEntry } = await import("../../src/session/transcript/TranscriptEntry.js");
  const { resolveAgentLoopDeploymentProfile, createAgentLoopDeploymentFactory } = await import("../../src/agent/modules/transport/AgentLoopDeploymentProfile.js");
  const { createSidecarModuleComposition } = await import("../../src/agent/modules/transport/sidecarHostModulePorts.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  const root = await mkdtemp(join(tmpdir(), "B-stdio-drain-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  const toolEntered = deferred(), toolRelease = deferred(), saveEntered = deferred(), saveRelease = deferred();
  const controller = new AbortController(); let tools = 0, sends = 0, done = false, saves = 0;
  const factory = createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} }));
  const runner = factory({ config: { provider: "fixture", model: "m", cwd: root, permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) }, sidecarModules: createSidecarModuleComposition({
    model: { async prepare({ request }) { return { request, provider: "fixture", model: "m" }; }, async *stream() {
      sends++; yield { type: "tool_call_end", toolCall: { id: "effect", name: "effect", input: {} } };
      yield { type: "message_end", finishReason: "tool_call" };
    } }, toolExecution: { list: () => [{ name: "effect", description: "fixture", kind: "custom", inputSchema: { type: "object" },
      isReadOnly: () => true, isConcurrencySafe: () => true, async execute() { throw new Error("Port owns execution"); } }],
      async executeAll(calls) { tools++; toolEntered.resolve(); await toolRelease.promise;
        return calls.map(call => ({ type: "success" as const, toolCallId: call.id, toolName: call.name,
          content: [{ type: "text" as const, text: "original fact" }], startedAt: "now", completedAt: "now" })); }
    } }) });
  await storage.transcript.recordSessionEvent("session", "turn", { type: "turn_started" });
  const active = (async () => {
    const iterator = runner.run({ turn: { sessionId: "session", turnId: "turn", messages: [text("input")] },
      execution: { abortSignal: controller.signal, identity: { runId: "run", operationId: "turn" } },
      host: { persistence: { async commitMessage(message, operationId) {
        if (message.content.some(block => block.type === "tool_result")) { saveEntered.resolve(); await saveRelease.promise; }
        return commitTranscript(storage.transcript, operationId, message, async () => { saves++; await storage.transcript.recordDurableMessage("session", "turn", message); },
          { sessionId: "session", turnId: "turn", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] });
      } } } });
    while (true) { const next = await iterator.next(); if (next.done) return next.value; }
  })().finally(() => { done = true; });
  try {
    await toolEntered.promise; controller.abort("cancel original"); await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(done, false); toolRelease.resolve(); await saveEntered.promise;
    assert.equal(done, false, "the original tool result commit remains a completion barrier");
    saveRelease.resolve(); const result = await active;
    assert.equal(result.result.type, "aborted"); assert.equal(tools, 1); assert.equal(sends, 1); assert.equal(saves, 2);
    const entries = (await storage.events.read()).entries;
    assert.equal(entries.filter(entry => entry.type === "tool_result_message").length, 1);
    assert.equal(entries.filter(entry => entry.type === "tool_result_message" && entry.runtimeCommit?.receiptId).length, 1);
  } finally { toolRelease.resolve(); saveRelease.resolve(); await active.catch(() => {}); await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("B10 B11 native actions preserve projections on failed append and recover their original mutation queue", async () => {
  const { createAgentProjectSessionStorage } = await import("../../src/session/storage/ProjectSessionStorage.js");
  const { createNativeGoalRuntime } = await import("../../src/goal/runtime/NativeGoalRuntime.js");
  const { createNativePlanTodoRuntime } = await import("../../src/plan-todo/runtime/NativePlanTodoRuntime.js");
  const root = await mkdtemp(join(tmpdir(), "B-native-actions-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
  let rejectNext = false;
  storage.transcript.recordSessionEvent = async (...args) => {
    if (rejectNext) { rejectNext = false; throw new Error("append refused before save"); }
    return record(...args);
  };
  const goalRuntime = createNativeGoalRuntime({ sessionId: "session", transcript: storage.transcript, projections: storage.projections });
  const todoRuntime = createNativePlanTodoRuntime({ sessionId: "session", transcript: storage.transcript, projections: storage.projections });
  const goal = goalRuntime.forSession("session"), todo = todoRuntime.forSession("session");
  try {
    await record("session", "turn", { type: "turn_started" });
    assert.throws(() => todoRuntime.forSession("foreign"), /belongs/);
    await goal.create("original", { turnId: "turn" });
    for (const action of ["edit", "pause", "resume", "block", "complete", "clear"] as const) {
      const before = structuredClone(goal.getSnapshot());
      const update = { action, expectedRevision: before.revision, turnId: "turn",
        ...(action === "edit" ? { objective: "edited" } : {}), ...(action === "block" ? { blockedReason: "dependency" } : {}) };
      rejectNext = true; await assert.rejects(goal.update(update), /append refused/);
      assert.deepEqual(goal.getSnapshot(), before);
      const next = await goal.update(update);
      assert.equal(goal.getSnapshot().revision, before.revision + 1);
      assert.equal(next?.phase ?? null, action === "clear" ? null : action === "pause" ? "paused" : action === "block" ? "blocked" : action === "complete" ? "complete" : "active");
    }
    assert.equal(await goal.update({ action: "clear", turnId: "turn" }), null);
    await todo.markPlanApproved("approved", { turnId: "turn" });
    assert.ok(todo.blockingMessageFor("write_file", false));
    assert.equal(todo.blockingMessageFor("read_file", true), undefined);
    assert.equal(todo.blockingMessageFor("todo_write", false), undefined);
    assert.match(todo.buildPromptAddendum()!, /approved plan/i);
    for (const mutate of [
      () => todo.markPlanApproved("replacement", { turnId: "turn" }),
      () => todo.recordTodoWrite("- [ ] original", [{ id: "one", content: "original", status: "pending" }], { turnId: "turn" }),
      () => todo.writeTodos([{ id: "two", content: "merged", status: "in_progress" }], { turnId: "turn", merge: true }),
      () => todo.markToolProgressChanged("write_file", { turnId: "turn" }),
    ]) {
      const before = structuredClone(todo.getSnapshot());
      rejectNext = true; await assert.rejects(mutate(), /append refused/);
      assert.deepEqual(todo.getSnapshot(), before); await mutate();
    }
    assert.deepEqual(todo.getSnapshot().todos.map(item => item.id), ["one", "two"]);
    assert.equal(todo.blockingMessageFor("write_file", false), undefined);
    const beforeReads = (await storage.events.read()).entries.length;
    todo.getSnapshot(); todo.buildPromptAddendum(); goal.getSnapshot();
    assert.equal((await storage.events.read()).entries.length, beforeReads);
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("B17 Lifecycle wrapper keeps original async Hook ownership across complete collect cancel unsubscribe and dispose", async () => {
  const { CallbackHookExecutor, HookRuntime, AsyncHookRegistry } = await import("../../src/extension/index.js");
  const { LifecycleRuntime } = await import("../../src/lifecycle/index.js");
  const callbacks = new CallbackHookExecutor(), pending = new AsyncHookRegistry();
  callbacks.register("async", () => ({ type: "async" }));
  const hooks = new HookRuntime({ PermissionRequest: [{ hooks: [{ type: "callback", name: "async" }] }] },
    undefined, undefined, pending, undefined, undefined, undefined, callbacks);
  const runtime = new LifecycleRuntime(hooks);
  const observed: unknown[] = [];
  const subscription = runtime.subscribeHookExecutionEvents(event => observed.push(event));
  const dispatch = () => runtime.dispatch({ event: "PermissionRequest", baseInput: { sessionId: "session", cwd: process.cwd(), transcriptPath: "fixture" } });
  try {
    const first = (await dispatch()).pendingAsyncHooks![0].id;
    assert.ok(pending.list().some(item => item.id === first));
    assert.equal(runtime.completeAsyncHook(first, { output: { type: "sync", continue: false } }), true);
    const completed = runtime.collectAsyncHookResponses();
    assert.equal(completed.length, 1); assert.equal(completed[0].output.type, "sync");
    runtime.removeDeliveredAsyncHookResponses();
    assert.equal(runtime.cancelAsyncHook(first), false);
    const second = (await dispatch()).pendingAsyncHooks![0].id;
    assert.equal(runtime.cancelAsyncHook(second), true);
    assert.equal(runtime.completeAsyncHook(second), false);
    assert.deepEqual(runtime.collectAsyncHookResponses(), []);
    assert.ok(observed.length > 0);
    subscription.dispose(); subscription.dispose(); const count = observed.length;
    const third = (await dispatch()).pendingAsyncHooks![0].id;
    assert.equal(observed.length, count);
    const disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal); await disposal;
    assert.equal(runtime.completeAsyncHook(third), false);
    assert.equal(runtime.cancelAsyncHook(third), false);
    await assert.rejects(dispatch(), /disposed|drain|closed/i);
  } finally { subscription.dispose(); await runtime.dispose(); }
});
