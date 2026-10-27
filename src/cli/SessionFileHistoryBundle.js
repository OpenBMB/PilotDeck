import { FILE_HISTORY_PROJECTION_NAMES, FileHistoryStore, requireSessionProjectionValue, } from "../session/index.js";
/**
 * Composes the per-session file-history consumer over existing durable
 * storage. The storage runtime remains the sole event/projection owner.
 */
export class SessionFileHistoryBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    compose() {
        const fileHistory = new FileHistoryStore({
            observation: this.options.observation,
            sessionId: this.options.sessionKey,
            backupDir: this.options.backupRoot ?? this.options.storage.fileHistoryDir,
            fs: this.options.fs,
            now: this.options.now,
            backupStorage: this.options.fs ? undefined : this.options.storage.fileHistoryBackupStorage,
            onSnapshotRecorded: (snapshot, snapshotKind) => this.options.storage.transcript.recordFileHistorySnapshot(this.options.sessionKey, snapshot.messageId, snapshot, snapshotKind),
        });
        const projectionSnapshot = this.options.storage.projections.snapshot([
            FILE_HISTORY_PROJECTION_NAMES.snapshots,
        ]);
        fileHistory.replayFromTranscript(requireSessionProjectionValue(projectionSnapshot, FILE_HISTORY_PROJECTION_NAMES.snapshots).flatMap((entry) => {
            const timestamp = entry.timestamp ?? entry.snapshotTimestamp;
            return timestamp ? [{ ...entry, timestamp }] : [];
        }));
        return fileHistory;
    }
}
