import { assertCandidate, deferred } from "./B-support.js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
assertCandidate();

await import("../agent/runtime/context-store.spec.js");
await import("../agent/runtime/commit-receipt.spec.js");
await import("../agent/loop/phase1-plugin-lifecycle.spec.js");
await import("../agent/loop/loop-commit-units.spec.js");
await import("../agent/loop/phase-boundaries.spec.js");
await import("../agent/loop/B-phase2-request-provenance.spec.js");
await import("../agent/loop/provider-retry-prompt-snapshot.spec.js");
await import("../agent/sub/SubagentProviderRegistry.spec.js");
await import("../agent/sub/SubagentContinuationManager.spec.js");
await import("../agent/sub/OneShotSubagentPort.spec.js");
await import("../goal/goal-runtime.spec.js");
await import("../plan-todo/native-plan-todo-runtime.spec.js");
await import("../workflow/workflow-run.spec.js");
await import("../cron/cron-control-port.spec.js");
await import("../cron/cron-editing.spec.js");
await import("../cron/cron-agent-gateway-port.spec.js");
await import("../always-on/always-on-control-port.spec.js");
await import("../context/B-phase1-memory-model-call.spec.js");
await import("../context/B-phase1-memory-maintenance.spec.js");
await import("../context/B-phase1-memory-stage-close.spec.js");

