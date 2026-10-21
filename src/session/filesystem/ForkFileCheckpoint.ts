import type { AgentTranscriptEntry, FileHistorySnapshotRecord } from "../transcript/TranscriptEntry.js";

export type ForkFileCheckpoint = Readonly<{
  semantics: "before_turn"; sourceTurnId: string; sourceEntryId: string; sourceSequence: number;
}>;

/** Select pre-edit backups independently from the business history carried by a fork. */
export function selectBeforeTurnFileCheckpoint(entries: readonly AgentTranscriptEntry[],
  accepted: { entryId: string; sequence: number; turnId: string }):
  | { status: "available"; snapshot: FileHistorySnapshotRecord; checkpoint: ForkFileCheckpoint }
  | { status: "unavailable"; reason: string } {
  const position = entries.find(entry => entry.entryId === accepted.entryId && entry.sequence === accepted.sequence);
  const unavailable = (reason: string) => ({ status: "unavailable" as const, reason });
  if (position?.type !== "accepted_input" || position.turnId !== accepted.turnId) return unavailable("checkpoint_position_unavailable");
  const snapshots = entries.filter(entry => entry.type === "file_snapshot_recorded" && entry.sessionId === position.sessionId
    && entry.sequence > position.sequence).sort((left, right) => left.sequence - right.sequence);
  const backups: FileHistorySnapshotRecord["trackedFileBackups"] = {};
  const expected: NonNullable<FileHistorySnapshotRecord["expectedFileStates"]> = {};
  let timestamp: string | undefined;
  for (const entry of snapshots) {
    if (entry.type !== "file_snapshot_recorded" || entry.messageId !== accepted.turnId) continue;
    if (entry.turnId !== accepted.turnId || !entry.entryId) return unavailable("checkpoint_identity_unavailable");
    timestamp ??= entry.timestamp ?? entry.snapshotTimestamp;
    for (const [path, backup] of Object.entries(entry.trackedFileBackups)) {
      if (backups[path]) continue;
      if (backup.version !== 1 || !Number.isFinite(Date.parse(backup.backupTime))) return unavailable("checkpoint_pre_edit_unproven");
      backups[path] = structuredClone(backup);
    }
  }
  if (!timestamp || !Object.keys(backups).length) return unavailable("selected_checkpoint_unavailable");
  for (const entry of snapshots) {
    if (entry.type !== "file_snapshot_recorded") continue;
    for (const [path, state] of Object.entries(entry.expectedFileStates ?? {})) {
      if (backups[path]) expected[path] = structuredClone(state);
    }
  }
  if (Object.keys(backups).some(path => !expected[path])) return unavailable("checkpoint_current_state_unproven");
  return { status: "available", snapshot: { messageId: accepted.turnId, trackedFileBackups: backups,
    expectedFileStates: expected, timestamp }, checkpoint: { semantics: "before_turn", sourceTurnId: accepted.turnId,
      sourceEntryId: accepted.entryId, sourceSequence: accepted.sequence } };
}
