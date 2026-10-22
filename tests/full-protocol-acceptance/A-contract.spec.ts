import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { createProjectSessionDataPlane } from "../../src/session/storage/ProjectSessionDataPlane.js";
import { nodeProjectSessionForkPort } from "../../src/session/fork/NodeProjectSessionForkPort.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { SessionProjectionCheckpointBinding } from "../../src/session/projection/checkpoint/SessionProjectionCheckpointBinding.js";
import { SessionProjectionRegistry } from "../../src/session/projection/SessionProjectionRegistry.js";
import { SessionProjectionDriver } from "../../src/session/projection/SessionProjectionDriver.js";
import { SessionRuntime } from "../../src/session/events/SessionRuntime.js";
import { searchNodeSessionHistory } from "../../src/session/search/NodeSessionSearchPort.js";
import { createProjectSessionTranscriptReader } from "../../src/session/history/ProjectSessionTranscriptReader.js";
import { AgentSessionRuntimeBundle } from "../../src/agent/session/AgentSessionRuntimeBundle.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createNativeInteractionReconnectPort } from "../../src/interaction/index.js";
import { createNodeSessionCatalog } from "../../src/session/catalog/NodeSessionCatalog.js";
import { listAllSessions, searchSessionsByTitle } from "../../src/session/storage/SessionList.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { promises as fs } from "node:fs";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { SUBAGENT_PROMPT_PREVIEW_BYTES, SUBAGENT_SUMMARY_PREVIEW_BYTES } from "../../src/session/transcript/TranscriptEntry.js";

test("A-R2-30 original memory and JSONL writers retain distinctive compatibility and subagent payloads and source identity", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-writer-payloads-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const native = new JsonlTranscriptWriter({ path: join(root, "s.jsonl") });
  const memory = new InMemoryTranscriptWriter();
  try {
    for (const writer of [memory, native]) {
      await writer.recordSessionEvent("s", "t", { type: "turn_started" });
      await writer.recordAcceptedInput("s", "t", [{ role: "user", content: [{ type: "text", text: "accepted" }] }], { original: "metadata" });
      await writer.recordAgentStatusMessage("s", "t", { event: "original-status", kind: "status", text: "status", detail: { original: true } });
      await writer.recordSessionMetadata("s", "t", { title: "original-title", modelSelection: null });
      const fileSnapshot = { messageId: "original-file", trackedFileBackups: { "/original/file": { backupFileName: null, version: 1, backupTime: "2026-10-22T00:00:00Z" } },
        timestamp: "2026-10-22T00:00:00Z" };
      await writer.recordFileSnapshot("s", "t", { ...fileSnapshot, snapshotTimestamp: fileSnapshot.timestamp, snapshotKind: "create" });
      await writer.recordSubagentStarted("s", "t", { subagentId: "child", subagentType: "task", prompt: "p".repeat(SUBAGENT_PROMPT_PREVIEW_BYTES + 1),
        transcriptRelativePath: "child.jsonl", subagentSessionId: "original-child-session" });
      await writer.recordSubagentCompleted("s", "t", { subagentId: "child", subagentType: "task", summary: "s".repeat(SUBAGENT_SUMMARY_PREVIEW_BYTES + 1),
        usage: { inputTokens: 2 }, turns: 1, durationMs: 3, errored: false });
      const recorded = { type: "agent_status_message" as const, sessionId: "s", turnId: "t", entryId: "original-recorded-id",
        parentEntryId: null, sequence: 8, createdAt: "2026-10-22T00:00:00Z", event: "recorded", kind: "status" as const, text: "recorded" };
      await writer.recordEntry(recorded);
      const entries = writer === memory ? memory.entries : (await readTranscript(join(root, "s.jsonl"))).entries;
      assert.deepEqual(entries.map(entry => entry.type), ["turn_started", "accepted_input", "agent_status_message", "session_metadata", "file_snapshot_recorded", "subagent_started", "subagent_completed", "agent_status_message"]);
      assert.deepEqual((entries[1] as any).metadata, { original: "metadata" });
      assert.deepEqual((entries[2] as any).detail, { original: true });
      assert.equal((entries[3] as any).metadata.modelSelection, null);
      assert.deepEqual((entries[4] as any).trackedFileBackups, fileSnapshot.trackedFileBackups);
      assert.equal((entries[4] as any).snapshotTimestamp, fileSnapshot.timestamp);
      assert.equal((entries[5] as any).promptPreview.length, SUBAGENT_PROMPT_PREVIEW_BYTES);
      assert.equal((entries[5] as any).promptTruncated, true);
      assert.equal((entries[5] as any).subagentSessionId, "original-child-session");
      assert.equal((entries[6] as any).summaryPreview.length, SUBAGENT_SUMMARY_PREVIEW_BYTES);
      assert.equal((entries[6] as any).summaryTruncated, true);
      assert.deepEqual((entries[6] as any).usage, { inputTokens: 2 });
      assert.deepEqual(entries[7], recorded);
      const scope = { projectId: root, sessionId: "s" };
      const source = createSessionEntitySource({ scope, durability: writer === native ? "durable" : "memory",
        reader: { read: async () => ({ entries, diagnostics: [] }) } });
      const page = await source.read({ scope, entityType: "session.entry", limit: 100 });
      assert.deepEqual(page.records.map(record => (record.data.source as any).entryId), entries.slice(1).map(entry => entry.entryId));
      assert.ok(page.records.every(record => record.correlation.sessionId === "s" && record.correlation.turnId === "t"));
    }
    const child = native.forSubagent("child");
    assert.equal(child.transcriptPath, join(root, "s", "subagents", "child.jsonl"));
    assert.equal(native.relativeSubagentPath("child"), join("s", "subagents", "child.jsonl"));
    await child.writer.recordDurableMessage("original-child-session", "child-turn", { role: "user", content: [{ type: "text", text: "child" }] });
    await child.writer.close();
    const childEntries = (await readTranscript(child.transcriptPath)).entries;
    assert.equal(childEntries.length, 1); assert.equal(childEntries[0].sequence, 1); assert.equal(childEntries[0].sessionId, "original-child-session");
    assert.equal((await readTranscript(join(root, "s.jsonl"))).entries.length, 8);
  } finally { await native.close(); }
});

