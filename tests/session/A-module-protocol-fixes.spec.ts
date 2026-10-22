import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { resumeAgentSession } from "../../src/session/resume/resumeAgentSession.js";
import type { FileHistorySnapshotRecord } from "../../src/session/transcript/TranscriptEntry.js";
import { ProjectSessionFactory } from "../../src/cli/ProjectSessionFactory.js";

test("A HANDLE-01 failed release never confirms disposed and keeps the original rejection", async () => {
  const store = new RuntimeEntityStore();
  const failure = new Error("resource remains live");
  const session = new AgentSession({ sessionId: "s", turnRunner: new TurnRunner({
    snapshotFileState: () => ({}), async *run() { throw new Error("must not run"); },
  }, new InMemoryTranscriptWriter()) });
  const handle = new AgentHandle(session, { observation: new RuntimeObservation({ projectId: "p", sessionId: "s" }, store),
    onDispose: () => { throw failure; } });
  const closing = handle.dispose();
  assert.equal(handle.dispose(), closing);
  await assert.rejects(closing, error => error instanceof AggregateError && error.errors.includes(failure));
  assert.equal(handle.state, "dispose_failed");
  const records = store.query({ projectId: "p", sessionId: "s", entityType: "agent.handle" }).records;
  assert.equal(records.some(record => record.name === "agent.handle.disposed"), false);
  assert.equal((records.at(-1)!.data.entityChange as { phase: string }).phase, "failed");
  await assert.rejects(async () => { for await (const _event of handle.submit({ type: "text", text: "no" })) {} }, /disposed|active|dispose_failed|draining/);
});

