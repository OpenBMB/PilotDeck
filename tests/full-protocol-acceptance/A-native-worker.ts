import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { commitTranscript, CommitResultUnknownError } from "../../src/agent/runtime/context/CommitReceipt.js";
import { nodeProjectSessionReplacementPort } from "../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import { nodeProjectSessionForkPort } from "../../src/session/fork/NodeProjectSessionForkPort.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { SessionAgentLoopOperationLedger } from "../../src/agent/modules/transport/sessionOperationLedger.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";

const [mode, root] = process.argv.slice(2);
const options = { projectRoot: root, pilotHome: root, sessionId: "owner" };
const scope = { projectId: "acceptance-project", sessionId: "owner" };
const drafts = [
  { type: "session_metadata" as const, metadata: { title: "first durable fact" } },
  { type: "session_metadata" as const, metadata: { tag: "second durable fact" } },
];
const descriptor = { sessionId: "owner", turnId: "batch", expectedEntries: drafts };

async function run(): Promise<Record<string, unknown>> {
  if (mode === "sidecar-recover") {
    const storage = createAgentProjectSessionStorage({ ...options, sessionId: "sidecar" });
    const restored = await storage.restore();
    try {
      const before = await readFile(storage.transcriptPath, "utf8");
      const ledger = new SessionAgentLoopOperationLedger({ sessionId: "sidecar", transcript: storage.transcript, restoredEntries: restored.entries });
      const methods: string[] = [];
      const connect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
        args: [join(process.cwd(), "dist/src/cli/pilotdeck-agent-loop-sidecar.js")], killTimeoutMs: 1000 });
      const factory = createAgentLoopSidecarRuntimeFactory({ transportContext: { operationLedger: ledger },
        connect: async input => {
          const connection = await connect(input);
          return { send(message) { if (message.kind === "request") methods.push(message.method); return connection.send(message); },
            receive: () => connection.receive(), close: reason => connection.close?.(reason) };
        } });
      const runner = factory({ config: { provider: "test", model: "test", cwd: root, agentLoop: { preset: "legacy" },
        permissionMode: "default", permissionContext: { mode: "default", cwd: root, canPrompt: false,
          additionalWorkingDirectories: [], bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
        sidecarModules: createSidecarModuleComposition({ model: {
          async prepare() { throw new Error("cold recovery must not prepare or stream a model"); }, async *stream() { throw new Error("no redispatch"); },
        }, toolExecution: { list: () => [], executeAll: async () => { throw new Error("no replay"); } } }) });
      const iterator = runner.run({ turn: { sessionId: "sidecar", turnId: "turn", messages: [] },
        execution: { identity: { runId: "run", operationId: "operation" } } });
      let result;
      let errorCode;
      try {
        let next = await iterator.next();
        while (!next.done) next = await iterator.next();
        result = next.value;
      } catch (error) { errorCode = (error as { code?: string }).code; }
      assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
      return { methods, result, errorCode };
    } finally { await storage.dispose(); }
  }
  if (mode === "cache-seed" || mode === "cache-tail" || mode === "cache-cold") {
    const cache = createAgentProjectSessionStorage(options);
    await cache.restore();
    try {
      if (mode === "cache-seed") {
        await cache.transcript.recordSessionMetadata("owner", "seed", { title: "checkpoint base" });
        await cache.flush();
      }
      if (mode === "cache-tail") await cache.transcript.recordSessionMetadata("owner", "tail", { tag: "cold tail" });
      return { snapshot: cache.projections.snapshot(), checkpointPath: cache.projectionCheckpointPath,
        checkpoint: await readFile(cache.projectionCheckpointPath, "utf8"), path: cache.transcriptPath };
    } finally { await cache.dispose(); }
  }
  if (mode === "replacement-recover") {
    const result = nodeProjectSessionReplacementPort.recover({ pilotHome: root });
    const storage = createAgentProjectSessionStorage(options);
    const entries = (await storage.restore()).entries;
    await storage.dispose();
    return { result, entries };
  }
  const live = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, live);
  const storage = createAgentProjectSessionStorage({ ...options, observation });
  try {
    await storage.restore();
    if (mode === "commit-lose-ack") {
      const subscription = storage.events.subscribe(() => { throw new Error("injected durable append acknowledgement loss"); },
        { failureMode: "propagate" });
      await assert.rejects(commitTranscript(storage.transcript, "batch-op", drafts, async () => {
        await storage.transcript.recordSessionEvent("owner", "batch", drafts[0]);
      }, descriptor), CommitResultUnknownError);
      const entries = await storage.transcript.queryCommitEntries!("batch-op");
      assert.equal(entries.length, 1);
      assert.equal(storage.events.snapshotState().sequence, 0);
      subscription.dispose();
      return { receiptId: entries[0].runtimeCommit!.receiptId, durableCount: entries.length,
        projectedSequence: storage.events.snapshotState().sequence, path: storage.transcriptPath };
    }
    if (mode === "commit-recover") {
      let saves = 0;
      const receipt = await commitTranscript(storage.transcript, "batch-op", drafts, async recovery => {
        saves++;
        assert.equal(recovery.nextEntryIndex, 1);
        for (const draft of drafts.slice(recovery.nextEntryIndex)) {
          await storage.transcript.recordSessionEvent("owner", "batch", draft);
        }
      }, descriptor);
      await assert.rejects(commitTranscript(storage.transcript, "batch-op", { different: true }, async () => {
        throw new Error("conflicting input must not execute");
      }, descriptor), /conflict/);
      return { receiptId: receipt.receiptId, entries: receipt.entries, saves,
        projectedSequence: storage.events.snapshotState().sequence };
    }
    if (mode === "query") {
      const before = await readFile(storage.transcriptPath, "utf8");
      const source = createSessionEntitySource({ scope, reader: storage.events, durability: "durable" });
      let reads = 0;
      const query = createEntityQuery({ authorize: async request => {
        assert.equal(request.projectId, scope.projectId, "forbidden project");
        assert.equal(request.sessionId, scope.sessionId, "forbidden session");
        return scope;
      }, resolve: async () => { reads++; return [source, live.source(scope)]; } });
      const first = await query({ ...scope, entityType: "session.metadata", limit: 1 });
      assert.ok(first.nextCursor);
      const second = await query({ ...scope, entityType: "session.metadata", limit: 1, cursor: first.nextCursor });
      const repeated = await query({ ...scope, entityType: "session.metadata", limit: 1, cursor: first.nextCursor });
      assert.deepEqual(repeated, second);
      const readsBefore = reads;
      await assert.rejects(query({ ...scope, projectId: "foreign", entityType: "session.metadata" }), /forbidden/);
      assert.equal(reads, readsBefore);
      const commits = await query({ ...scope, entityType: "session.commit", operationId: "batch-op" });
      assert.equal(commits.completeness, "incomplete");
      const lifecycle = await query({ ...scope, entityType: "session.storage" });
      assert.equal(lifecycle.durability, "memory");
      assert.equal(lifecycle.completeness, "process_local");
      assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
      return { first, second, commits, lifecycle, body: before };
    }
    if (mode === "replacement-prepare") {
      await storage.transcript.recordSessionMetadata("owner", "original", { title: "retained original" });
      const entries = (await storage.events.read()).entries;
      const original = await readFile(storage.transcriptPath, "utf8");
      await storage.dispose();
      await nodeProjectSessionReplacementPort.prepare({ ...options, transactionId: randomUUID(),
        replacementTurnId: "replacement", preparedAt: new Date().toISOString(),
        originalEntries: entries, replacementEntries: [] });
      assert.equal(await readFile(storage.transcriptPath, "utf8"), "");
      return { original, path: storage.transcriptPath };
    }
    if (mode === "fork-publish") {
      await storage.transcript.recordSessionMetadata("owner", "seed", { title: "fork origin" });
      const entries = (await storage.events.read()).entries;
      const cut = { entryId: entries[0].entryId!, sequence: entries[0].sequence };
      const input = { ...options, sourceSessionId: "owner", operationId: "fork-op", sourceStorage: storage,
        payload: { fromEntryId: cut.entryId, resumeAt: false, restoreFiles: false },
        plan: { sourcePosition: cut, targetSessionId: "target", result: { newSessionKey: "target" } } };
      assert.equal((await nodeProjectSessionForkPort.prepareOperation!(input)).created, true);
      assert.equal((await nodeProjectSessionForkPort.prepareOperation!(input)).created, false);
      const fork = await nodeProjectSessionForkPort.fork({ ...options, sourceSessionId: "owner", targetSessionId: "target",
        sourcePosition: cut, entries: entries.map(entry => ({ ...entry, sessionId: "target" })) });
      await nodeProjectSessionForkPort.completeOperation!({ ...input, result: { newSessionKey: "target" } });
      return { fork, path: storage.transcriptPath };
    }
    if (mode === "fork-query") {
      const before = await readFile(storage.transcriptPath, "utf8");
      const state = await nodeProjectSessionForkPort.queryOperation!({ ...options, sourceSessionId: "owner", operationId: "fork-op" });
      assert.equal(state.status, "completed");
      assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
      const target = createAgentProjectSessionStorage({ ...options, sessionId: "target" });
      try {
        const restored = await target.restore();
        assert.ok(restored.entries.every(entry => entry.sessionId === "target"));
        await target.transcript.recordSessionMetadata("target", "independent", { tag: "new target fact" });
      } finally { await target.dispose(); }
      assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
      return { state, sourceBody: before };
    }
    const file = join(root, "tracked.txt");
    const history = new FileHistoryStore({ sessionId: "owner", observation, backupDir: storage.fileHistoryDir,
      onSnapshotRecorded: (snapshot, kind) => storage.transcript.recordFileHistorySnapshot("owner", "edit", snapshot, kind) });
    if (mode === "file-save") {
      await writeFile(file, "original bytes");
      await history.trackEdit(file, "edit");
      await writeFile(file, "new bytes");
      await history.markEditCommitted(file, "edit");
      return { path: storage.transcriptPath, file };
    }
    if (mode === "file-restore") {
      const entries = (await storage.events.read()).entries;
      history.replayFromTranscript(entries.filter((entry): entry is Extract<typeof entry, { type: "file_snapshot_recorded" }> => entry.type === "file_snapshot_recorded"));
      const result = await history.rewind("edit");
      assert.deepEqual(result.filesChanged, [file]);
      assert.equal(await readFile(file, "utf8"), "original bytes");
      const changes = live.query({ ...scope, entityType: "session.file.rewind" });
      return { result, changes, bytes: await readFile(file, "utf8") };
    }
    throw new Error(`Unknown acceptance worker mode: ${mode}`);
  } finally { await storage.dispose(); }
}

run().then(result => process.stdout.write(`A_RESULT ${JSON.stringify({ pid: process.pid, mode, ...result })}\n`))
  .catch(error => { console.error(error); process.exitCode = 1; });
