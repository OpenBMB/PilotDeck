import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { WorkflowRun } from "../../src/workflow/runtime/WorkflowRun.js";
import { JsonlWorkflowEventStore } from "../../src/workflow/storage/JsonlWorkflowEventStore.js";
import { BackgroundTaskRuntime } from "../../src/task/runtime/BackgroundTaskRuntime.js";
import { JsonFileBackgroundTaskSnapshotStore } from "../../src/task/storage/BackgroundTaskSnapshotStore.js";
import { CronRuntime } from "../../src/cron/runtime/CronRuntime.js";
import { defaultCronConfig } from "../../src/cron/config/parseCronConfig.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { assertCandidate } from "./B-support.js";
import { createNativeAlwaysOnProjectStorageProvider } from "../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js";
import { createStandaloneAlwaysOnControl } from "../../src/always-on/runtime/createApplyHandler.js";
import { SessionConfigOverrides } from "../../src/always-on/runtime/SessionConfigOverrides.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { createNativeGoalRuntime } from "../../src/goal/runtime/NativeGoalRuntime.js";
import { createNativePlanTodoRuntime } from "../../src/plan-todo/runtime/NativePlanTodoRuntime.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

assertCandidate();
const [mode, root] = process.argv.slice(2);
if (mode.endsWith("interrupt")) setInterval(() => {}, 1000);
await mkdir(root, { recursive: true });
const ready = (data: object) => process.stdout.write(`B_READY ${JSON.stringify(data)}\n`);
const effect = () => appendFile(join(root, "effects"), "effect\n");
const entities = new RuntimeEntityStore();
const observation = new RuntimeObservation({ projectId: root, sessionId: "s", actorId: "actor", operationId: "original" }, entities);

