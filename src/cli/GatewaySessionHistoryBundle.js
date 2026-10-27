import { logCaughtError } from "../composition/catchLogging.js";
import { createAgentProjectSessionStorage, ProjectSessionWriteCoordinator, } from "../session/index.js";
import { forkWebSession, resolveNativeForkChatDir, } from "../web/server/forkSession.js";
import { readSubagentWebMessages, readWebSessionMessages, } from "../web/server/readSessionMessages.js";
import { finalizeLastWebSessionTurnReplacement, replaceLastWebSessionTurn, } from "../web/server/replaceLastTurn.js";
/**
 * Gateway consumer for session-history and transcript-edit operations.
 * Session storage, replay projections, and replacement transaction state stay
 * with their existing providers; this bundle only maps Gateway inputs to them.
 */
export class GatewaySessionHistoryBundle {
    options;
    providers;
    writeCoordinator;
    constructor(options) {
        this.options = options;
        this.providers = {
            readSessionMessages: readWebSessionMessages,
            readSubagentMessages: readSubagentWebMessages,
            forkSession: forkWebSession,
            replaceLastTurn: replaceLastWebSessionTurn,
            finalizeLastTurnReplacement: finalizeLastWebSessionTurnReplacement,
            createStorage: createAgentProjectSessionStorage,
            ...options.providers,
        };
        this.writeCoordinator = options.writeCoordinator ?? new ProjectSessionWriteCoordinator();
    }
    async readSessionMessages(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        const storage = await this.resolveStorage(projectRoot, input.sessionKey);
        return this.withTemporaryStorage(storage, () => this.providers.readSessionMessages(input, {
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionCatalog: this.options.sessionCatalog,
            ...(storage ? { storage } : { storageProvider: this.options.storageProvider }),
            maxContextTokens: this.options.maxContextTokens,
            maxOutputTokens: this.options.maxOutputTokens,
            now: this.options.now,
        }));
    }
    async readSubagentMessages(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        const storage = await this.resolveStorage(projectRoot, input.parentSessionId ?? input.sessionKey);
        return this.withTemporaryStorage(storage, () => this.providers.readSubagentMessages(input, {
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionCatalog: this.options.sessionCatalog,
            ...(storage ? { storage } : { storageProvider: this.options.storageProvider }),
            now: this.options.now,
        }));
    }
    async forkSession(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        return this.providers.forkSession(input, {
            sessionForkPort: this.options.sessionForkPort,
            restoreForkFiles: this.options.restoreForkFiles,
            executionStorageFork: this.options.executionStorageFork,
            retargetExecutionEntry: this.options.retargetExecutionEntry,
            projectRoot,
            pilotHome: this.options.pilotHome,
            ...(this.options.resolveStorage
                ? { storageForSession: (sessionId) => this.options.resolveStorage({ projectRoot, sessionId, now: this.options.now }) }
                : {
                    storageProvider: this.options.storageProvider,
                }),
            now: this.options.now,
        });
    }
    async queryForkOperation(input) {
        const port = this.options.sessionForkPort;
        const query = port?.queryOperation;
        if (!query)
            throw new Error("Fork operation queries are unavailable for the selected persistence provider.");
        const projectRoot = this.projectRoot(input.projectKey);
        const storage = await this.resolveStorage(projectRoot, input.sessionKey);
        const state = await this.withTemporaryStorage(storage, () => {
            const chatDir = storage ? resolveNativeForkChatDir(storage, input.sessionKey) : undefined;
            return query.call(port, { projectRoot, pilotHome: this.options.pilotHome,
                sourceSessionId: input.sessionKey, operationId: input.operationId, ...(chatDir ? { chatDir } : {}) });
        });
        return { operationId: state.operationId, status: state.status,
            ...(state.result ? { result: state.result } : {}) };
    }
    async replaceLastTurn(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        const storage = await this.resolveStorage(projectRoot, input.sessionKey);
        return this.withTemporaryStorage(storage, () => this.providers.replaceLastTurn(input, {
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionReplacementPort: this.options.sessionReplacementPort,
            ...(storage
                ? { storage, disposeStorage: false }
                : {
                    storageProvider: this.options.storageProvider,
                }),
            now: this.options.now,
            transactionOwner: this.options.transactionOwner,
        }));
    }
    async finalizeLastTurnReplacement(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        const storage = await this.resolveStorage(projectRoot, input.sessionKey);
        return this.withTemporaryStorage(storage, () => this.providers.finalizeLastTurnReplacement(input, {
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionReplacementPort: this.options.sessionReplacementPort,
            ...(storage
                ? { storage }
                : {
                    storageProvider: this.options.storageProvider,
                }),
            now: this.options.now,
        }));
    }
    async recordAgentStatusMessage(input) {
        const projectRoot = this.projectRoot(input.projectKey);
        return this.writeCoordinator.run({
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionId: input.sessionKey,
        }, () => this.recordStatusMessage(projectRoot, input));
    }
    async recordStatusMessage(projectRoot, input) {
        const storage = await this.resolveStorage(projectRoot, input.sessionKey) ?? this.providers.createStorage({
            projectRoot,
            pilotHome: this.options.pilotHome,
            sessionId: input.sessionKey,
            now: this.options.now,
            storageProvider: this.options.storageProvider,
        });
        let recordFailure;
        try {
            await storage.restore();
            await storage.transcript.recordAgentStatusMessage(input.sessionKey, input.turnId, input.status);
        }
        catch (error) {
            logCaughtError("cli/GatewaySessionHistoryBundle.GatewaySessionHistoryBundle.recordStatusMessage:226", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, turnId: input?.turnId }));
            recordFailure = { error };
        }
        try {
            await storage.dispose();
        }
        catch (disposeError) {
            logCaughtError("cli/GatewaySessionHistoryBundle.GatewaySessionHistoryBundle.recordStatusMessage:231", disposeError, () => disposeError instanceof Error && (disposeError.name === "AbortError" || disposeError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, turnId: input?.turnId }));
            if (recordFailure) {
                throw new AggregateError([recordFailure.error, disposeError], `Failed to record and dispose Gateway status storage for ${input.sessionKey}.`);
            }
            throw disposeError;
        }
        if (recordFailure)
            throw recordFailure.error;
        return { recorded: true };
    }
    projectRoot(projectKey) {
        return projectKey ? projectKey : this.options.fallbackProjectRoot;
    }
    async withTemporaryStorage(storage, operation) {
        let primary;
        try {
            return await operation();
        }
        catch (error) {
            logCaughtError("cli/GatewaySessionHistoryBundle.GatewaySessionHistoryBundle.withTemporaryStorage:252", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            primary = { error };
            throw error;
        }
        finally {
            try {
                await storage?.dispose();
            }
            catch (error) {
                logCaughtError("cli/GatewaySessionHistoryBundle.GatewaySessionHistoryBundle.withTemporaryStorage:258", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                if (primary)
                    throw new AggregateError([primary.error, error], "Failed to use and dispose history storage.", { cause: primary.error });
                throw error;
            }
        }
    }
    resolveStorage(projectRoot, sessionId) {
        return this.options.resolveStorage?.({ projectRoot, sessionId, now: this.options.now });
    }
}
