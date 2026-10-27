/** Prepare or finalize the latest-turn replacement through selected session storage. */
import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { mergeMetadata } from "../../session/metadata/SessionMetadataStore.js";
import { createProjectSessionReplacementPort, readAgentProjectSessionPersistence, recoverNodeProjectSessionReplacements, } from "../../session/index.js";
export const recoverPendingLastTurnReplacements = recoverNodeProjectSessionReplacements;
export class ReplaceLastTurnError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "ReplaceLastTurnError";
    }
}
function findLatestAcceptedInput(entries) {
    for (let index = entries.length - 1; index >= 0; index -= 1) {
        const entry = entries[index];
        if (entry.type === "accepted_input")
            return { entry, index };
    }
    return undefined;
}
function latestMetadataSnapshot(entries) {
    return entries.reduce((metadata, entry) => (entry.type === "session_metadata"
        ? mergeMetadata(metadata, entry.metadata)
        : metadata), {});
}
function removeGeneratedTitleFromPrefix(entries) {
    return entries.map((entry) => {
        if (entry.type !== "session_metadata" || entry.metadata.aiTitle === undefined)
            return entry;
        const metadata = { ...entry.metadata };
        delete metadata.aiTitle;
        return { ...entry, metadata };
    });
}
function createPreservedMetadataEntry(entries, preserved, now) {
    const metadata = latestMetadataSnapshot(entries);
    delete metadata.lastPrompt;
    if (!preserved.some((entry) => entry.type === "accepted_input")) {
        delete metadata.firstPrompt;
        delete metadata.aiTitle;
    }
    const hasMetadata = Object.entries(metadata).some(([key, value]) => (key !== "isSnapshot" && key !== "updatedAt" && value !== undefined));
    if (!hasMetadata)
        return undefined;
    const sequence = preserved.reduce((highest, entry) => Math.max(highest, entry.sequence), 0) + 1;
    const parentEntryId = [...preserved]
        .reverse()
        .find((entry) => typeof entry.entryId === "string" && entry.entryId)?.entryId ?? null;
    return {
        type: "session_metadata",
        sessionId: entries[0]?.sessionId ?? "",
        turnId: "metadata-replace",
        sequence,
        createdAt: now.toISOString(),
        entryId: randomUUID(),
        parentEntryId,
        metadata: {
            ...metadata,
            isSnapshot: true,
            updatedAt: now.toISOString(),
        },
    };
}
function createReplacementPlan(entries, input, now) {
    const latest = findLatestAcceptedInput(entries);
    if (!latest) {
        throw new ReplaceLastTurnError("replace_empty_transcript", "No user turn is available to replace.");
    }
    const { entry: latestInput, index: latestInputIndex } = latest;
    if (latestInput.turnId !== input.expectedTurnId) {
        throw new ReplaceLastTurnError("replace_turn_conflict", "The selected message is no longer the latest user turn.");
    }
    const originalPrefix = entries.slice(0, latestInputIndex);
    const replacingFirstInput = !originalPrefix.some((entry) => entry.type === "accepted_input");
    const preserved = replacingFirstInput
        ? removeGeneratedTitleFromPrefix(originalPrefix)
        : originalPrefix;
    // Replacing conversation content must retain the costs already incurred by that turn.
    const settlements = entries.slice(latestInputIndex).filter(entry => entry.type === "model_invocation_settled");
    const retained = [...preserved];
    for (const entry of settlements) {
        const previous = retained.at(-1);
        retained.push({ ...entry, sequence: (previous?.sequence ?? 0) + 1, parentEntryId: previous?.entryId ?? null });
    }
    const metadataEntry = createPreservedMetadataEntry(entries, retained, now);
    return {
        replacedTurnId: latestInput.turnId,
        removedEntryCount: entries.length - latestInputIndex - settlements.length,
        rewrittenEntries: metadataEntry ? [...retained, metadataEntry] : retained,
    };
}
function validateReplacementInput(input) {
    if (typeof input.sessionKey !== "string"
        || !input.sessionKey.trim()
        || typeof input.expectedTurnId !== "string"
        || !input.expectedTurnId.trim()
        || typeof input.replacementTurnId !== "string"
        || !input.replacementTurnId.trim()) {
        throw new ReplaceLastTurnError("replace_invalid_input", "sessionKey, expectedTurnId, and replacementTurnId are required.");
    }
}
function validateTransactionId(transactionId) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(transactionId)) {
        throw new ReplaceLastTurnError("replace_invalid_transaction", "The replacement transaction is invalid.");
    }
}
export async function replaceLastWebSessionTurn(input, options) {
    validateReplacementInput(input);
    let primary;
    try {
        return await prepareLastWebSessionTurnReplacement(input, options);
    }
    catch (error) {
        primary = { error };
        throw error;
    }
    finally {
        if (options.storage && options.disposeStorage !== false) {
            try {
                await options.storage.dispose();
            }
            catch (error) {
                logCaughtError("web/server/replaceLastTurn.dispose", error);
                if (primary)
                    throw new AggregateError([primary.error, error], "Failed to replace turn and dispose storage.", { cause: primary.error });
                throw error;
            }
        }
    }
}
async function prepareLastWebSessionTurnReplacement(input, options) {
    const projectRoot = input.projectKey ?? options.projectRoot;
    const { entries, diagnostics } = options.storage
        ? await options.storage.restore()
        : await readAgentProjectSessionPersistence({
            projectRoot,
            pilotHome: options.pilotHome,
            sessionId: input.sessionKey,
            ...(options.storageProvider ? { storageProvider: options.storageProvider } : {}),
        });
    if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
        throw new ReplaceLastTurnError("replace_invalid_transcript", "The conversation transcript could not be safely rewritten.");
    }
    const now = options.now?.() ?? new Date();
    const plan = createReplacementPlan(entries, input, now);
    const transactionId = randomUUID();
    const replacementPort = resolveReplacementPort(options);
    await replacementPort.prepare({
        projectRoot,
        pilotHome: options.pilotHome,
        ...(options.storage?.chatDir ? { chatDir: options.storage.chatDir } : {}),
        sessionId: input.sessionKey,
        transactionId,
        replacementTurnId: input.replacementTurnId,
        preparedAt: now.toISOString(),
        ...(options.transactionOwner ? { owner: options.transactionOwner } : {}),
        originalEntries: entries,
        replacementEntries: plan.rewrittenEntries,
    });
    return {
        sessionKey: input.sessionKey,
        replacedTurnId: plan.replacedTurnId,
        removedEntryCount: plan.removedEntryCount,
        transactionId,
    };
}
export async function finalizeLastWebSessionTurnReplacement(input, options) {
    if (typeof input.sessionKey !== "string"
        || !input.sessionKey.trim()
        || typeof input.transactionId !== "string"
        || !input.transactionId.trim()) {
        throw new ReplaceLastTurnError("replace_invalid_transaction", "sessionKey and transactionId are required.");
    }
    validateTransactionId(input.transactionId);
    if (input.action !== "commit" && input.action !== "rollback") {
        throw new ReplaceLastTurnError("replace_invalid_action", "Replacement action must be commit or rollback.");
    }
    const replacementPort = resolveReplacementPort(options);
    await replacementPort.finalize({
        projectRoot: input.projectKey ?? options.projectRoot,
        pilotHome: options.pilotHome,
        ...(options.storage?.chatDir ? { chatDir: options.storage.chatDir } : {}),
        sessionId: input.sessionKey,
        transactionId: input.transactionId,
        action: input.action,
    });
    return {
        sessionKey: input.sessionKey,
        transactionId: input.transactionId,
        action: input.action,
    };
}
function resolveReplacementPort(options) {
    if (options.sessionReplacementPort)
        return options.sessionReplacementPort;
    if (options.storage?.prepareTranscriptReplacement && options.storage.finalizeTranscriptReplacement) {
        return {
            prepare: async (input) => options.storage.prepareTranscriptReplacement({
                transactionId: input.transactionId,
                replacementTurnId: input.replacementTurnId,
                owner: input.owner,
                entries: input.replacementEntries,
            }),
            finalize: (input) => options.storage.finalizeTranscriptReplacement({
                transactionId: input.transactionId,
                action: input.action,
            }),
            recover: () => ({ committed: 0, rolledBack: 0, cleaned: 0, skipped: 0, failures: [] }),
        };
    }
    return createProjectSessionReplacementPort({
        ...(options.storageProvider ? { storageProvider: options.storageProvider } : {}),
    });
}
