import { checkpointRecord, checkpointTranscriptEntries } from "./SessionProjectionCheckpointCodec.js";
import { SessionProjectionRegistry } from "./SessionProjectionRegistry.js";
export const FILE_HISTORY_PROJECTION_NAMES = {
    snapshots: "file-history.snapshots",
};
const fileHistorySnapshotProjection = {
    name: FILE_HISTORY_PROJECTION_NAMES.snapshots,
    version: 1,
    create: () => ({ entries: [], indexByMessageId: new Map() }),
    reduce(state, entry) {
        if (entry.type !== "file_snapshot_recorded")
            return state;
        const existingIndex = state.indexByMessageId.get(entry.messageId);
        if (existingIndex === undefined) {
            const indexByMessageId = new Map(state.indexByMessageId);
            indexByMessageId.set(entry.messageId, state.entries.length);
            return {
                entries: [...state.entries, entry],
                indexByMessageId,
            };
        }
        const entries = [...state.entries];
        entries[existingIndex] = entry;
        return { entries, indexByMessageId: state.indexByMessageId };
    },
    finalize: (state) => state.entries,
    checkpoint: {
        encode: (state) => ({ entries: state.entries }),
        decode(value) {
            const record = checkpointRecord(value, "file history");
            const entries = checkpointTranscriptEntries(record.entries, ["file_snapshot_recorded"], "file history entries");
            const indexByMessageId = new Map();
            entries.forEach((entry, index) => indexByMessageId.set(entry.messageId, index));
            return { entries, indexByMessageId };
        },
    },
};
export function registerFileHistoryProjections(registry) {
    registry.register(fileHistorySnapshotProjection);
}
export function createFileHistoryProjectionRegistry() {
    const registry = new SessionProjectionRegistry();
    registerFileHistoryProjections(registry);
    return registry;
}
export function projectFileHistorySnapshots(entries, registry = createFileHistoryProjectionRegistry()) {
    return registry.project(FILE_HISTORY_PROJECTION_NAMES.snapshots, entries);
}