test("A-R2-05 fork current-format bytes decode to exact selected logical facts and preserve auxiliary payload", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-fork-format-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(join(chat, "source", "tool-results"), { recursive: true });
  await writeFile(join(chat, "source", "tool-results", "result.txt"), "original payload");
  const entries = [{ type: "session_metadata" as const, sessionId: "target", turnId: "fork", entryId: "entry",
    sequence: 1, createdAt: "2026-10-22T00:00:00.000Z", metadata: { title: "fork" } }];
  const result = await nodeProjectSessionForkPort.fork({ projectRoot: root, pilotHome: root,
    sourceSessionId: "source", targetSessionId: "target", entries });
  assert.equal(result?.auxiliary.completeness, "complete");
  assert.deepEqual(result?.auxiliary.scopes.map(item => item.status), ["copied", "absent", "absent"]);
  assert.equal(await readFile(join(chat, "target", "tool-results", "result.txt"), "utf8"), "original payload");
  const path = join(chat, "target.jsonl");
  const body = await readFile(path, "utf8");
  assert.equal(JSON.parse(body).transcriptFormatVersion, 1);
  assert.deepEqual((await readTranscript(path)).entries, entries);
  assert.equal(await readFile(path, "utf8"), body);
});

test("A-R2-06 concurrent checkpoint dispose callers all wait for the original admitted cache save", async () => {
  const runtime = new SessionRuntime();
  const registry = new SessionProjectionRegistry();
  const projections = new SessionProjectionDriver({ registry, runtime });
  let started!: () => void;
  let release!: () => void;
  const saving = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const binding = new SessionProjectionCheckpointBinding({ sessionId: "s", runtime, projections,
    store: { async load() { return undefined; }, async save() { started(); await gate; } } });
  const flushing = binding.flush();
  await saving;
  let firstSettled = false;
  let secondSettled = false;
  const first = binding.dispose().then(() => { firstSettled = true; });
  const second = binding.dispose().then(() => { secondSettled = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(firstSettled, false);
    assert.equal(secondSettled, false, "a repeated dispose must not report released while its original cache save is active");
  } finally {
    release();
    await Promise.all([first, second, flushing]);
    projections.dispose();
  }
});

test("A-R2-07 search and exact reader both reject future transcript format without returning ordinary matches", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-search-version-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "s" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordAcceptedInput("s", "t", [{ role: "user", content: [{ type: "text", text: "future searchable text" }] }]);
  await storage.dispose();
  const original = await readFile(storage.transcriptPath, "utf8");
  const future = original.split("\n").filter(Boolean).map(line => JSON.stringify({ ...JSON.parse(line), transcriptFormatVersion: 999 })).join("\n") + "\n";
  await writeFile(storage.transcriptPath, future);
  const reader = createProjectSessionTranscriptReader();
  await assert.rejects(reader.read(options));
  await assert.rejects(searchNodeSessionHistory({ ...options, query: "future searchable" }));
  assert.equal(await readFile(storage.transcriptPath, "utf8"), future);
});

