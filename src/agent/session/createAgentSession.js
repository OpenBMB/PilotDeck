import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../modules/transport/AgentLoopDeploymentProfile.js";
import { AGENT_TRANSCRIPT_PROJECTION_NAMES } from "../../session/projection/AgentTranscriptProjections.js";
import { requireSessionProjectionValue } from "../../session/projection/SessionProjection.js";
import { SessionMetadataStore } from "../../session/metadata/SessionMetadataStore.js";
import { bindNativeSessionTitleProvider } from "../../session/title/SessionTitleGenerator.js";
import { bindPromptSuggestionGenerator } from "../../session/prompt/PromptSuggestionGenerator.js";
import { TurnRunner } from "../turn/TurnRunner.js";
import { TurnInputProcessor } from "../turn/TurnInputProcessor.js";
import { AgentHandle } from "../scope/AgentHandle.js";
import { AgentSession } from "./AgentSession.js";
import { ManualCompactionController } from "./ManualCompactionController.js";
import { AgentSessionRuntimeBundle, } from "./AgentSessionRuntimeBundle.js";
import { readLoopPluginStateHistory } from "../../session/plugins/LoopPluginStateHistory.js";
export function createAgentSession(options) {
    return createAgentSessionWithStorage(options).session;
}
export function createAgentSessionWithStorage(options) {
    return buildAgentSession(options);
}
export async function createAgentSessionWithStorageAsync(options) {
    let rollback;
    try {
        return buildAgentSession(options, (pendingRollback) => {
            rollback = pendingRollback;
        });
    }
    catch (error) {
        logCaughtError("src/agent/session/createAgentSession.ts:95 createAgentSessionWithStorageAsync", error, { sessionId: options.sessionId });
        if (rollback) {
            try {
                await rollback;
            }
            catch (rollbackError) {
                logCaughtError("src/agent/session/createAgentSession.ts:99 createAgentSessionWithStorageAsync", rollbackError, { sessionId: options.sessionId });
                throw new AggregateError([error, rollbackError], "Failed to create and roll back agent session resources.");
            }
        }
        throw error;
    }
}
function buildAgentSession(options, onRollback) {
    let resources;
    let configuredDisposer;
    let disposeSession;
    try {
        const agentLoopFactory = options.agentLoopFactory ?? options.dependencies.agentLoopFactory ?? createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: process.env, cwd: options.config.cwd }));
        const runtimeResources = new AgentSessionRuntimeBundle({ ...options,
            entityObservation: options.entityObservation ?? options.handleObservation, agentLoopFactory }).compose(onRollback);
        resources = runtimeResources;
        const { context, dependencies, eventRecorder, projections, scope, storage, transcript, sidecarModules, sidecarTransportContext } = runtimeResources;
        const restoredEntries = options.restoredEntries ?? [];
        const cut = restoredEntries.filter(entry => entry.sessionId === options.sessionId).at(-1);
        const restoredPlugins = cut?.entryId ? readLoopPluginStateHistory(restoredEntries, options.sessionId, { entryId: cut.entryId, sequence: cut.sequence }) : undefined;
        const pluginState = restoredPlugins?.status === "restored" ? restoredPlugins.snapshot.state : undefined;
        const loop = options.__agentLoopFactory?.({
            config: options.config,
            dependencies,
            seedState: options.seedState,
        }) ?? agentLoopFactory({
            config: options.config,
            auditRecorder: dependencies.auditRecorder,
            sessionStorage: storage,
            contextRuntime: context,
            internalSessionPorts: runtimeResources.internalSessionPorts,
            sidecarModules,
            seedState: options.seedState,
            sidecarTransportContext,
            ...(pluginState === undefined ? {} : { pluginState }),
        });
        disposeSession = () => loop.dispose?.();
        const metadataStore = new SessionMetadataStore({
            transcript,
            sessionId: options.sessionId,
            now: dependencies.now,
        });
        const initialMetadata = options.initialMetadata ?? (projections
            ? requireSessionProjectionValue(projections.snapshot([AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata]), AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata)
            : undefined);
        if (initialMetadata) {
            metadataStore.restoreFromReplay(initialMetadata);
        }
        const runtimeContext = {
            cwd: options.config.cwd,
            transcriptPath: storage?.transcriptPath ?? "",
            collectFileArtifacts: options.collectFileArtifacts ?? true,
        };
        const sessionTitleProvider = options.sessionTitleProvider
            ? bindNativeSessionTitleProvider(options.sessionTitleProvider, runtimeResources.internalSessionPorts.model)
            : undefined;
        const promptSuggestionGenerator = options.promptSuggestionGenerator
            ? bindPromptSuggestionGenerator(options.promptSuggestionGenerator, runtimeResources.internalSessionPorts.model)
            : undefined;
        const turnRunner = new TurnRunner(loop, transcript, new TurnInputProcessor(options.inputProcessor), dependencies.now, dependencies.lifecycle, runtimeContext, {
            metadataStore,
            sessionTitleProvider,
            sessionTitleGenerator: options.sessionTitleGenerator,
            promptSuggestionGenerator,
            autoGenerateSessionTitle: options.config.isSubagent !== true,
            eventRecorder,
        });
        let session;
        const manualCompactionController = new ManualCompactionController({
            sessionId: options.sessionId,
            context,
            recorder: eventRecorder,
            transcript,
            messages: () => session.snapshot().messages,
            now: dependencies.now,
            uuid: dependencies.uuid,
        });
        session = new AgentSession({
            sessionId: options.sessionId,
            turnRunner,
            cwd: runtimeContext.cwd,
            transcriptPath: runtimeContext.transcriptPath,
            uuid: dependencies.uuid,
            initialState: options.initialState,
            replayEvents: options.replayEvents,
            lifecycle: dependencies.lifecycle,
            eventRecorder,
            projections,
            restoredEntries: options.restoredEntries,
            readRecoveryEntries: storage ? () => storage.events.read() : undefined,
            manualCompactionController,
        });
        disposeSession = () => session.dispose();
        const handle = new AgentHandle(session, {
            observation: options.handleObservation,
            uuid: dependencies.uuid,
            onDispose: async () => {
                await disposeAgentSessionLifecycle({
                    disposeSession,
                    configuredDisposer,
                    resources: runtimeResources,
                });
            },
        });
        configuredDisposer = options.__configure?.({
            handle,
            session,
            config: options.config,
            dependencies,
            scope,
            storage,
        }) ?? undefined;
        return { session, handle, storage };
    }
    catch (error) {
        logCaughtError("src/agent/session/createAgentSession.ts:218 buildAgentSession", error, { sessionId: options.sessionId });
        if (resources) {
            const rollback = disposeAgentSessionLifecycle({ disposeSession, configuredDisposer, resources });
            if (onRollback) {
                onRollback(rollback);
            }
            else {
                void rollback.catch((caughtError) => { logCaughtError("src/agent/session/createAgentSession.ts:224 buildAgentSession", caughtError, { sessionId: options.sessionId }); return undefined; });
            }
        }
        throw error;
    }
}
async function disposeAgentSessionLifecycle(input) {
    const errors = [];
    try {
        // Memory retrieval may still be draining after its Context timeout returned.
        await input.resources.memoryModelBinding.dispose();
    }
    catch (error) {
        logCaughtError("createAgentSession.dispose memory calls", error, {});
        errors.push(error);
    }
    try {
        await input.disposeSession?.();
    }
    catch (error) {
        logCaughtError("src/agent/session/createAgentSession.ts:239 disposeAgentSessionLifecycle", error, {});
        errors.push(error);
    }
    try {
        await input.configuredDisposer?.();
    }
    catch (error) {
        logCaughtError("src/agent/session/createAgentSession.ts:244 disposeAgentSessionLifecycle", error, {});
        errors.push(error);
    }
    try {
        await input.resources.dispose();
    }
    catch (error) {
        logCaughtError("src/agent/session/createAgentSession.ts:249 disposeAgentSessionLifecycle", error, {});
        errors.push(error);
    }
    if (errors.length > 0) {
        throw new AggregateError(errors, "Failed to dispose agent session lifecycle.");
    }
}