test("B16 real native rerun abort drains original execution and fences unknown plan", async () => {
  const { createAlwaysOnRuntime } = await import("../../src/always-on/runtime/AlwaysOnRuntime.js");
  const { defaultAlwaysOnConfig } = await import("../../src/always-on/config/parseAlwaysOnConfig.js");
  const { createNativeAlwaysOnProjectStorageProvider } = await import("../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js");
  const { DiscoveryFire } = await import("../../src/always-on/runtime/DiscoveryFire.js");
  const root = await mkdtemp(join(tmpdir(), "B-rerun-native-"));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: root, projectKey: root });
  const workspace = join(storage.paths.snapshotsDir, "existing");
  await mkdir(workspace, { recursive: true });
  const now = new Date("2030-01-01T00:00:00Z");
  await storage.cycleStore.create({ runId: "initial", projectKey: root, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "initial", "cycle", now);
  await storage.stateStore.setActiveWorkCycleId("cycle", now);
  const planFilePath = await storage.planStore.writePlanMarkdown("plan", "# original plan");
  await storage.planStore.upsert({ id: "plan", title: "plan", createdAt: now.toISOString(), status: "ready", summary: "plan", rationale: "fixture", dedupeKey: "plan", sourceRunId: "initial", planFilePath });
  const entered = deferred(), aborted = deferred(), release = deferred();
  const channels: string[] = [], closed: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: root, projectKey: root, now: () => now, uuid: () => "rerun", skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    channels.push(input.channelKey);
    assert.equal(input.channelKey, "always-on/execute");
    entered.resolve(); await release.promise;
    yield { type: "error", code: "result_unknown", message: "aborted execution has unknown effect", recoverable: false };
  }, async abortTurn() { aborted.resolve(); }, async closeSession(input) { closed.push(input.sessionKey); } });
  try {
    let done = false;
    const running = runtime.rerunPlan({ projectKey: root, planId: "plan" }).then(value => { done = true; return value; });
    await entered.promise;
    const sessionKey = DiscoveryFire.deriveExecutionSessionKey(root, "rerun");
    assert.equal((await runtime.abortRun({ projectKey: root, sessionKey, reason: "operator" })).aborted, true);
    await aborted.promise; assert.equal(done, false);
    release.resolve(); const result = await running;
    assert.equal(result.error?.code, "result_unknown");
    assert.deepEqual(channels, ["always-on/execute"]);
    assert.ok(closed.includes(sessionKey));
    assert.equal((await storage.planStore.getRecord("plan"))?.status, "result_unknown");
    const again = await runtime.rerunPlan({ projectKey: root, planId: "plan" });
    assert.equal(again.error?.code, "result_unknown"); assert.equal(channels.length, 1);
    assert.equal((await runtime.abortRun({ projectKey: root, sessionKey })).aborted, false);
  } finally { release.resolve(); await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B15 native delete and invalid schedule retain original task identity and no duplicate close", async () => {
  const { CronRuntime } = await import("../../src/cron/runtime/CronRuntime.js");
  const { defaultCronConfig } = await import("../../src/cron/config/parseCronConfig.js");
  const root = await mkdtemp(join(tmpdir(), "B-cron-delete-"));
  const closed: string[] = [];
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: root, projectKey: root, skipToolCreation: true, now: () => new Date("2030-01-01T00:00:00Z") });
  runtime.bindAgentGateway({ async *submitTurn() { throw new Error("no dispatch expected"); }, async abortTurn() {}, async closeSession(input) { closed.push(input.sessionKey); } });
  try {
    await assert.rejects(runtime.createTask({ message: "invalid", schedule: { type: "not-supported" } as never }), TypeError);
    assert.equal((await runtime.listTasks({})).tasks.length, 0);
    const { task } = await runtime.createTask({ message: "task", schedule: { type: "delay", amount: 10, unit: "minute" } });
    assert.equal((await runtime.deleteTask({ taskId: task.taskId, stopRunning: true })).deleted, true);
    assert.equal((await runtime.deleteTask({ taskId: task.taskId, stopRunning: true })).deleted, false);
    assert.equal((await runtime.listTasks({})).tasks.length, 0);
    assert.equal(closed.length, 1);
  } finally { await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B15 active delete waits for original receiver and records one stopped run", async () => {
  const { CronRuntime } = await import("../../src/cron/runtime/CronRuntime.js");
  const { defaultCronConfig } = await import("../../src/cron/config/parseCronConfig.js");
  const root = await mkdtemp(join(tmpdir(), "B-cron-active-delete-"));
  const entered = deferred(), aborted = deferred(), release = deferred();
  const closed: string[] = [];
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: root, projectKey: root, skipToolCreation: true, now: () => new Date("2030-01-01T00:00:00Z") });
  runtime.bindAgentGateway({ async *submitTurn() {
    entered.resolve(); await release.promise;
    yield { type: "error", code: "agent_aborted", message: "stopped by operator", recoverable: false };
  }, async abortTurn() { aborted.resolve(); }, async closeSession(input) { closed.push(input.sessionKey); } });
  try {
    const { task } = await runtime.createTask({ message: "task", schedule: { type: "delay", amount: 10, unit: "minute" } });
    const immediate = await runtime.runTaskNow({ taskId: task.taskId });
    assert.equal(immediate.started, true);
    const ticking = runtime.runTickOnce();
    await entered.promise;
    const active = (await runtime.listTasks({})).tasks.find(value => value.taskId === immediate.taskId)!;
    assert.equal(active.status, "running");
    let done = false;
    const deleting = runtime.deleteTask({ taskId: active.taskId, stopRunning: true }).then(value => { done = true; return value; });
    await aborted.promise;
    assert.equal(done, false);
    assert.equal(closed.length, 0);
    release.resolve();
    const deleted = await deleting;
    await ticking;
    assert.equal(deleted.stoppedRunId, active.lastRunId);
    // The admitted once task removes itself during settlement, before delete resumes.
    assert.equal(deleted.deleted, false);
    const snapshot = await runtime.listTasks({ includeHistory: true });
    const runs = snapshot.recentRuns!.filter(value => value.taskId === active.taskId);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].outcome, "stopped");
    assert.equal(snapshot.tasks.some(value => value.taskId === active.taskId), false);
    assert.deepEqual(closed, [active.sessionKey]);
    assert.equal((await runtime.deleteTask({ taskId: active.taskId, stopRunning: true })).deleted, false);
    assert.deepEqual(closed, [active.sessionKey]);
  } finally { release.resolve(); await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B16 native workspace partial confirmation preserves original stores and releases phase bindings", async () => {
  const { createAlwaysOnRuntime } = await import("../../src/always-on/runtime/AlwaysOnRuntime.js");
  const { defaultAlwaysOnConfig } = await import("../../src/always-on/config/parseAlwaysOnConfig.js");
  const { createNativeAlwaysOnProjectStorageProvider } = await import("../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js");
  const { WorkspaceProviderRegistry } = await import("../../src/always-on/workspace/WorkspaceProviderRegistry.js");
  const { SnapshotCopyProvider } = await import("../../src/always-on/workspace/SnapshotCopyProvider.js");
  const { AlwaysOnRunContextRegistry } = await import("../../src/always-on/runtime/AlwaysOnRunContextRegistry.js");
  const { SessionConfigOverrides } = await import("../../src/always-on/runtime/SessionConfigOverrides.js");
  const { DiscoveryFire } = await import("../../src/always-on/runtime/DiscoveryFire.js");
  const root = await mkdtemp(join(tmpdir(), "B-workspace-partial-"));
  const project = join(root, "project"), pilotHome = join(root, "pilot");
  await mkdir(project); await writeFile(join(project, "original.txt"), "original workspace fact");
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome, projectKey: project });
  const now = new Date("2030-01-01T00:00:00Z");
  const planFilePath = await storage.planStore.writePlanMarkdown("plan", "# original plan");
  await storage.planStore.upsert({ id: "plan", title: "plan", createdAt: now.toISOString(), status: "ready", summary: "plan", rationale: "fixture", dedupeKey: "plan", sourceRunId: "initial", planFilePath });
  const registry = new WorkspaceProviderRegistry();
  registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
  const runContexts = new AlwaysOnRunContextRegistry(), sessionOverrides = new SessionConfigOverrides();
  const setActive = storage.stateStore.setActiveWorkCycleId.bind(storage.stateStore);
  let activeWrites = 0;
  storage.stateStore.setActiveWorkCycleId = async (id, at) => {
    await setActive(id, at); activeWrites++;
    throw Object.assign(new Error("original active-cycle write committed but confirmation lost"), { code: "result_unknown" });
  };
  let sequence = 0;
  const channels: string[] = [], closed: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome, projectKey: project,
    alwaysOnStorageProvider: { create: () => storage }, workspaceRegistry: registry, runContexts, sessionOverrides,
    now: () => now, uuid: () => `partial-${++sequence}`, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    channels.push(input.channelKey);
    assert.equal(input.channelKey, "always-on/workspace");
    assert.ok(runContexts.getWorkspace(input.sessionKey));
    assert.equal(sessionOverrides.get(input.sessionKey)?.cwd, project);
    yield { type: "turn_completed", resultType: "success", finishReason: "completed", usage: {} };
  }, async abortTurn() {}, async closeSession(input) { closed.push(input.sessionKey); } });
  try {
    const result = await runtime.rerunPlan({ projectKey: project, planId: "plan" });
    assert.equal(result.error?.code, "result_unknown");
    assert.equal(activeWrites, 1);
    assert.deepEqual(channels, ["always-on/workspace"]);
    const sessionKey = DiscoveryFire.deriveWorkspaceSessionKey(project, "partial-1");
    assert.deepEqual(closed, [sessionKey]);
    assert.deepEqual(runContexts.list(), []);
    assert.equal(sessionOverrides.get(sessionKey), undefined);
    const state = await storage.stateStore.read(now);
    assert.equal(state.lastFireOutcome, "result_unknown");
    const cycle = await storage.cycleStore.getRecord(state.activeWorkCycleId!);
    assert.equal(cycle?.status, "active");
    assert.equal(cycle?.createdByRunId, "partial-1");
    assert.equal(await readFile(join(cycle!.workspace.cwd, "original.txt"), "utf8"), "original workspace fact");
    const history = (await readFile(storage.paths.runHistoryFile, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].outcome, "result_unknown");
    assert.equal((await storage.planStore.getRecord("plan"))?.status, "ready");
  } finally { await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});