test("A-R2-08 selected non-native data-plane lacks optional operations explicitly and never falls back to native storage", async () => {
  let creates = 0;
  const plane = createProjectSessionDataPlane({ persistenceProvider: { create() { creates++; throw new Error("selected unavailable"); } } });
  assert.equal(creates, 0);
  await assert.rejects(plane.fork.fork({} as never), /does not support/);
  await assert.rejects(plane.search.search({} as never), /does not support/);
  await assert.rejects(plane.catalog.list({} as never), /does not support/);
  assert.equal(plane.fork.queryOperation, undefined);
  assert.equal(creates, 0);
  assert.throws(() => createProjectSessionDataPlane({ fork: {} as never }), /requires method fork/);
});

test("A-R2-09 native search accepts legacy/current records and rejects damaged or foreign identity without changing bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-search-matrix-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "s", query: "search matrix" };
  const storage = createAgentProjectSessionStorage(options);
  await storage.transcript.recordAcceptedInput("s", "t", [{ role: "user", content: [{ type: "text", text: "search matrix" }] }]);
  await storage.dispose();
  const current = await readFile(storage.transcriptPath, "utf8");
  const entries = current.trim().split("\n").map(line => JSON.parse(line));
  const legacy = entries.map(({ transcriptFormatVersion: _version, ...entry }) => JSON.stringify(entry)).join("\n") + "\n";
  for (const body of [current, legacy]) {
    await writeFile(storage.transcriptPath, body);
    const result = await searchNodeSessionHistory(options);
    assert.equal(result.matches.length, 1);
    assert.equal(result.matches[0]?.sessionId, "s");
    assert.equal(result.matches[0]?.role, "user");
    assert.equal(await readFile(storage.transcriptPath, "utf8"), body);
  }
  const damaged = [
    current + "{broken\n",
    current + JSON.stringify({ type: "accepted_input" }) + "\n",
    entries.map(entry => JSON.stringify({ ...entry, sessionId: "foreign" })).join("\n") + "\n",
    current + current,
    entries.map(entry => JSON.stringify({ ...entry, sequence: 0 })).join("\n") + "\n",
  ];
  for (const body of damaged) {
    await writeFile(storage.transcriptPath, body);
    await assert.rejects(searchNodeSessionHistory(options));
    assert.equal(await readFile(storage.transcriptPath, "utf8"), body);
  }
});

test("A-R2-10 session composition with the real registry preserves borrowed reconnect and releases owned reconnect once", async () => {
  const config = { provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default" as const,
    permissionContext: { mode: "default" as const, cwd: process.cwd(), additionalWorkingDirectories: [],
      canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } };
  for (const owned of [false, true]) {
    const reconnect = createNativeInteractionReconnectPort();
    const dispose = reconnect.dispose.bind(reconnect);
    let releases = 0;
    reconnect.dispose = () => { releases++; dispose(); };
    reconnect.register({ ownerId: "s", requestId: "r", kind: "question" });
    const bundle = new AgentSessionRuntimeBundle({ sessionId: "s", config,
      dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, interactionReconnect: reconnect },
      ownedInteractionReconnect: owned });
    const resources = bundle.compose();
    assert.equal(resources.scope.services.interactionReconnect, reconnect);
    assert.ok(bundle.moduleAssemblyRecords.some(record => record.moduleId === "session.tool-runtime"));
    const closing = resources.dispose();
    const repeated = resources.dispose();
    await Promise.all([closing, repeated]);
    assert.equal(resources.scope.state, "disposed");
    assert.equal(releases, owned ? 1 : 0);
    assert.equal(reconnect.snapshot("s").length, owned ? 0 : 1);
    if (!owned) reconnect.dispose();
  }
});

test("A-R2-11 native search reports directory I/O failure instead of a successful empty result", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-search-io-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "projects"), "not a directory");
  await assert.rejects(searchNodeSessionHistory({ pilotHome: root, query: "text" }), { code: "ENOTDIR" });
});

test("A-R2-12 native catalog and title search distinguish missing history from directory I/O failure", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-catalog-io-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const catalog = createNodeSessionCatalog();
  assert.deepEqual(await catalog.list(options), []);
  assert.deepEqual(await listAllSessions(options), []);
  assert.deepEqual(await searchSessionsByTitle({ ...options, query: "text" }), []);
  assert.equal((await searchNodeSessionHistory({ ...options, query: "text" })).matches.length, 0);
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(join(chat, ".."), { recursive: true });
  await writeFile(chat, "not a directory");
  await assert.rejects(catalog.list(options), { code: "ENOTDIR" });
  await assert.rejects(listAllSessions(options), { code: "ENOTDIR" });
  await assert.rejects(searchSessionsByTitle({ ...options, query: "text" }), { code: "ENOTDIR" });
  await assert.rejects(searchNodeSessionHistory({ ...options, query: "text" }), { code: "ENOTDIR" });
});

