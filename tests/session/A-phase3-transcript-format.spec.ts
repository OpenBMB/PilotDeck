import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

const entry: AgentTranscriptEntry = { type: "session_metadata", sessionId: "s", turnId: "t", sequence: 1,
  entryId: "entry-1", createdAt: "2026-10-20T00:00:00.000Z", metadata: { title: "original" } };

test("legacy and current formats read as the same logical history without changing original bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-format-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const version of [undefined, 0, 1]) {
    const path = join(root, `history-${version}.jsonl`);
    const bytes: string = JSON.stringify({ ...entry, ...(version === undefined ? {} : { transcriptFormatVersion: version }) }) + "\n";
    await writeFile(path, bytes);
    const history = await readTranscript(path);
    assert.deepEqual(history.entries, [entry]);
    assert.deepEqual(history.diagnostics, []);
    assert.equal(await readFile(path, "utf8"), bytes);
  }
});

test("future or invalid format rejects the whole read and writer append preserves original history", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-future-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const version of [2, -1, "1"]) {
    const path = join(root, `history-${version}.jsonl`);
    const bytes: string = JSON.stringify(entry) + "\n" + JSON.stringify({ ...entry, sequence: 2, entryId: "future",
      transcriptFormatVersion: version }) + "\n";
    await writeFile(path, bytes);
    const persistence = new JsonlSessionPersistence({ path });
    try {
      const history = await persistence.load();
      assert.deepEqual(history.entries, []);
      assert.ok(history.diagnostics.some(item => item.code === "transcript_format_unsupported" && item.severity === "error"));
      await assert.rejects(persistence.append({ ...entry, sequence: 3, entryId: "new" }), /invalid session transcript/);
      assert.equal(await readFile(path, "utf8"), bytes);
    } finally { await persistence.close(); }
  }
});

test("publication failure preserves original bytes and backup, then a new owner can explicitly upgrade", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-publish-failure-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "history.jsonl");
  const bytes = JSON.stringify(entry) + "\n";
  await writeFile(path, bytes);
  const persistence = new JsonlSessionPersistence({ path });
  const failure = new Error("injected format publication failure");
  const renameMock = t.mock.method(fs, "rename", async () => { throw failure; });
  syncBuiltinESMExports();
  try {
    await assert.rejects(persistence.upgradeFormat(), error => error === failure);
    assert.equal(await readFile(path, "utf8"), bytes);
    const backups = (await readdir(root)).filter(name => name.endsWith(".backup"));
    assert.equal(backups.length, 1);
    assert.equal(await readFile(join(root, backups[0]), "utf8"), bytes);
    assert.equal((await readdir(root)).some(name => name.endsWith(".tmp")), false);
  } finally {
    renameMock.mock.restore();
    syncBuiltinESMExports();
    await persistence.close();
  }
  const reopened = new JsonlSessionPersistence({ path });
  try {
    assert.deepEqual((await reopened.load()).entries, [entry]);
    assert.equal((await reopened.upgradeFormat()).status, "upgraded");
  } finally { await reopened.close(); }
});

test("upgrade uses the original writer lock and write tail without changing business schemaVersion", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-upgrade-lock-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "history.jsonl");
  const original = { ...entry, schemaVersion: 7 };
  await writeFile(path, JSON.stringify(original) + "\n");
  const owner = new JsonlSessionPersistence({ path });
  const contender = new JsonlSessionPersistence({ path });
  try {
    await owner.acquireWriter();
    await assert.rejects(contender.upgradeFormat(), /ownership unavailable/);
    const upgrading = owner.upgradeFormat();
    const appending = owner.append({ ...entry, sequence: 2, entryId: "next" });
    await upgrading;
    await appending;
    assert.deepEqual((await owner.load()).entries, [original, { ...entry, sequence: 2, entryId: "next" }]);
    assert.equal(JSON.parse((await readFile(path, "utf8")).split("\n")[0]).schemaVersion, 7);
  } finally { await contender.close(); await owner.close(); }
});

test("explicit exclusive upgrade retains original bytes and new appends use the current format", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-upgrade-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "history.jsonl");
  const bytes = JSON.stringify(entry);
  await writeFile(path, bytes);
  const persistence = new JsonlSessionPersistence({ path });
  try {
    const before = await persistence.load();
    assert.equal(await readFile(path, "utf8"), bytes);
    const result = await persistence.upgradeFormat();
    assert.equal(result.status, "upgraded");
    assert.ok(result.backupPath);
    assert.equal(await readFile(result.backupPath, "utf8"), bytes);
    assert.deepEqual(await persistence.load(), before);
    assert.equal(JSON.parse(await readFile(path, "utf8")).transcriptFormatVersion, 1);
    assert.equal((await persistence.upgradeFormat()).status, "unchanged");
    await persistence.append({ ...entry, sequence: 2, entryId: "entry-2" });
    const lines = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(lines.map(row => row.transcriptFormatVersion), [1, 1]);
    assert.equal((await persistence.load()).entries.length, 2);
  } finally { await persistence.close(); }
});

test("failed migration keeps the original snapshot and cannot publish a partial upgrade", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-history-migration-failure-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "history.jsonl");
  const bytes = JSON.stringify(entry) + "\n" + JSON.stringify({ ...entry, sequence: 2, entryId: "entry-1" }) + "\n";
  await writeFile(path, bytes);
  const persistence = new JsonlSessionPersistence({ path });
  try {
    await assert.rejects(persistence.upgradeFormat(), /unique/);
    assert.equal(await readFile(path, "utf8"), bytes);
    assert.deepEqual((await readdir(root)).sort(), ["history.jsonl", "history.jsonl.writer.lock"]);
  } finally { await persistence.close(); }
  const reopened = new JsonlSessionPersistence({ path });
  assert.equal((await reopened.load()).entries.length, 2);
  assert.equal(await readFile(path, "utf8"), bytes);
});
