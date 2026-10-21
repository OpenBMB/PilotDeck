import assert from "node:assert/strict";
import fs, { readFile, readdir, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

const [root, mode, oldSource] = process.argv.slice(2);
const path = join(root, "history.jsonl");
const originalPath = join(root, "original.jsonl");
const baselinePath = join(root, "old-reader.json");
const loadOld = (file: string) => import(pathToFileURL(join(oldSource, "src/session/transcript", file)).href);

async function run() {
  if (mode === "old-write") {
    const { JsonlTranscriptWriter } = await loadOld("JsonlTranscriptWriter.ts");
    const { readTranscript: oldRead } = await loadOld("TranscriptReader.ts");
    const writer = new JsonlTranscriptWriter({ path, now: () => new Date("2026-10-20T00:00:00Z") });
    await writer.recordSessionMetadata("session", "turn", { title: "released writer" });
    await writer.recordAcceptedInput("session", "turn", [{ role: "user", content: [{ type: "text", text: "saved input" }] }]);
    await writer.recordDurableMessage("session", "turn", { role: "assistant", content: [{ type: "text", text: "saved answer" }] });
    await writer.recordTurnResult("session", "turn", { type: "success", sessionId: "session", turnId: "turn",
      stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
      startedAt: "2026-10-20T00:00:00Z", completedAt: "2026-10-20T00:00:00Z" });
    await writer.close();
    const bytes = await readFile(path);
    const history = await oldRead(path);
    assert.equal(history.entries.length, 4); assert.deepEqual(history.diagnostics, []);
    assert.ok(history.entries.every((entry: Record<string, unknown>) => entry.transcriptFormatVersion === undefined));
    await writeFile(originalPath, bytes); await writeFile(baselinePath, JSON.stringify(history));
    return { state: "old-written", entries: 4, writer: "JsonlTranscriptWriter", bytes: bytes.length };
  }
  const original = await readFile(originalPath);
  const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
  if (mode === "new-read") {
    const names = (await readdir(root)).sort();
    assert.deepEqual(await readTranscript(path), baseline);
    assert.deepEqual(await readFile(path), original);
    assert.deepEqual((await readdir(root)).sort(), names);
    return { state: "read-only", entries: baseline.entries.length, unchanged: true };
  }
  if (mode === "new-fail") {
    const persistence = new JsonlSessionPersistence({ path });
    const failure = new Error("controlled publication failure");
    const rename = fs.rename; fs.rename = async () => { throw failure; }; syncBuiltinESMExports();
    try { await assert.rejects(persistence.upgradeFormat(), error => error === failure); }
    finally { fs.rename = rename; syncBuiltinESMExports(); await persistence.close(); }
    assert.deepEqual(await readFile(path), original);
    const names = await readdir(root); const backups = names.filter(name => name.endsWith(".backup"));
    assert.equal(backups.length, 1); assert.deepEqual(await readFile(join(root, backups[0])), original);
    assert.equal(names.some(name => name.endsWith(".tmp") || name.endsWith(".lock")), false);
    return { state: "publication-failed-preserved", sameError: true, backup: backups[0] };
  }
  if (mode === "new-upgrade") {
    const persistence = new JsonlSessionPersistence({ path });
    try {
      assert.deepEqual(await persistence.load(), baseline);
      assert.deepEqual(await readFile(path), original);
      const result = await persistence.upgradeFormat();
      assert.equal(result.status, "upgraded"); assert.ok(result.backupPath);
      assert.deepEqual(await readFile(result.backupPath), original);
      assert.deepEqual(await persistence.load(), baseline);
      assert.equal((await persistence.upgradeFormat()).status, "unchanged");
      const last = baseline.entries.at(-1);
      await persistence.append({ type: "session_metadata", sessionId: "session", turnId: "turn",
        sequence: last.sequence + 1, entryId: "new-entry", parentEntryId: last.entryId,
        createdAt: "2026-10-21T00:00:00Z", metadata: { title: "new writer" } });
      const history = await persistence.load(); assert.equal(history.entries.length, 5);
      assert.deepEqual(history.entries.slice(0, 4), baseline.entries);
      const records = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
      assert.ok(records.every(row => row.transcriptFormatVersion === 1));
      return { state: "reopened-upgraded-appended", entries: 5, backup: result.backupPath };
    } finally { await persistence.close(); }
  }
  assert.equal(mode, "old-read");
  const { readTranscript: oldRead } = await loadOld("TranscriptReader.ts");
  const before = await readFile(path); const history = await oldRead(path);
  assert.deepEqual(history.diagnostics, []); assert.equal(history.entries.length, 5);
  const logical = history.entries.map(({ transcriptFormatVersion: _version, ...entry }: Record<string, unknown>) => entry);
  assert.deepEqual(logical, (await readTranscript(path)).entries);
  assert.deepEqual(logical.slice(0, 4), baseline.entries);
  assert.deepEqual(await readFile(path), before);
  return { state: "old-reader-accepts-known-events", entries: 5, unchanged: true,
    limitation: "old reader does not enforce transcript format versions or validate new event semantics" };
}
run().then(result => { process.send?.({ pid: process.pid, ...result }); process.disconnect?.(); }, error => {
  console.error(error); process.exitCode = 1; process.disconnect?.();
});