test("A-R2-17 file-history rejects selected incomplete filesystem and blob ports before publication", () => {
  assert.throws(() => new FileHistoryStore({ backupDir: "/unused", fs: {} as never }), /stat/);
  assert.throws(() => new FileHistoryStore({ backupDir: "/unused", backupStorage: { write() {} } as never }), /read/);
});

test("A-R2-20 selected structural filesystem and blob store retain original snapshot and restore semantics", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-selected-file-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "file.txt");
  await writeFile(file, "original");
  const blobs = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const reads: string[] = [];
  const entries: any[] = [];
  const backupStorage = {
    write(name: string, bytes: Uint8Array) { writes.push(name); blobs.set(name, Uint8Array.from(bytes)); },
    async read(name: string) { reads.push(name); return blobs.get(name); },
    delete(name: string) { blobs.delete(name); },
  };
  const history = new FileHistoryStore({ backupDir: join(root, "unused"), fs: { ...fs }, backupStorage,
    onSnapshotRecorded(entry) { entries.push(structuredClone(entry)); } });
  await history.trackEdit(file, "turn");
  await history.trackEdit(file, "turn");
  assert.equal(writes.length, 1);
  await writeFile(file, "changed");
  await history.markEditCommitted(file, "turn");
  const cold = new FileHistoryStore({ backupDir: join(root, "unused"), fs: { ...fs }, backupStorage });
  cold.replayFromTranscript(entries);
  const result = await cold.rewind("turn");
  assert.equal(await readFile(file, "utf8"), "original");
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.conflicts, []);
  assert.equal(reads.length > 0, true);
});

test("A-R2-21 enumerated corrupt history cannot be reported as an ordinary empty catalog", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-full-catalog-gap-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root };
  const chat = getPilotProjectChatDir(root, root);
  await mkdir(chat, { recursive: true });
  const path = join(chat, "s.jsonl");
  for (const empty of ["", "\n  \n"]) {
    await writeFile(path, empty);
    assert.deepEqual(await createNodeSessionCatalog().list(options), []);
    assert.deepEqual(await listAllSessions(options), []);
    assert.deepEqual(await searchSessionsByTitle({ ...options, query: "needle" }), []);
    assert.equal(await readFile(path, "utf8"), empty);
  }
  const accepted = { type: "accepted_input", sessionId: "s", turnId: "t", sequence: 1,
    createdAt: "2026-10-22T00:00:00Z", entryId: "e", messages: [{ role: "user", content: [{ type: "text", text: "needle" }] }] };
  for (const entry of [
    { type: "session_metadata", sessionId: "s", turnId: "t", sequence: 1,
      createdAt: accepted.createdAt, entryId: "metadata", metadata: {} },
    { ...accepted, sessionId: "different-durable-session" },
  ]) {
    const body = JSON.stringify(entry) + "\n";
    await writeFile(path, body);
    assert.deepEqual(await createNodeSessionCatalog().list(options), [], "legal history without a summary or outside the filename identity is filtered");
    assert.deepEqual(await listAllSessions(options), []);
    assert.deepEqual(await searchSessionsByTitle({ ...options, query: "needle" }), []);
    assert.equal(await readFile(path, "utf8"), body);
  }
  await writeFile(join(chat, "valid.jsonl"), JSON.stringify({ ...accepted, sessionId: "valid" }) + "\n");
  const bodies = [
    JSON.stringify(accepted) + "\n{broken\n",
    JSON.stringify(accepted) + "\n" + JSON.stringify({ ...accepted, sequence: 2, entryId: "foreign", sessionId: "other" }) + "\n",
    JSON.stringify(accepted) + "\n" + JSON.stringify(accepted) + "\n",
  ];
  for (const body of bodies) {
    await writeFile(path, body);
    await assert.rejects(createNodeSessionCatalog().list(options), /history|transcript|invalid/i);
    await assert.rejects(listAllSessions(options), /history|transcript|invalid/i);
    await assert.rejects(searchSessionsByTitle({ ...options, query: "needle" }), /history|transcript|invalid/i);
    assert.equal(await readFile(path, "utf8"), body);
  }
});
