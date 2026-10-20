import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionMetadataStore } from "../../src/session/metadata/SessionMetadataStore.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

test("metadata live and saved candidates stay identical across external mutation", async () => {
  const writer = new InMemoryTranscriptWriter();
  const save = writer.recordSessionMetadata.bind(writer);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  writer.recordSessionMetadata = async (...args) => { await gate; await save(...args); };
  const store = new SessionMetadataStore({ transcript: writer, sessionId: "session" });
  const metadata = { titleMessageSequences: [1, 2], titleModel: { provider: "p", model: "m" } };
  const expected = structuredClone(metadata);
  const saving = store.record("turn", metadata);
  metadata.titleMessageSequences.push(3);
  metadata.titleModel.model = "changed";
  assert.deepEqual(store.getSnapshot(), { linkedPullRequest: undefined });
  release();
  await saving;
  assert.deepEqual(store.getSnapshot(), { ...expected, title: undefined, linkedPullRequest: undefined });
  const entry = writer.entries[0];
  assert.equal(entry.type, "session_metadata");
  if (entry.type === "session_metadata") assert.deepEqual(entry.metadata, expected);
  const snapshot = store.getSnapshot();
  snapshot.titleMessageSequences!.push(99);
  assert.deepEqual(store.getSnapshot(), { ...expected, title: undefined, linkedPullRequest: undefined });
  const replay = new SessionMetadataStore({ transcript: writer, sessionId: "session" });
  replay.restoreFromReplay(expected);
  expected.titleMessageSequences.push(88);
  assert.deepEqual(replay.getSnapshot(), store.getSnapshot());
});

test("metadata rejects values changed by persistence serialization before writing", async () => {
  const writer = new InMemoryTranscriptWriter();
  const store = new SessionMetadataStore({ transcript: writer, sessionId: "session" });
  for (const value of [NaN, Infinity, () => {}, new Date(), 1n]) {
    await assert.rejects(store.record("turn", { titleMessageSequences: [value] } as never), /JSON/);
  }
  assert.equal(writer.entries.length, 0);
  assert.deepEqual(store.getSnapshot(), { linkedPullRequest: undefined });
});

test("native metadata cold replay preserves nested candidate values", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-metadata-"));
  try {
    const path = join(directory, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const store = new SessionMetadataStore({ transcript: writer, sessionId: "s" });
    const candidate = { titleMessageSequences: [1], titleModel: { provider: "p", model: "original" } };
    const saving = store.record("t", candidate);
    candidate.titleModel.model = "changed";
    await saving;
    await writer.close();
    const history = await readTranscript(path);
    assert.deepEqual(history.diagnostics, []);
    const cold = new SessionMetadataStore({ transcript: new InMemoryTranscriptWriter(), sessionId: "s" });
    for (const entry of history.entries) if (entry.type === "session_metadata") cold.restoreFromReplay(entry.metadata);
    assert.deepEqual(cold.getSnapshot(), store.getSnapshot());
    assert.equal(cold.getSnapshot().titleModel!.model, "original");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("metadata tail waits for queued title updates and cold replay keeps the latest title", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-metadata-tail-"));
  try {
    const path = join(directory, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const store = new SessionMetadataStore({ transcript: writer, sessionId: "s" });
    await store.saveTitle("old");
    const save = writer.recordSessionMetadata.bind(writer);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    writer.recordSessionMetadata = async (...args) => { await gate; await save(...args); };
    const title = store.saveTitle("new");
    const tail = store.reappendTail();
    const aiTitle = store.saveAiTitle("generated", "ai", { titleProviderId: "p" });
    release();
    await Promise.all([title, tail, aiTitle]);
    await writer.close();
    const history = await readTranscript(path);
    const cold = new SessionMetadataStore({ transcript: new InMemoryTranscriptWriter(), sessionId: "s" });
    for (const item of history.entries) if (item.type === "session_metadata") cold.restoreFromReplay(item.metadata);
    assert.deepEqual(history.diagnostics, []);
    assert.equal(cold.getSnapshot().title, "new");
    assert.equal(cold.getSnapshot().titleSource, "user");
    assert.equal(cold.getSnapshot().aiTitle, "generated");
    const titles = history.entries.filter(item => item.type === "session_metadata").map(item => item.metadata.title);
    assert.deepEqual(titles, ["old", "new", "new", undefined]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
