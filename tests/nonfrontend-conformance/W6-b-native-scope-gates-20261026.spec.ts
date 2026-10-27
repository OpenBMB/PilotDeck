import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { Dispatcher, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createNativePlanTodoRuntime } from "../../src/plan-todo/runtime/NativePlanTodoRuntime.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import type { ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";

test("B default providers and native session producers retain scope, commit identity and original drain", { timeout: 30000 }, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "scope-gates-"));
  const home = join(root, "home"), project = join(root, "project"), otherProject = join(root, "other-project");
  for (const path of [home, project, otherProject]) await mkdir(path);
  await writeFile(join(home, "pilotdeck.yaml"), JSON.stringify({ schemaVersion: 1,
    agent: { model: "w6/test", interactionProfile: "headless" }, modules: { skills: { enabled: false } },
    extension: { builtinPluginsEnabled: { funasr: false } },
    router: { stats: { enabled: false } }, model: { providers: { w6: { protocol: "openai",
      url: "http://127.0.0.1:1", apiKey: "fixture-only", retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { test: {} } } } } }));
  let sends = 0;
  const originalDispatcher = getGlobalDispatcher();
  class RefuseNetwork extends Dispatcher {
    dispatch(): boolean { sends++; throw new Error("No network authorized in scope gates"); }
  }
  setGlobalDispatcher(new RefuseNetwork());
  const local = createLocalGateway({ projectRoot: project, fallbackProjectRoot: project, pilotHome: home,
    env: { PILOT_HOME: home, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  const storages: Awaited<ReturnType<typeof local.registry.createPersistentSessionStorageAsync>>[] = [];
  let release: (() => void) | undefined;
  try {
    await local.ready;
    const runtime = local.registry.resolve(project);
    assert.equal(local.registry.resolve(project).modelProviders, runtime.modelProviders);
    const other = local.registry.resolve(otherProject);
    assert.notEqual(other.modelProviders, runtime.modelProviders);
    const lease = runtime.modelProviders.acquire("w6");
    release = lease.release;
    assert.equal(lease.provider.providerId, "w6");
    assert.equal(lease.provider.getProviderProtocol(), "openai");
    assert.equal(runtime.model.getProviderGeneration!("w6"), lease.generation);

    const rows: { sessionId: string; transcriptPath: string; records: readonly ModuleAssemblyRecord[];
      committed: { type: string; entryId: string; sequence: number; sessionId: string; turnId: string }[] }[] = [];
    for (const sessionId of ["scope-a", "scope-b"]) {
      const storage = await local.registry.createPersistentSessionStorageAsync(project, sessionId);
      storages.push(storage);
      await storage.restore();
      const assembly = storage.getModuleAssemblySnapshot!();
      for (const [moduleId, value] of [["AgentTranscriptWriter", storage.transcript], ["SessionProjectionDriver", storage.projections],
        ["SessionEventStore", storage.events], ["session.storage-runtime", storage], ["session.persistence.facade", storage.persistence]] as const) {
        const selected = assembly.bindings.filter(binding => binding.value === value && binding.record.moduleId === moduleId);
        assert.equal(selected.length, 1, moduleId);
        assert.ok(assembly.records.includes(selected[0]!.record));
        assert.deepEqual(selected[0]!.record.scope, { kind: "session", id: sessionId });
        assert.equal(selected[0]!.record.owner, "ProjectSessionStorage");
      }
      const plan = createNativePlanTodoRuntime({ sessionId, transcript: storage.transcript, projections: storage.projections, moduleAssembly: assembly });
      const selected = plan.getModuleAssemblySnapshot();
      for (const binding of assembly.bindings) assert.ok(selected.bindings.some(item => item.value === binding.value && item.record === binding.record));
      const consumer = selected.bindings.find(binding => binding.value === plan)!.record;
      for (const value of [storage.transcript, storage.projections]) {
        const producer = assembly.bindings.find(binding => binding.value === value)!.record;
        assert.ok(consumer.requires.some(edge => edge.providerId === producer.instanceId));
      }
      assert.throws(() => plan.forSession(sessionId === "scope-a" ? "scope-b" : "scope-a"), /belongs to/);
      const turnId = `turn-${sessionId}`;
      await storage.transcript.recordSessionEvent(sessionId, turnId, { type: "turn_started" });
      await plan.forSession(sessionId).markPlanApproved(`# ${sessionId}`, { turnId });
      await plan.forSession(sessionId).writeTodos([{ id: sessionId, content: sessionId, status: "in_progress" }], { turnId });
      const committed = (await storage.persistence.load()).entries;
      assert.deepEqual(committed.map(entry => entry.type), ["turn_started", "plan_todo_plan_changed", "plan_todo_written"]);
      assert.equal(new Set(committed.map(entry => entry.entryId)).size, 3);
      assert.ok(committed.every(entry => entry.sessionId === sessionId && entry.turnId === turnId));
      assert.deepEqual(plan.forSession(sessionId).getSnapshot().todos.map(todo => todo.id), [sessionId]);
      rows.push({ sessionId, transcriptPath: storage.transcriptPath, records: selected.records,
        committed: committed.map(entry => {
          assert.ok(entry.entryId);
          return { type: entry.type, entryId: entry.entryId, sequence: entry.sequence, sessionId: entry.sessionId, turnId: entry.turnId };
        }) });
    }
    assert.notEqual(storages[0]!.transcript, storages[1]!.transcript);
    assert.notEqual(storages[0]!.projections, storages[1]!.projections);
    assert.notEqual(storages[0]!.persistence, storages[1]!.persistence);
    assert.notEqual(storages[0]!.transcriptPath, storages[1]!.transcriptPath);
    for (let index = 0; index < storages.length; index++) {
      const storage = storages[index]!, row = rows[index]!;
      await storage.dispose();
      await storage.dispose();
      await assert.rejects(storage.transcript.recordSessionEvent(row.sessionId, "late", { type: "turn_started" }), /closed/);
      const before = await readFile(storage.transcriptPath), mtime = (await stat(storage.transcriptPath, { bigint: true })).mtimeNs;
      const cold = createAgentProjectSessionStorage({ projectRoot: project, pilotHome: home, sessionId: row.sessionId });
      try {
        const restored = await cold.restore();
        assert.deepEqual(restored.entries.map(entry => entry.entryId), row.committed.map(entry => entry.entryId));
        assert.deepEqual(await readFile(storage.transcriptPath), before);
        assert.equal((await stat(storage.transcriptPath, { bigint: true })).mtimeNs, mtime);
      } finally { await cold.dispose(); }
    }
    let drained = false;
    const draining = runtime.modelProviders.dispose();
    void draining.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(drained, false);
    assert.throws(() => runtime.modelProviders.acquire("w6"));
    assert.equal(runtime.modelProviders.dispose(), draining);
    lease.release();
    lease.release();
    await draining;
    assert.equal(drained, true);
    assert.throws(() => runtime.modelProviders.acquire("w6"));
    await local.dispose();
    assert.equal(sends, 0);
    await writeFile(join(process.env.W6_ARTIFACT_ROOT!, "observations.json"), JSON.stringify({ status: "EVIDENCE_READY", rows,
      defaultFactory: true, projectRegistriesDistinct: true, sameProjectRegistryRetained: true,
      originalLeaseHeldDrain: true, cachedRegistryDispose: true, lateAdmissionRefused: true,
      nativeSessionProducersDistinct: true, coldEntryIdsRetained: true, readOnlyColdRestore: true, sends,
      boundary: "Two native sessions and two default project registries;no actual model or tool/channel side effects;not complete resource graph" }, null, 2));
  } finally {
    release?.();
    try { for (const storage of storages) await storage.dispose(); await local.dispose(); }
    finally { setGlobalDispatcher(originalDispatcher); await rm(root, { recursive: true, force: true }); }
  }
});
