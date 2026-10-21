import assert from "node:assert/strict";
import test from "node:test";
import { selectBeforeTurnFileCheckpoint } from "../../src/session/filesystem/ForkFileCheckpoint.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";

test("before-turn checkpoint uses first pre-edit bytes and the latest confirmed current-state guard", async () => {
  const writer = new InMemoryTranscriptWriter();
  await writer.recordAcceptedInput("s", "t", [{ role: "user", content: [{ type: "text", text: "edit" }] }]);
  const accepted = writer.entries[0];
  const backup = { backupFileName: "first", version: 1, backupTime: new Date(0).toISOString() };
  await writer.recordSessionEvent("s", "t", { type: "file_snapshot_recorded", messageId: "t", timestamp: new Date(0).toISOString(),
    trackedFileBackups: { "/target/a": backup } });
  await writer.recordSessionEvent("s", "t", { type: "file_snapshot_recorded", messageId: "t", timestamp: new Date(0).toISOString(),
    trackedFileBackups: { "/target/a": { ...backup, backupFileName: "later", version: 2 } }, expectedFileStates: { "/target/a": { exists: false } } });
  await writer.recordSessionEvent("s", "later", { type: "file_snapshot_recorded", messageId: "later", timestamp: new Date(0).toISOString(),
    trackedFileBackups: {}, expectedFileStates: { "/target/a": { exists: true, sha256: "existing-fingerprint" } } });
  const selected = selectBeforeTurnFileCheckpoint(writer.entries, { entryId: accepted.entryId!, sequence: accepted.sequence, turnId: "t" });
  assert.equal(selected.status, "available");
  if (selected.status !== "available") assert.fail("missing checkpoint");
  assert.equal(selected.snapshot.trackedFileBackups["/target/a"].backupFileName, "first");
  assert.deepEqual(selected.snapshot.expectedFileStates?.["/target/a"], { exists: true, sha256: "existing-fingerprint" });
  assert.equal(selected.checkpoint.semantics, "before_turn");
  selected.snapshot.trackedFileBackups["/target/a"].backupFileName = "mutated";
  assert.equal(writer.entries[1].type === "file_snapshot_recorded" && writer.entries[1].trackedFileBackups["/target/a"].backupFileName, "first");
  assert.equal(selectBeforeTurnFileCheckpoint(writer.entries, { entryId: "foreign", sequence: accepted.sequence, turnId: "t" }).status, "unavailable");
});

test("checkpoint never guesses a missing pre-edit backup or current-state guard", async () => {
  const writer = new InMemoryTranscriptWriter();
  await writer.recordAcceptedInput("s", "t", [{ role: "user", content: [{ type: "text", text: "edit" }] }]);
  const accepted = writer.entries[0];
  const position = { entryId: accepted.entryId!, sequence: accepted.sequence, turnId: "t" };
  assert.equal(selectBeforeTurnFileCheckpoint(writer.entries, position).status, "unavailable");
  await writer.recordSessionEvent("s", "t", { type: "file_snapshot_recorded", messageId: "t", timestamp: new Date(0).toISOString(),
    trackedFileBackups: { "/target/a": { backupFileName: "backup", version: 2, backupTime: new Date(0).toISOString() } } });
  assert.deepEqual(selectBeforeTurnFileCheckpoint(writer.entries, position), { status: "unavailable", reason: "checkpoint_pre_edit_unproven" });
  const withoutGuard = writer.entries;
  if (withoutGuard[1].type === "file_snapshot_recorded") withoutGuard[1].trackedFileBackups["/target/a"].version = 1;
  assert.deepEqual(selectBeforeTurnFileCheckpoint(withoutGuard, position), { status: "unavailable", reason: "checkpoint_current_state_unproven" });
});
