import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.env.W1_RUNTIME_ROOT;
assert.ok(root, "W1_RUNTIME_ROOT must select the isolated baseline build");
const { JsonlTranscriptWriter } = await import(pathToFileURL(join(root, "dist/src/session/transcript/JsonlTranscriptWriter.js")));
const { readTranscript } = await import(pathToFileURL(join(root, "dist/src/session/transcript/TranscriptReader.js")));

test("W1-DRAIN-01 close persists an append admitted immediately before cutoff", async () => {
  const directory = await mkdtemp(join(process.env.TMPDIR, "W1-drain-"));
  const path = join(directory, "session.jsonl");
  try {
    const writer = new JsonlTranscriptWriter({ path });
    const admitted = writer.recordSessionMetadata("session", "metadata", { title: "admitted" });
    await Promise.all([admitted, writer.close()]);
    const history = await readTranscript(path);
    assert.equal(history.entries.length, 1, "successful admitted append must survive close and cold read");
    assert.equal(history.entries[0].metadata.title, "admitted");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("W1-DRAIN-02 close drains queued suffix behind an in-flight append", async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  const persisted = [];
  const writer = new JsonlTranscriptWriter({ path: "unused", appendEntry: async (_path, entry) => {
    entered();
    await gate;
    persisted.push(entry);
  } });
  const first = writer.recordSessionMetadata("session", "metadata", { title: "first" });
  await started;
  const second = writer.recordSessionMetadata("session", "metadata", { title: "second" });
  const closing = writer.close();
  release();
  await Promise.all([first, second, closing]);
  assert.deepEqual(persisted.map(entry => entry.metadata.title), ["first", "second"]);
});

test("W1-DRAIN-03 append after close rejects instead of acknowledging unsaved data", async () => {
  const writer = new JsonlTranscriptWriter({ path: "unused", appendEntry: async () => {} });
  await writer.close();
  await assert.rejects(writer.recordSessionMetadata("session", "metadata", { title: "late" }));
});
