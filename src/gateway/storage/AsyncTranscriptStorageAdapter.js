import { JsonlTranscriptWriter } from "../../session/transcript/JsonlTranscriptWriter.js";
import { replayTranscriptEntries } from "../../session/transcript/TranscriptReplay.js";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { createAgentProjectSessionStorage, } from "../../session/storage/ProjectSessionStorage.js";
import { InMemorySessionProjectionCheckpointStore } from "../../session/projection/checkpoint/index.js";
/**
 * Builds a `nativeSessionStorage` adapter whose primary and subagent
 * transcript records are persisted through a host-owned async store.
 *
 * It deliberately changes the transcript boundary only. Optional store index
 * operations can also serve session list/delete and atomic transcript
 * creation. When the store also supports `replace`, referenced sidechain
 * transcript payloads are copied for a fork. File-history checkpoint blobs
 * can use the optional host store. When `toolResultArtifacts` is supplied,
 * oversized text/media payloads are durable in that store while the Gateway
 * recreates its workspace-local `read_file`/media cache on resume.
 */
export function createGatewayAsyncTranscriptStorageAdapter(options) {
    const createStorage = (input) => {
        const keyForPath = (transcriptPath) => Object.freeze({
            projectRoot: input.projectRoot,
            pilotHome: input.pilotHome,
            sessionId: input.sessionId,
            transcriptPath,
        });
        const storageProvider = {
            create(storageInput) {
                const key = keyForPath(storageInput.transcriptPath);
                return {
                    persistence: {
                        append: async (entry) => {
                            await options.store.append(key, structuredClone(entry));
                        },
                        load: async () => cloneReadResult(await options.store.read(key)),
                        flush: async () => { },
                    },
                    projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
                };
            },
        };
        const base = options.createSessionStorage?.(input) ?? createAgentProjectSessionStorage({
            ...input,
            storageProvider,
        });
        const appendEntry = async (transcriptPath, entry) => {
            await options.store.append(keyForPath(transcriptPath), structuredClone(entry));
        };
        const transcript = new JsonlTranscriptWriter({
            path: base.transcriptPath,
            now: input.now,
            eventStore: base.events,
            subagentTranscriptPath: base.subagentTranscriptPath,
            appendEntry,
        });
        return {
            ...base,
            transcript,
            externalTranscriptStore: true,
            readTranscript: async (readOptions) => cloneReadResult(await options.store.read(keyForPath(base.transcriptPath), readOptions)),
            readTranscriptAtPath: async (transcriptPath, readOptions) => cloneReadResult(await options.store.read(keyForPath(transcriptPath), readOptions)),
            ...(options.store.has
                ? { transcriptExists: () => options.store.has(keyForPath(base.transcriptPath)) }
                : {}),
            ...(options.store.delete
                ? { deleteTranscript: () => options.store.delete(keyForPath(base.transcriptPath)) }
                : {}),
            ...(options.store.deleteSession
                ? { deleteSessionTranscripts: () => options.store.deleteSession(keyForPath(base.transcriptPath)) }
                : {}),
            ...(options.store.replace
                ? {
                    replaceTranscript: (entries) => options.store.replace(keyForPath(base.transcriptPath), entries.map((entry) => structuredClone(entry))),
                }
                : {}),
            ...(options.store.prepareReplacement && options.store.finalizeReplacement
                ? {
                    prepareTranscriptReplacement: (replacement) => options.store.prepareReplacement(keyForPath(base.transcriptPath), {
                        transactionId: replacement.transactionId,
                        replacementTurnId: replacement.replacementTurnId,
                        entries: replacement.entries.map((entry) => structuredClone(entry)),
                        ...(replacement.owner ? { owner: { ...replacement.owner } } : {}),
                    }),
                    finalizeTranscriptReplacement: (input) => options.store.finalizeReplacement(keyForPath(base.transcriptPath), input),
                }
                : {}),
            ...(options.store.recoverReplacements
                ? {
                    recoverTranscriptReplacements: () => options.store.recoverReplacements(keyForPath(base.transcriptPath)),
                }
                : {}),
            ...(options.store.replace
                ? {
                    copyTranscriptSidechains: async (fork) => {
                        const sourceReader = fork.sourceStorage.readTranscriptAtPath;
                        if (!sourceReader) {
                            throw new Error("The configured source transcript storage cannot read sidechain payloads for fork creation.");
                        }
                        const copied = new Set();
                        const copyFromParent = async (sourceParentPath, targetParentPath, sourceEntries) => {
                            for (const entry of sourceEntries) {
                                if (entry.type !== "subagent_started")
                                    continue;
                                const sourceSidechainPath = resolve(dirname(sourceParentPath), entry.transcriptRelativePath);
                                if (copied.has(sourceSidechainPath))
                                    continue;
                                copied.add(sourceSidechainPath);
                                const transformedStart = fork.transformEntry(structuredClone(entry));
                                if (transformedStart.type !== "subagent_started") {
                                    throw new Error("Fork sidechain transform changed a subagent_started transcript entry type.");
                                }
                                const targetSidechainPath = resolve(dirname(targetParentPath), transformedStart.transcriptRelativePath);
                                const sourceResult = await sourceReader(sourceSidechainPath);
                                const errors = sourceResult.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
                                if (errors.length > 0) {
                                    throw new Error(`Cannot copy fork sidechain transcript ${sourceSidechainPath}: ${errors.map((diagnostic) => diagnostic.message).join("; ")}`);
                                }
                                const copiedEntries = sourceResult.entries.map((sourceEntry) => fork.transformEntry(structuredClone(sourceEntry)));
                                await options.store.replace(keyForPath(targetSidechainPath), copiedEntries.map((copiedEntry) => structuredClone(copiedEntry)));
                                await copyFromParent(sourceSidechainPath, targetSidechainPath, sourceResult.entries);
                            }
                        };
                        await copyFromParent(fork.sourceStorage.transcriptPath, base.transcriptPath, fork.sourceTranscriptEntries);
                    },
                }
                : {}),
            ...(options.store.fileHistoryBackups
                ? {
                    fileHistoryBackupStorage: {
                        write: (backupFileName, bytes) => options.store.fileHistoryBackups.write(keyForPath(base.transcriptPath), backupFileName, bytes.slice()),
                        read: async (backupFileName) => {
                            const bytes = await options.store.fileHistoryBackups.read(keyForPath(base.transcriptPath), backupFileName);
                            return bytes?.slice();
                        },
                        delete: (backupFileName) => options.store.fileHistoryBackups.delete(keyForPath(base.transcriptPath), backupFileName),
                    },
                    deleteFileHistoryBackups: async () => {
                        await options.store.fileHistoryBackups.deleteAll(keyForPath(base.transcriptPath));
                    },
                    copyFileHistoryBackups: async (fork) => {
                        const sourceBackups = fork.sourceStorage.fileHistoryBackupStorage;
                        if (!sourceBackups) {
                            throw new Error("The configured source transcript storage cannot read file-history backup payloads for fork creation.");
                        }
                        const names = new Set();
                        for (const entry of fork.sourceTranscriptEntries) {
                            if (entry.type !== "file_snapshot_recorded")
                                continue;
                            for (const backup of Object.values(entry.trackedFileBackups)) {
                                if (backup.backupFileName)
                                    names.add(backup.backupFileName);
                            }
                        }
                        for (const backupFileName of names) {
                            const bytes = await sourceBackups.read(backupFileName);
                            // Match the filesystem fork behavior: a transcript can refer
                            // to a manually-pruned backup, which remains a recoverable
                            // "missing" checkpoint rather than making the whole fork fail.
                            if (!bytes)
                                continue;
                            await options.store.fileHistoryBackups.write(keyForPath(base.transcriptPath), backupFileName, bytes.slice());
                        }
                    },
                }
                : {}),
            ...(options.store.toolResultArtifacts
                ? {
                    toolResultArtifactStorage: {
                        write: (artifactName, bytes) => options.store.toolResultArtifacts.write(keyForPath(base.transcriptPath), artifactName, bytes.slice()),
                        read: async (artifactName) => {
                            const bytes = await options.store.toolResultArtifacts.read(keyForPath(base.transcriptPath), artifactName);
                            return bytes?.slice();
                        },
                        delete: (artifactName) => options.store.toolResultArtifacts.delete(keyForPath(base.transcriptPath), artifactName),
                        deleteAll: () => options.store.toolResultArtifacts.deleteAll(keyForPath(base.transcriptPath)),
                    },
                    deleteToolResultArtifacts: async () => {
                        await options.store.toolResultArtifacts.deleteAll(keyForPath(base.transcriptPath));
                    },
                    copyToolResultArtifacts: async (fork) => {
                        const sourceArtifacts = fork.sourceStorage.toolResultArtifactStorage;
                        if (!sourceArtifacts)
                            return;
                        const names = new Set();
                        const seenSidechains = new Set();
                        const collect = async (sourceParentPath, entries) => {
                            for (const entry of entries) {
                                collectToolResultArtifactNames(entry, fork.sourceStorage.toolResultsDir, names);
                                if (entry.type !== "subagent_started")
                                    continue;
                                const sourceSidechainPath = resolve(dirname(sourceParentPath), entry.transcriptRelativePath);
                                if (seenSidechains.has(sourceSidechainPath))
                                    continue;
                                seenSidechains.add(sourceSidechainPath);
                                const sourceReader = fork.sourceStorage.readTranscriptAtPath;
                                if (!sourceReader)
                                    continue;
                                const sourceResult = await sourceReader(sourceSidechainPath);
                                const errors = sourceResult.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
                                if (errors.length > 0) {
                                    throw new Error(`Cannot inspect fork sidechain transcript ${sourceSidechainPath}: ${errors.map((diagnostic) => diagnostic.message).join("; ")}`);
                                }
                                await collect(sourceSidechainPath, sourceResult.entries);
                            }
                        };
                        await collect(fork.sourceStorage.transcriptPath, fork.sourceTranscriptEntries);
                        for (const artifactName of names) {
                            const bytes = await sourceArtifacts.read(artifactName);
                            // A transcript may reference a manually pruned payload. Match
                            // filesystem fork behavior by retaining that missing state.
                            if (!bytes)
                                continue;
                            await options.store.toolResultArtifacts.write(keyForPath(base.transcriptPath), artifactName, bytes.slice());
                        }
                    },
                }
                : {}),
        };
    };
    return {
        getProjectChatDir(input) {
            if (options.getProjectChatDir)
                return options.getProjectChatDir(input);
            return createAgentProjectSessionStorage({ ...input, sessionId: "gateway-chat-dir" }).chatDir;
        },
        createSessionStorage: createStorage,
        ...(options.store.list
            ? {
                listSessions: async (input) => {
                    const records = await options.store.list({
                        projectRoot: input.projectRoot,
                        pilotHome: input.pilotHome,
                    });
                    const selected = records.filter(record => input.includeInternal || !/^always-on-(discovery|workspace|report)[:\-]/.test(record.sessionId));
                    const settled = await Promise.allSettled(selected.map(async (record) => {
                        const storage = createStorage({ ...input, sessionId: record.sessionId });
                        let session;
                        const errors = [];
                        try {
                            session = projectSessionInfo(record, await storage.readTranscript());
                        }
                        catch (error) {
                            errors.push(error);
                        }
                        try {
                            await storage.dispose();
                        }
                        catch (error) {
                            errors.push(error);
                        }
                        if (errors.length === 1)
                            throw errors[0];
                        if (errors.length > 1)
                            throw new AggregateError(errors, "Failed to list and release temporary session storage.", { cause: errors[0] });
                        return session;
                    }));
                    const failures = settled.filter(result => result.status === "rejected").map(result => result.reason);
                    if (failures.length === 1)
                        throw failures[0];
                    if (failures.length > 1)
                        throw new AggregateError(failures, "Failed to list sessions.", { cause: failures[0] });
                    const sessions = settled.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
                    const offset = Math.max(0, input.offset ?? 0);
                    const limit = input.limit ?? sessions.length;
                    return sessions
                        .filter((session) => session !== undefined)
                        .sort((left, right) => right.lastModified - left.lastModified)
                        .slice(offset, limit === 0 ? undefined : offset + limit);
                },
            }
            : {}),
    };
}
function collectToolResultArtifactNames(entry, sourceToolResultsDir, names) {
    const messages = entry.type === "accepted_input"
        ? entry.messages
        : entry.type === "assistant_message" || entry.type === "tool_result_message" || entry.type === "durable_message"
            ? [entry.message]
            : [];
    for (const message of messages) {
        for (const block of message.content) {
            if (block.type !== "tool_result_reference" && block.type !== "media_reference")
                continue;
            const path = resolve(block.path);
            const rel = relative(sourceToolResultsDir, path);
            if (!rel || rel.startsWith("..") || isAbsolute(rel) || dirname(rel) !== ".")
                continue;
            names.add(basename(path));
        }
    }
}
function cloneReadResult(result) {
    return {
        entries: result.entries.map((entry) => structuredClone(entry)),
        diagnostics: result.diagnostics.map((diagnostic) => ({ ...diagnostic })),
    };
}
function projectSessionInfo(record, transcript) {
    if (transcript.entries.length === 0 || transcript.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
        return undefined;
    }
    const replay = replayTranscriptEntries(transcript.entries);
    const metadata = replay.metadata;
    const prompts = transcript.entries
        .filter((entry) => entry.type === "accepted_input")
        .flatMap((entry) => entry.messages)
        .flatMap((message) => message.content)
        .filter((block) => block.type === "text")
        .map((block) => block.text.trim())
        .filter(Boolean);
    const firstPrompt = prompts[0];
    const lastPrompt = prompts.at(-1);
    const summary = metadata.title?.trim() || metadata.aiTitle?.trim() || lastPrompt || firstPrompt;
    if (!summary)
        return undefined;
    const firstEntry = transcript.entries[0];
    return {
        sessionId: record.sessionId,
        summary,
        lastModified: record.lastModified,
        fileSize: record.fileSize,
        customTitle: metadata.title,
        aiTitle: metadata.aiTitle,
        firstPrompt,
        tag: metadata.tag,
        createdAt: firstEntry ? Date.parse(firstEntry.createdAt) : undefined,
        parentSessionId: metadata.parentSessionId,
        forkedFromTurnId: metadata.forkedFromTurnId,
    };
}
