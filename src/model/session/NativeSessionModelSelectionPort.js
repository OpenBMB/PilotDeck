import { DialogGatewayError } from "../../gateway/dialog/errors.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence, replayTranscriptEntries, ProjectSessionWriteCoordinator, } from "../../session/index.js";
import { logCatch } from "../../telemetry/catchLog.js";
/**
 * Native provider backed by the existing session transcript. Reads use the
 * persistence definition directly; writes own only their short-lived runtime
 * so they can restore the durable sequence before appending metadata.
 */
export class NativeSessionModelSelectionPort {
    options;
    createStorage;
    readPersistence;
    writeCoordinator;
    constructor(options) {
        this.options = options;
        this.createStorage = options.createStorage ?? ((input) => createAgentProjectSessionStorage(this.storageOptions(input)));
        this.readPersistence = options.readPersistence ?? ((input) => readAgentProjectSessionPersistence(this.storageOptions(input)));
        this.writeCoordinator = options.writeCoordinator ?? new ProjectSessionWriteCoordinator();
    }
    async read(input) {
        this.requireSessionKey(input.sessionKey);
        const replay = replayTranscriptEntries((await this.readPersistence(input)).entries);
        return replay.metadata.modelSelection ?? undefined;
    }
    async write(input) {
        this.requireSessionKey(input.sessionKey);
        await this.writeCoordinator.run(this.writeScope(input), () => this.recordMetadata(input, "model-selection", {
            modelSelection: input.selection,
            updatedAt: this.options.now().toISOString(),
        }));
    }
    async clear(input) {
        this.requireSessionKey(input.sessionKey);
        await this.writeCoordinator.run(this.writeScope(input), () => this.recordMetadata(input, "model-selection-clear", {
            modelSelection: null,
            updatedAt: this.options.now().toISOString(),
        }));
    }
    storageOptions(input) {
        return {
            projectRoot: input.projectKey,
            pilotHome: this.options.pilotHome,
            sessionId: input.sessionKey,
            now: this.options.now,
            storageProvider: this.options.storageProvider,
        };
    }
    writeScope(input) {
        return {
            projectRoot: input.projectKey,
            pilotHome: this.options.pilotHome,
            sessionId: input.sessionKey,
        };
    }
    async recordMetadata(input, turnId, metadata) {
        const storage = this.createStorage(input);
        let recordError;
        try {
            await storage.restore();
            await storage.transcript.recordSessionMetadata(input.sessionKey, turnId, metadata);
        }
        catch (error) {
            logCatch("error", "model.session_selection.record", error, { sessionId: input.sessionKey, turnId });
            recordError = error;
        }
        try {
            await storage.dispose();
        }
        catch (disposeError) {
            logCatch("error", "model.session_selection.dispose", disposeError, { sessionId: input.sessionKey, turnId });
            if (recordError) {
                throw new AggregateError([recordError, disposeError], `Failed to record and dispose session model selection storage for ${input.sessionKey}.`);
            }
            throw disposeError;
        }
        if (recordError)
            throw recordError;
    }
    requireSessionKey(sessionKey) {
        if (!sessionKey?.trim()) {
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        }
    }
}