for (const acknowledged of [false, true]) test(`A FILE-01 fences failed persistence (commit before ack loss: ${acknowledged})`, async () => {
  const root = await mkdtemp(join(tmpdir(), "a-file-fence-"));
  try {
    const file = join(root, "file"); await writeFile(file, "original");
    const saved: FileHistorySnapshotRecord[] = [];
    let writes = 0;
    const history = new FileHistoryStore({ backupDir: join(root, "backups"), onSnapshotRecorded(snapshot) {
      writes++;
      if (acknowledged) saved.push(structuredClone(snapshot));
      throw new Error("snapshot ack failed");
    } });
    await assert.rejects(history.trackEdit(file, "turn"), /snapshot ack failed/);
    await writeFile(file, "later");
    await assert.rejects(history.trackEdit(file, "turn"), /persistence is unresolved/);
    await assert.rejects(history.makeSnapshot("next"), /persistence is unresolved/);
    await assert.rejects(history.rewind("turn"), /persistence is unresolved/);
    assert.throws(() => history.getState(), /persistence is unresolved/);
    assert.equal(writes, 1);
    if (acknowledged) {
      const cold = new FileHistoryStore({ backupDir: join(root, "backups") });
      cold.replayFromTranscript(saved);
      await cold.rewind("turn");
      assert.equal(await readFile(file, "utf8"), "original");
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("A FILE-02 query copies isolate nested backups, Dates, expected states and Sets", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-file-copy-"));
  try {
    const file = join(root, "file"); await writeFile(file, "original");
    const history = new FileHistoryStore({ backupDir: join(root, "backups") });
    await history.trackEdit(file, "turn"); await history.markEditCommitted(file, "turn");
    const before = history.getState();
    const copy = history.getState();
    copy.snapshots[0].timestamp.setTime(0);
    copy.snapshots[0].trackedFileBackups[file].backupTime.setTime(0);
    copy.snapshots[0].trackedFileBackups[file].backupFileName = null;
    copy.snapshots[0].expectedFileStates![file] = { exists: false };
    copy.snapshots.splice(0); copy.trackedFiles.clear();
    assert.deepEqual(history.getState(), before);
    await history.rewind("turn");
    assert.equal(await readFile(file, "utf8"), "original");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("A FILE-03 oversize and absent originals retain distinct semantics after native persistence replay", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-file-cap-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
  try {
    await storage.restore();
    const file = join(root, "large"); const absent = join(root, "absent"); await writeFile(file, "large original");
    const history = new FileHistoryStore({ backupDir: join(root, "backups"), maxFileBytes: 1,
      onSnapshotRecorded: (snapshot, kind) => storage.transcript.recordFileHistorySnapshot("s", "turn", snapshot, kind) });
    await history.trackEdit(file, "turn"); await history.trackEdit(absent, "turn");
    await writeFile(absent, "created later");
    const cold = new FileHistoryStore({ backupDir: join(root, "backups") });
    const entries = (await storage.persistence.load()).entries.filter(entry => entry.type === "file_snapshot_recorded");
    cold.replayFromTranscript(entries);
    const result = await cold.rewind("turn");
    assert.deepEqual(result.missing, [file]); assert.deepEqual(result.filesChanged, [absent]);
    assert.equal(await readFile(file, "utf8"), "large original");
    await assert.rejects(readFile(absent), { code: "ENOENT" });
    assert.deepEqual(await cold.getDiffStats("turn"), { filesChanged: 0, insertions: 0, deletions: 0 });
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("A FILE-03 non-file originals are unavailable and cannot be unlinked", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-file-directory-"));
  try {
    const directory = join(root, "directory"); await mkdir(directory);
    const history = new FileHistoryStore({ backupDir: join(root, "backups") });
    await history.trackEdit(directory, "turn");
    assert.equal(history.getState().snapshots[0].trackedFileBackups[directory].unavailableReason, "not_file");
    assert.deepEqual((await history.rewind("turn")).missing, [directory]);
    assert.equal((await stat(directory)).isDirectory(), true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("A RECOVERY-01 recreation rejects the restored original open turn before extending dependencies", async () => {
  let extended = 0; let released = 0; let disposed = 0;
  const storage = { transcript: {}, dispose: async () => { disposed++; }, restore: async () => ({ diagnostics: [],
    entries: [{ type: "turn_started", sessionId: "s", turnId: "old", sequence: 1, entryId: "entry", parentEntryId: null,
      createdAt: "2026-10-22T00:00:00Z" }] }) };
  const factory = new ProjectSessionFactory({ createStorage: async () => storage } as never);
  (factory as unknown as { prepare(): Promise<unknown> }).prepare = async () => ({ runtime: {}, resources: { release: async () => { released++; } },
    extendDependencies: async () => { extended++; return {}; } });
  await assert.rejects(factory.recreateSession({ sessionKey: "s", channelKey: "test" },
    { snapshotForRuntimeReload: () => ({}) } as never, async () => {}),
    (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === "session_execution_unresolved");
  assert.equal(extended, 0); assert.equal(released, 1); assert.equal(disposed, 1);
});

test("A RECOVERY-01 default native resume rejects unresolved work before constructing any loop", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-recovery-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "s" };
  const storage = createAgentProjectSessionStorage(options);
  try {
    await storage.restore();
    await storage.transcript.recordSessionEvent("s", "old-turn", { type: "turn_started" });
    const identity = { runId: "run", operationId: "operation", requestId: "request",
      binding: { moduleInstanceId: "module", connectionGeneration: "generation" } };
    await storage.transcript.recordSessionEvent("s", "old-turn", { type: "agent_loop_operation_started", ...identity });
    await storage.transcript.recordSessionEvent("s", "old-turn", { type: "agent_loop_operation_terminal", ...identity,
      streamId: "stream", lastAppliedSequence: 0, outcome: "result_unknown" });
    await storage.dispose();
    let constructed = 0;
    await assert.rejects(resumeAgentSession({ sessionId: "s", projectStorage: options,
      config: {} as never, dependencies: {} as never, __agentLoopFactory: () => { constructed++; throw new Error("must not construct"); } }),
    (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === "session_execution_unresolved");
    assert.equal(constructed, 0);
    const cold = createAgentProjectSessionStorage(options);
    try { await cold.restore(); assert.equal((await cold.events.read()).entries.length, 3); }
    finally { await cold.dispose(); }
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});