if (mode.startsWith("domain-")) {
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "domain-session" });
  if (mode === "domain-restore") await storage.restore();
  else await storage.transcript.recordSessionEvent("domain-session", "turn", { type: "turn_started" });
  const goal = createNativeGoalRuntime({ sessionId: "domain-session", transcript: storage.transcript, projections: storage.projections }).forSession("domain-session");
  const todo = createNativePlanTodoRuntime({ sessionId: "domain-session", transcript: storage.transcript, projections: storage.projections }).forSession("domain-session");
  if (mode === "domain-write") {
    await goal.create("Durable objective", { turnId: "turn" });
    await goal.update({ action: "pause", expectedRevision: 1, turnId: "turn" });
    await todo.markPlanApproved("Durable plan", { turnId: "turn" });
    await todo.writeTodos([{ id: "one", content: "First", status: "pending" }], { turnId: "turn", merge: false });
    await todo.writeTodos([{ id: "two", content: "Second", status: "in_progress" }], { turnId: "turn", merge: true });
    await todo.markToolProgressChanged("write_file", { turnId: "turn" });
  }
  const before = await readTranscript(storage.transcriptPath);
  const snapshots = { goal: goal.getSnapshot(), todo: todo.getSnapshot(), addendum: todo.buildPromptAddendum() };
  goal.getSnapshot(); todo.getSnapshot(); todo.buildPromptAddendum();
  assertEqualEntries(before.entries, (await readTranscript(storage.transcriptPath)).entries);
  ready({ ...snapshots, entryCount: before.entries.length });
  await storage.dispose();
} else if (mode.startsWith("compact-")) {
  const [phase, scenario] = mode.slice(8).split(":");
  process.env.PILOTDECK_COMPACTION_RECOVERY_SCENARIO = scenario;
  process.argv = [process.execPath, process.argv[1], phase, root];
  await import("../agent/session/native-compaction-process-recovery-worker.js");
  ready({ report: JSON.parse(await readFile(join(root, `${scenario}.${phase}.report.json`), "utf8")) });
} else if (mode.startsWith("workflow")) {
  const store = new JsonlWorkflowEventStore({ directory: join(root, "workflow") });
  const adapter = { async execute() {
    await effect();
    if (mode === "workflow-interrupt") { ready({ stage: "effect-applied" }); await new Promise(() => {}); }
    return { outcome: "completed" as const, output: { saved: true } };
  } };
  if (mode === "workflow-restore") {
    const run = await WorkflowRun.restore({ runId: "run", ownerId: "owner", eventStore: store, adapter, observation });
    let startRejected = false;
    try { await run.start(); } catch { startRejected = true; }
    ready({ snapshot: run.getSnapshot(), events: await store.read("run"), startRejected, effects: await readFile(join(root, "effects"), "utf8") });
    await run.dispose();
  } else {
    const run = await WorkflowRun.create({ runId: "run", ownerId: "owner", definition: { id: "definition", version: "1", steps: [{ id: "step" }] }, input: {}, eventStore: store, adapter, observation });
    await run.start();
    ready({ snapshot: run.getSnapshot() }); await run.dispose();
  }
} else if (mode.startsWith("task")) {
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(root, "tasks.json") });
  let spawns = 0;
  const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, "output"), observation,
    shell: mode === "task-restore" ? { async start() { spawns++; throw new Error("restoration must not spawn"); } }
      : mode === "task-interrupt" ? { async start(request) { await effect(); request.onStdout?.("original-output");
        return { exit: new Promise(() => {}), terminate() {} }; } } : undefined });
  if (mode === "task-restore") {
    const tasks = runtime.list();
    const results = await Promise.all(tasks.map(task => runtime.wait(task.taskId)));
    ready({ tasks, results, spawns, output: tasks.map(task => runtime.getOutput(task.taskId, 0)), entities: entities.query({ projectId: root, sessionId: "s", entityType: "task" }) });
    await runtime.dispose();
  } else {
    const command = "printf original-output";
    const task = await runtime.start({ command, cwd: root, sessionId: "s" });
    if (mode === "task-interrupt") {
      const timer = setInterval(async () => {
        if (runtime.getOutput(task.taskId, 0).totalBytes > 0) { clearInterval(timer); await store.flush(); ready({ task: runtime.get(task.taskId) }); }
      }, 20);
      await new Promise(() => {});
    } else { await runtime.waitFor(task.taskId); await store.flush(); ready({ task: runtime.get(task.taskId) }); await runtime.dispose(); }
  }
} else if (mode.startsWith("cron")) {
  let now = new Date("2026-10-23T00:00:00Z");
  const runtime = new CronRuntime({ pilotHome: root, projectKey: root, config: { ...defaultCronConfig(), enabled: true }, skipToolCreation: true,
    entityObservationSink: entities, now: () => now });
  let submits = 0;
  runtime.bindAgentGateway({ async *submitTurn() {
    submits++; await effect(); ready({ stage: "effect-applied" }); await new Promise(() => {});
    yield { type: "turn_completed" as const, usage: {}, resultType: "success" as const, finishReason: "completed" };
  }, async abortTurn() {}, async closeSession() {} });
  if (mode === "cron-interrupt") {
    await runtime.createTask({ message: "one effect", schedule: { type: "delay", amount: 1, unit: "minute" } });
    now = new Date("2026-10-23T00:02:00Z");
    await runtime.runTickOnce();
    await new Promise(() => {});
  } else {
    await runtime.start(); await runtime.runTickOnce();
    ready({ ...(await runtime.listTasks()), submits }); await runtime.stop();
  }
} else if (mode.startsWith("always-")) {
  const workspace = join(root, "workspace"), project = join(root, "project");
  await mkdir(workspace, { recursive: true }); await mkdir(project, { recursive: true });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: root, projectKey: project });
  if (mode === "always-interrupt") await storage.cycleStore.create({ runId: "original", projectKey: project, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "original", "cycle", new Date());
  let submits = 0;
  const control = createStandaloneAlwaysOnControl({ pilotHome: root, sessionOverrides: new SessionConfigOverrides(),
    entityObservationSink: entities,
    agentGateway: { async *submitTurn() { submits++; await effect();
      if (mode === "always-interrupt") { ready({ stage: "effect-applied" }); await new Promise(() => {}); }
      yield { type: "turn_completed" as const, usage: {}, resultType: "success" as const, finishReason: "completed" };
    }, async closeSession() {}, async abortTurn() {} } });
  const result = await control.applyCycle({ projectKey: project, workCycleId: "cycle", projectName: "project" });
  ready({ result, submits, cycle: await storage.cycleStore.getRecord("cycle") });
} else throw new Error(`Unknown worker mode ${mode}`);

function assertEqualEntries(before: unknown, after: unknown) {
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("Read-only domain queries changed durable facts");
}