test("B16 abort maps original active phase identities and native apply without weakening run fences", async () => {
  const { createAlwaysOnRuntime } = await import("../../src/always-on/runtime/AlwaysOnRuntime.js");
  const { defaultAlwaysOnConfig } = await import("../../src/always-on/config/parseAlwaysOnConfig.js");
  const { createNativeAlwaysOnProjectStorageProvider } = await import("../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js");
  const { AlwaysOnRunContextRegistry } = await import("../../src/always-on/runtime/AlwaysOnRunContextRegistry.js");
  const { DiscoveryFire } = await import("../../src/always-on/runtime/DiscoveryFire.js");
  const root = await mkdtemp(join(tmpdir(), "B-phase-abort-"));
  const project = join(root, "project"), workspace = join(root, "workspace");
  await mkdir(project); await mkdir(workspace);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: root, projectKey: project });
  const now = new Date("2030-01-01T00:00:00Z");
  await storage.cycleStore.create({ runId: "initial", projectKey: project, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "initial", "cycle", now);
  const contexts = new AlwaysOnRunContextRegistry(), entered = deferred(), release = deferred();
  const aborts: Array<{ sessionKey: string; runId?: string }> = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: root, projectKey: project, runContexts: contexts,
    now: () => now, uuid: () => "apply-run", skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    assert.equal(input.runId, "apply-run.apply"); entered.resolve(); await release.promise;
    yield { type: "error", code: "agent_aborted", message: "apply stopped", recoverable: false };
  }, async abortTurn(input) { aborts.push(input); if (input.runId === "apply-run.apply") release.resolve(); }, async closeSession() {} });
  try {
    const derive = { discovery: DiscoveryFire.deriveDiscoverySessionKey, workspace: DiscoveryFire.deriveWorkspaceSessionKey,
      execution: DiscoveryFire.deriveExecutionSessionKey, report: DiscoveryFire.deriveReportSessionKey };
    for (const kind of ["discovery", "workspace", "execution", "report"] as const) {
      const sessionKey = derive[kind](project, "parent");
      contexts.register({ kind, sessionKey, runId: "parent", projectKey: project, paths: storage.paths } as Parameters<typeof contexts.register>[0]);
      const result = await runtime.abortRun({ projectKey: project, sessionKey });
      assert.equal(result.runId, "parent"); assert.equal(result.aborted, true);
      assert.equal(aborts.at(-1)?.runId, `parent.${kind === "execution" ? "execute" : kind}`);
      contexts.unregister(sessionKey);
    }
    const applying = runtime.applyCycle({ projectKey: project, workCycleId: "cycle", projectName: "project" });
    await entered.promise;
    const sessionKey = DiscoveryFire.deriveApplySessionKey(project, "apply-run");
    assert.equal(contexts.get(sessionKey), undefined, "apply is owned by the original control run, not an execution context");
    const result = await runtime.abortRun({ projectKey: project, sessionKey });
    assert.equal(result.runId, "apply-run"); assert.equal(result.aborted, true);
    assert.equal(aborts.at(-1)?.runId, "apply-run.apply");
    await applying;
    const count = aborts.length;
    assert.equal((await runtime.abortRun({ projectKey: project, sessionKey })).aborted, false);
    assert.equal(aborts.length, count);
  } finally { release.resolve(); await runtime.stop(); await rm(root, { recursive: true, force: true }); }
});
