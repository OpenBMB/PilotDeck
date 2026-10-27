import { isAbsolute, resolve } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { createAgentProjectSessionStorage, listProjectSessions, } from "../../session/index.js";
/**
 * Resolves one native session storage instance. With no adapter it produces
 * the historical PilotDeck project layout exactly as before.
 * @deprecated Use createGatewayNativeSessionStorageAsync for owned acquisition.
 * This synchronous compatibility entry cannot await rollback after validation
 * fails; callers using it retain responsibility for invalid acquired resources.
 */
export function createGatewayNativeSessionStorage(input, adapter) {
    const normalized = Object.freeze({ ...input });
    const expectedChatDir = resolveGatewayNativeProjectChatDir(normalized, adapter);
    const storage = adapter
        ? adapter.createSessionStorage(normalized)
        : createAgentProjectSessionStorage(normalized);
    validateNativeSessionStorage(storage, expectedChatDir);
    return storage;
}
/** Acquires owned native storage and awaits rollback before validation rejects. */
export async function createGatewayNativeSessionStorageAsync(input, adapter) {
    const normalized = Object.freeze({ ...input });
    const expectedChatDir = resolveGatewayNativeProjectChatDir(normalized, adapter);
    const storage = adapter
        ? adapter.createSessionStorage(normalized)
        : createAgentProjectSessionStorage(normalized);
    try {
        validateNativeSessionStorage(storage, expectedChatDir);
    }
    catch (error) {
        try {
            if (storage != null && typeof storage.dispose === "function")
                await storage.dispose();
        }
        catch (cleanupError) {
            throw new AggregateError([error, cleanupError], "Native session storage validation and rollback failed.", { cause: error });
        }
        throw error;
    }
    return storage;
}
/** Resolves the stable native transcript directory without inventing a session id. */
export function resolveGatewayNativeProjectChatDir(input, adapter) {
    const normalized = Object.freeze({ ...input });
    const chatDir = adapter
        ? adapter.getProjectChatDir(normalized)
        : getPilotProjectChatDir(normalized.projectRoot, normalized.pilotHome);
    if (typeof chatDir !== "string" || !isAbsolute(chatDir)) {
        throw new Error("Gateway nativeSessionStorage adapter returned a non-absolute project chatDir.");
    }
    return resolve(chatDir);
}
/** Catalog view over the same host-owned native storage used by sessions. */
export function createGatewayNativeSessionCatalog(adapter) {
    return Object.freeze({
        async list(input) {
            if (adapter.listSessions) {
                return adapter.listSessions(Object.freeze({
                    projectRoot: input.projectRoot,
                    pilotHome: input.pilotHome,
                    ...(input.limit !== undefined ? { limit: input.limit } : {}),
                    ...(input.offset !== undefined ? { offset: input.offset } : {}),
                    ...(input.includeInternal !== undefined ? { includeInternal: input.includeInternal } : {}),
                }));
            }
            return listProjectSessions({
                ...input,
                chatDir: resolveGatewayNativeProjectChatDir(input, adapter),
            });
        },
    });
}
function validateNativeSessionStorage(storage, expectedChatDir) {
    if (!storage || typeof storage !== "object") {
        throw new Error("Gateway nativeSessionStorage adapter must return an AgentProjectSessionStorage object.");
    }
    for (const [label, value] of Object.entries({
        chatDir: storage.chatDir,
        transcriptPath: storage.transcriptPath,
        toolResultsDir: storage.toolResultsDir,
        fileHistoryDir: storage.fileHistoryDir,
        subagentsDir: storage.subagentsDir,
    })) {
        if (typeof value !== "string" || !isAbsolute(value)) {
            throw new Error(`Gateway nativeSessionStorage adapter returned a non-absolute ${label}.`);
        }
    }
    if (resolve(storage.chatDir) !== expectedChatDir) {
        throw new Error("Gateway nativeSessionStorage adapter returned a chatDir different from getProjectChatDir().");
    }
    if (typeof storage.subagentTranscriptPath !== "function") {
        throw new Error("Gateway nativeSessionStorage adapter must provide subagentTranscriptPath().");
    }
    const transcript = storage.transcript;
    if (!transcript
        || typeof transcript.recordAcceptedInput !== "function"
        || typeof transcript.recordDurableMessage !== "function"
        || typeof transcript.recordTurnResult !== "function"
        || typeof transcript.recordSessionMetadata !== "function"
        || typeof transcript.recordAgentStatusMessage !== "function"
        || typeof transcript.recordFileSnapshot !== "function"
        || typeof transcript.restoreState !== "function"
        || typeof transcript.forSubagent !== "function"
        || typeof transcript.relativeSubagentPath !== "function"
        || typeof transcript.recordSubagentStarted !== "function"
        || typeof transcript.recordSubagentCompleted !== "function") {
        throw new Error("Gateway nativeSessionStorage adapter must provide a JsonlTranscriptWriter-compatible transcript.");
    }
}
