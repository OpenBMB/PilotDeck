import { createAgentSessionStateFromReplay, } from "../session/AgentSession.js";
import { createAgentSessionWithStorageAsync, } from "../session/createAgentSession.js";
import { createSubagentProjectSessionStorage, readSubagentProjectSessionPersistence, replayTranscriptEntries, } from "../../session/index.js";
import { getSubagentDefinition } from "./builtinSubagentTypes.js";
import { createSubagentRuntimeComposition } from "./SubagentRuntimeComposition.js";
import { logLoopCatch } from "../loop/catchLogging.js";
/**
 * Host session composition for the continuation manager. It owns no child
 * handles itself: the manager does. This host only composes a durable child
 * session from the exact live parent binding and its descriptor.
 */
export class SubagentSessionHost {
    options;
    parents = new Map();
    childConfigurator;
    constructor(options = {}) {
        this.options = options;
    }
    /**
     * Bind a parent during its unpublished session configuration. Replacements
     * with the same id are safe because unbind checks the exact handle object.
     */
    bindParent(binding) {
        this.parents.set(binding.parent.sessionId, binding);
        return () => {
            if (this.parents.get(binding.parent.sessionId)?.parent === binding.parent) {
                this.parents.delete(binding.parent.sessionId);
            }
        };
    }
    /** Install the application-owned child consumer wiring for future activations. */
    setChildConfigurator(configurator) {
        this.childConfigurator = configurator;
    }
    async create(request) {
        const binding = this.requireBinding(request.parent);
        return this.createChild({
            childSessionId: request.childSessionId,
            parent: request.parent,
            definition: request.definition,
            parentConfig: request.parentConfig,
            parentDependencies: request.parentDependencies,
            projectStorage: binding.projectStorage,
            resolvedModel: {
                provider: request.descriptor.agentProvider,
                model: request.descriptor.agentModel,
            },
            seedEntries: request.spec.seedEntries,
            seedState: request.parent.session.snapshotForRuntimeReload?.().fileState,
            agentLoopFactory: binding.agentLoopFactory,
            testAgentLoopFactory: binding.testAgentLoopFactory,
            collectFileArtifacts: binding.collectFileArtifacts,
            abortSignal: request.abortSignal,
        });
    }
    async inspect(request) {
        const binding = this.requireBinding(request.parent);
        throwIfAborted(request.abortSignal, "inspect continuable subagent");
        const result = await readSubagentProjectSessionPersistence({
            ...binding.projectStorage,
            parentSessionId: request.parent.sessionId,
            sessionId: request.childSessionId,
        });
        throwIfAborted(request.abortSignal, "inspect continuable subagent");
        return { entries: result.entries };
    }
    async resume(request) {
        const binding = this.requireBinding(request.parent);
        if (request.descriptor.definitionMaxTurns === undefined) {
            throw new Error("Continuable subagent definition turn limit is unavailable.");
        }
        const definition = getSubagentDefinition(request.descriptor.definitionId);
        if (!definition) {
            throw new Error(`Unknown persisted subagent type: ${request.descriptor.definitionId}`);
        }
        return this.createChild({
            childSessionId: request.childSessionId,
            parent: request.parent,
            definition: { ...definition, maxTurns: request.descriptor.definitionMaxTurns ?? undefined },
            parentConfig: binding.config,
            parentDependencies: binding.dependencies,
            projectStorage: binding.projectStorage,
            resolvedModel: {
                provider: request.descriptor.agentProvider,
                model: request.descriptor.agentModel,
            },
            agentLoopFactory: binding.agentLoopFactory,
            testAgentLoopFactory: binding.testAgentLoopFactory,
            collectFileArtifacts: binding.collectFileArtifacts,
            resume: true,
            abortSignal: request.abortSignal,
        });
    }
    async createChild(input) {
        throwIfAborted(input.abortSignal, "materialize continuable subagent");
        const storage = createSubagentProjectSessionStorage({
            ...input.projectStorage,
            parentSessionId: input.parent.sessionId,
            sessionId: input.childSessionId,
            now: input.parentDependencies.now,
        });
        const composition = createSubagentRuntimeComposition({
            definition: input.definition,
            subagentId: input.childSessionId,
            parentSessionId: input.parent.sessionId,
            parentConfig: input.parentConfig,
            parentDependencies: input.parentDependencies,
            resolvedModel: input.resolvedModel,
        });
        let handle;
        try {
            let restoredEntries;
            let initialState;
            let replayEvents;
            let initialMetadata;
            if (input.resume) {
                const restored = await storage.restore();
                restoredEntries = restored.entries;
                const replay = replayTranscriptEntries(restored.entries);
                initialState = createAgentSessionStateFromReplay(input.childSessionId, replay);
                replayEvents = replay.events;
                initialMetadata = replay.metadata;
            }
            else if (input.seedEntries && input.seedEntries.length > 0) {
                validateSeedEntries(input.seedEntries, input.childSessionId);
                for (const entry of input.seedEntries) {
                    await storage.transcript.recordEntry(entry);
                }
                restoredEntries = input.seedEntries;
            }
            throwIfAborted(input.abortSignal, "materialize continuable subagent");
            const created = await createAgentSessionWithStorageAsync({
                sessionId: input.childSessionId,
                config: composition.config,
                seedState: input.seedState,
                dependencies: composition.dependencies,
                storage,
                transcript: storage.transcript,
                ...(initialState ? { initialState } : {}),
                ...(replayEvents ? { replayEvents } : {}),
                ...(initialMetadata ? { initialMetadata } : {}),
                ...(restoredEntries ? { restoredEntries } : {}),
                ownedScope: true,
                collectFileArtifacts: input.collectFileArtifacts,
                agentLoopFactory: input.agentLoopFactory,
                __agentLoopFactory: input.testAgentLoopFactory,
                __configure: (context) => {
                    const configured = this.childConfigurator?.({
                        ...context,
                        projectStorage: input.projectStorage,
                        agentLoopFactory: input.agentLoopFactory,
                        testAgentLoopFactory: input.testAgentLoopFactory,
                        collectFileArtifacts: input.collectFileArtifacts,
                    });
                    return async () => {
                        const errors = [];
                        try {
                            await configured?.();
                        }
                        catch (error) {
                            errors.push(error);
                            logLoopCatch("subagent-session-host:configured-dispose", error, "warn", { sessionId: input.childSessionId });
                        }
                        try {
                            await composition.dispose();
                        }
                        catch (error) {
                            errors.push(error);
                            logLoopCatch("subagent-session-host:composition-dispose", error, "warn", { sessionId: input.childSessionId });
                        }
                        if (errors.length > 0) {
                            throw new AggregateError(errors, "Failed to dispose continuable child configuration.");
                        }
                    };
                },
            });
            handle = created.handle;
            throwIfAborted(input.abortSignal, "materialize continuable subagent");
            return handle;
        }
        catch (error) {
            logLoopCatch("subagent-session-host:create", error, "warn", { sessionId: input.childSessionId });
            if (handle) {
                await handle.dispose("continuable_subagent_host_rollback").catch((cleanupError) => {
                    logLoopCatch("subagent-session-host:handle-rollback", cleanupError, "warn", { sessionId: input.childSessionId });
                    this.options.onCleanupError?.(cleanupError);
                });
            }
            try {
                await composition.dispose();
            }
            catch (cleanupError) {
                logLoopCatch("subagent-session-host:composition-rollback", cleanupError, "warn", { sessionId: input.childSessionId });
                this.options.onCleanupError?.(cleanupError);
            }
            try {
                await storage.dispose();
            }
            catch (cleanupError) {
                logLoopCatch("subagent-session-host:storage-rollback", cleanupError, "warn", { sessionId: input.childSessionId });
                this.options.onCleanupError?.(cleanupError);
            }
            throw error;
        }
    }
    requireBinding(parent) {
        const binding = this.parents.get(parent.sessionId);
        if (!binding || binding.parent !== parent) {
            throw new Error(`Continuable subagent parent is not bound: ${parent.sessionId}`);
        }
        return binding;
    }
}
function validateSeedEntries(entries, childSessionId) {
    for (const entry of entries) {
        if (entry.sessionId !== childSessionId) {
            throw new Error("Continuable subagent seed entry belongs to another session.");
        }
        if (entry.type === "subagent_descriptor") {
            throw new Error("Continuable subagent seed entries must not contain a descriptor.");
        }
    }
}
function throwIfAborted(signal, action) {
    if (!signal?.aborted)
        return;
    throw new Error(`${action} aborted: ${String(signal.reason ?? "aborted")}`);
}
