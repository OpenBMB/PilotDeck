import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { createProjectSessionDataPlane } from "../../src/session/storage/ProjectSessionDataPlane.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { nodeProjectSessionForkPort } from "../../src/session/fork/NodeProjectSessionForkPort.js";

test("A original native metadata/fork/file/question facts feed authorized typed queries across cold reopen", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-entity-native-"));
  const config = { projectRoot: root, pilotHome: root, sessionId: "s" };
  const scope = { projectId: "p", sessionId: "s" };
  const live = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, live);
  const storage = createAgentProjectSessionStorage({ ...config, observation });
  let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  try {
    await storage.restore();
    await storage.transcript.recordSessionMetadata("s", "meta", { title: "private title" });
    const cut = (await storage.events.read()).entries[0];
    const input = { projectRoot: root, pilotHome: root, sourceSessionId: "s", operationId: "fork-op", sourceStorage: storage,
      payload: { fromEntryId: cut.entryId!, resumeAt: false, restoreFiles: false },
      plan: { targetSessionId: "target", result: { newSessionKey: "target" } } };
    await nodeProjectSessionForkPort.prepareOperation!(input);
    await nodeProjectSessionForkPort.fork({ ...input, targetSessionId: "target",
      sourcePosition: { entryId: cut.entryId!, sequence: cut.sequence }, entries: [{ ...cut, sessionId: "target" }] });
    await nodeProjectSessionForkPort.completeOperation!({ ...input, result: { newSessionKey: "target" } });
    const file = join(root, "note"); await writeFile(file, "before");
    const history = new FileHistoryStore({ sessionId: "s", observation, backupDir: storage.fileHistoryDir,
      onSnapshotRecorded: (snapshot, kind) => storage.transcript.recordFileHistorySnapshot("s", "parent", snapshot, kind) });
    await storage.transcript.recordSessionEvent("s", "parent", { type: "turn_started" });
    await history.trackEdit(file, "parent");
    await storage.transcript.recordSessionEvent("s", "parent", { type: "question_started", operationId: "question-op",
      toolCallId: "actual-call", toolName: "ask_user_question", questionCount: 1 });
    await storage.transcript.recordSessionEvent("s", "parent", { type: "question_completed", operationId: "question-op", status: "answered", questionCount: 1 });
    await storage.dispose();
    cold = createAgentProjectSessionStorage(config); await cold.restore();
    const before = await readFile(cold.transcriptPath, "utf8");
    const source = createSessionEntitySource({ scope, reader: cold.events, durability: "durable" });
    const query = createEntityQuery({ authorize: async request => {
      if (request.projectId !== scope.projectId) throw new Error("forbidden"); return scope;
    }, resolve: async () => [live.source(scope), source] });
    const metadata = await query({ ...scope, entityType: "session.metadata", limit: 1 });
    assert.equal(metadata.records.length, 1); assert.equal(metadata.durability, "durable");
    assert.equal(metadata.completeness, "complete");
    assert.doesNotMatch(JSON.stringify(metadata), /private title/);
    const first = await query({ ...scope, entityType: "session.fork.operation", operationId: "fork-op", limit: 1 });
    assert.equal(first.completeness, "incomplete");
    assert.ok(first.reasons.includes("persisted_fact_only_business_recovery_not_verified"));
    assert.equal(first.records.length, 1); assert.ok(first.nextCursor);
    assert.equal((first.records[0].data.entityChange as { phase: string }).phase, "started");
    const second = await query({ ...scope, entityType: "session.fork.operation", operationId: "fork-op", limit: 1, cursor: first.nextCursor });
    assert.equal((second.records[0].data.entityChange as { phase: string }).phase, "confirmed");
    assert.equal(second.nextCursor, undefined);
    const snapshots = await query({ ...scope, entityType: "session.file.snapshot" });
    assert.equal(snapshots.records.length, 1);
    const questions = await source.read({ scope, limit: 10, entityType: "interaction.question" });
    assert.deepEqual(questions.records.map(record => record.correlation.turnId), ["parent", "parent"]);
    assert.deepEqual(questions.records.map(record => record.correlation.logicalCallId), ["actual-call", "actual-call"]);
    assert.deepEqual(questions.records.map(record => record.correlation.operationId), ["question-op", "question-op"]);
    await assert.rejects(query({ ...scope, projectId: "other", entityType: "session.metadata" }), /forbidden/);
    assert.equal((await source.read({ scope, limit: 10, entityType: "session.replacement" })).completeness, "unavailable");
    assert.equal(live.query({ ...scope, entityType: "session.replacement" }).completeness, "process_local");
    assert.equal(await readFile(cold.transcriptPath, "utf8"), before);
    const storageHistory = live.query({ ...scope, entityType: "session.storage" });
    assert.ok(storageHistory.records.some(record => record.name === "session.storage.restore"));
  } finally { await cold?.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("A data plane checks selected capabilities and observes original replacement without retrying effects", async () => {
  assert.throws(() => createProjectSessionDataPlane({ fork: {} as never }), /requires method fork/);
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ projectId: "p" }, store);
  let prepares = 0;
  const failure = new Error("ack lost");
  const plane = createProjectSessionDataPlane({ projectId: "p", observation,
    replacement: { async prepare() { prepares++; throw failure; }, async finalize() {},
      recover: () => ({ committed: 0, rolledBack: 0, cleaned: 0, skipped: 0, failures: [] }) } });
  await assert.rejects(plane.replacement.prepare({ sessionId: "s", transactionId: "tx" } as never), error => error === failure);
  const records = store.query({ projectId: "p", sessionId: "s", entityType: "session.replacement" }).records;
  assert.equal(prepares, 1);
  assert.deepEqual(records.map(record => (record.data.entityChange as { phase: string }).phase), ["started", "result_unknown"]);
  const fork = plane.moduleAssemblyRecords!.find(record => record.moduleId === "session.data-plane.fork")!;
  assert.ok(fork.provides[0].capabilities.includes("queryOperation"));
  const injected = createProjectSessionDataPlane({ fork: { async fork() {} } });
  assert.deepEqual(injected.moduleAssemblyRecords!.find(record => record.moduleId === "session.data-plane.fork")!.provides[0].capabilities, []);
});
