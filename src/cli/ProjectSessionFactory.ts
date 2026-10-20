import { logCaughtError } from "../composition/catchLogging.js";
import type { SessionConfigOverride } from "../always-on/runtime/SessionConfigOverrides.js";
import {
  createAgentSessionWithStorageAsync,
  type AgentLoopRuntimeFactory,
  type AgentRuntimeConfig,
  type AgentRuntimeDependencies,
  type AgentSession,
  type CreateAgentSessionOptions,
} from "../agent/index.js";
import type {
  GatewayEvent,
  GatewaySessionSdkConfig,
  GatewaySessionContext,
  InProcessGateway,
} from "../gateway/index.js";
import type { McpRuntimeFactory } from "../mcp/index.js";
import type { AgentRuntimeScope } from "../agent/scope/AgentRuntimeScope.js";
import {
  createAgentProjectSessionStorage,
  resumeAgentSession,
} from "../session/index.js";
import type { PilotDeckMcpServerSpec } from "../mcp/protocol/types.js";
import { SessionMcpRuntimeRegistry } from "../mcp/runtime/SessionMcpRuntimeRegistry.js";
import type { GatewaySessionResourceLeaseBundle } from "./GatewaySessionResourceLeaseBundle.js";
import {
  ProjectSessionRuntimeBundle,
  type ProjectSessionPermissionRuleSet,
  type ProjectSessionRuntime,
  type ProjectSessionRuntimeBundleResult,
} from "./ProjectSessionRuntimeBundle.js";
import type { GatewaySubagentContinuations } from "./GatewaySubagentRuntimeBundle.js";
import type { PilotDeckLoadedPlugin } from "../extension/index.js";
import type { PilotDeckHookEvent } from "../extension/hooks/protocol/events.js";
import type { GatewayUserDialogStore } from "../gateway/user-dialog/GatewayUserDialogStore.js";
import type { ResolvedGatewayOrganizationPolicy } from "./createLocalGateway.js";
import type { CompactionAutomaticTriggerObservation } from "../context/index.js";
import type { SessionExecutionHandle } from "../sandbox/SessionExecutionProvider.js";

/**
 * The session-facing subset of a published project generation.
 *
 * Publication, retirement, and generation leases remain with the registry.
 * This factory only consumes a generation selected by that owner while it
 * builds an Agent session and transfers the completed release callback to the
 * returned AgentHandle.
 */
export type ProjectSessionFactoryRuntime = ProjectSessionRuntime;

export type ProjectSessionFactoryOptions<Runtime extends ProjectSessionFactoryRuntime> = {
  sessionAdmission?(runtime: Runtime): Promise<import('../session/transcript/TranscriptEntry.js').SessionMetadataValue['staffDeckAdmission']>;
  registerSessionExecution?: (sessionKey: string, handle: SessionExecutionHandle) => () => void;
  resolveRuntime(projectKey?: string): Runtime;
  acquireRuntimeLease(runtime: Runtime): () => Promise<void>;
  acquirePermissionRuleSet(input: {
    sessionKey: string;
    permissionRules?: SessionConfigOverride["permissionRules"];
  }): ProjectSessionPermissionRuleSet;
  getSessionOverride(sessionKey: string): SessionConfigOverride | undefined;
  getGateway(): InProcessGateway | undefined;
  getSdkSessionConfig(sessionKey: string, runtime: Runtime): GatewaySessionSdkConfig | undefined;
  getSdkSessionPlugins(sessionKey: string): readonly PilotDeckLoadedPlugin[];
  getSdkOutputStyleContent(sessionKey: string, runtime: Runtime): string | undefined;
  getSdkMcpServers(sessionKey: string): Readonly<Record<string, unknown>>;
  getSdkThinking(sessionKey: string): AgentRuntimeConfig["thinking"] | undefined;
  userDialogStore?: GatewayUserDialogStore;
  registerSdkConfigChangeHandler(
    sessionKey: string,
    handler: (payload: { changedPaths: string[]; changeClasses: string[] }) => void,
  ): () => void;
  registerSessionHookHandler(
    sessionKey: string,
    handler: (event: PilotDeckHookEvent, payload: Record<string, unknown>) => void,
  ): () => void;
  organizationToolPolicy?: { allow: readonly string[]; deny: readonly string[] };
  organizationPolicy?: ResolvedGatewayOrganizationPolicy;
  createStorage(input: {
    runtime: Runtime;
    sessionKey: string;
    now: () => Date;
  }): ReturnType<typeof createAgentProjectSessionStorage>
    | Promise<ReturnType<typeof createAgentProjectSessionStorage>>;
  permissionMode: AgentRuntimeConfig["permissionMode"];
  additionalWorkingDirectories?: string[];
  mcpRuntimeFactory?: McpRuntimeFactory;
  preparePerSessionSpecs(input: {
    runtime: Runtime;
    context: GatewaySessionContext;
    specs: readonly PilotDeckMcpServerSpec[];
    storageRoot?: string;
  }): PilotDeckMcpServerSpec[];
  getAlwaysOnToolNames(): readonly string[];
  permissionTimeoutMs?: number;
  elicitationTimeoutMs?: number;
  pilotHome: string;
  env: Record<string, string | undefined>;
  now: () => Date;
  continuations: GatewaySubagentContinuations;
  agentLoopFactory?: AgentLoopRuntimeFactory;
  testAgentConfigOverrides?: Pick<AgentRuntimeConfig, "maxContextMessages">;
  testAgentLoopFactory?: CreateAgentSessionOptions["__agentLoopFactory"];
  testOnAutomaticCompactionTrigger?: (observation: CompactionAutomaticTriggerObservation) => void;
  shouldCollectFileArtifacts(runtime: Runtime): boolean;
  onDiagnostic?: (message: string, error?: unknown) => void;
};

type PreparedProjectSessionRuntime<Runtime extends ProjectSessionFactoryRuntime> =
  ProjectSessionRuntimeBundleResult & { runtime: Runtime };

/**
 * Per-session application composition for a published project generation.
 *
 * It owns only temporary session resource assembly and rollback. After a
 * successful create/recreate, the AgentHandle owns the returned disposer;
 * the project registry remains the sole owner of generation state.
 */
export class ProjectSessionFactory<Runtime extends ProjectSessionFactoryRuntime> {
  private readonly sessionMcpRuntimes = new SessionMcpRuntimeRegistry();

  constructor(private readonly options: ProjectSessionFactoryOptions<Runtime>) {}

  async dispose(): Promise<void> {
    await this.sessionMcpRuntimes.dispose();
  }

  async createSession(context: GatewaySessionContext) {
    const prepared = await this.prepare(context);
    let storage: Awaited<ReturnType<ProjectSessionFactoryOptions<Runtime>["createStorage"]>> | undefined;
    let storageTransferred = false;
    try {
      storage = await this.options.createStorage({
        runtime: prepared.runtime,
        sessionKey: context.sessionKey,
        now: this.options.now,
      });
      if (this.options.sessionAdmission) {
        const original = await storage.restore();
        // Only new original sessions receive admission facts. Never backfill old histories.
        if (original.entries.length === 0 && original.diagnostics.every(diagnostic => diagnostic.code === 'transcript_missing')) {
          const admission = await this.options.sessionAdmission(prepared.runtime);
          if (admission) await storage.transcript.recordSessionMetadata(context.sessionKey, 'host-admission', { staffDeckAdmission: admission });
        }
      }
      const resumeOptions: Parameters<typeof resumeAgentSession>[0] = {
        sessionId: context.sessionKey,
        config: prepared.agentConfig,
        dependencies: prepared.baseDependencies,
        storage,
        extendDependencies: prepared.extendDependencies,
        ownedToolRegistry: true,
        __configure: this.composeDisposer(prepared, prepared.configureContinuableSubagents),
        sessionTitleProvider: prepared.sessionTitleProvider,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        promptSuggestionGenerator: this.options.getSdkSessionConfig(context.sessionKey, prepared.runtime)?.promptSuggestions === true
          ? prepared.promptSuggestionGenerator
          : undefined,
        inputProcessor: prepared.inputProcessor,
        collectFileArtifacts: this.options.shouldCollectFileArtifacts(prepared.runtime),
        agentLoopFactory: this.options.agentLoopFactory,
        __agentLoopFactory: this.options.testAgentLoopFactory,
      };
      storageTransferred = true;
      const resumed = await resumeAgentSession(resumeOptions);
      return resumed.handle;
    } catch (error) {
      logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.createSession:164", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
      const failures = [error];
      if (!storageTransferred) {
        try {
          await storage?.dispose();
        } catch (cleanupError) {
          logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.createSession:169", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
          failures.push(cleanupError);
        }
      }
      try {
        await this.releasePreparedResources(prepared);
      } catch (cleanupError) {
        logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.createSession:175", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
        failures.push(cleanupError);
      }
      if (failures.length > 1) {
        throw new AggregateError(failures, `Failed to create and roll back agent session ${context.sessionKey}.`, { cause: error });
      }
      throw error;
    }
  }

  async recreateSession(context: GatewaySessionContext, previousSession: AgentSession, releasePrevious?: () => Promise<void>) {
    let prepared: PreparedProjectSessionRuntime<Runtime> | undefined;
    let storage: Awaited<ReturnType<ProjectSessionFactoryOptions<Runtime>["createStorage"]>> | undefined;
    try {
      const previous = previousSession.snapshotForRuntimeReload();
      if (!releasePrevious) throw new Error("Session runtime reload requires the previous Handle release callback.");
      await releasePrevious();
      prepared = await this.prepare(context);
      storage = await this.options.createStorage({
        runtime: prepared.runtime,
        sessionKey: context.sessionKey,
        now: this.options.now,
      });
      const readResult = await storage.restore();
      const extensionDependencies = await prepared.extendDependencies(storage, readResult.entries);
      const { handle } = await createAgentSessionWithStorageAsync({
        sessionId: context.sessionKey,
        config: prepared.agentConfig,
        dependencies: mergeSessionDependencies(prepared.baseDependencies, extensionDependencies),
        storage,
        transcript: storage.transcript,
        initialState: previous.state,
        seedState: previous.fileState,
        restoredEntries: readResult.entries,
        ownedToolRegistry: true,
        __configure: this.composeDisposer(prepared, prepared.configureContinuableSubagents),
        sessionTitleProvider: prepared.sessionTitleProvider,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        promptSuggestionGenerator: this.options.getSdkSessionConfig(context.sessionKey, prepared.runtime)?.promptSuggestions === true
          ? prepared.promptSuggestionGenerator
          : undefined,
        inputProcessor: prepared.inputProcessor,
        collectFileArtifacts: this.options.shouldCollectFileArtifacts(prepared.runtime),
        agentLoopFactory: this.options.agentLoopFactory,
        __agentLoopFactory: this.options.testAgentLoopFactory,
      });
      return handle;
    } catch (error) {
      logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.recreateSession:221", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
      const failures: unknown[] = [error];
      try {
        if (prepared) await this.releasePreparedResources(prepared);
      } catch (cleanupError) {
        logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.recreateSession:225", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
        failures.push(cleanupError);
      }
      try {
        await storage?.dispose();
      } catch (rollbackError) {
        logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.recreateSession:230", rollbackError, () => rollbackError instanceof Error && (rollbackError.name === "AbortError" || rollbackError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
        failures.push(rollbackError);
      }
      if (failures.length > 1) {
        throw new AggregateError(
          failures,
          `Failed to recreate and roll back agent session ${context.sessionKey}.`,
          { cause: error },
        );
      }
      throw error;
    }
  }

  private async prepare(
    context: GatewaySessionContext,
  ): Promise<PreparedProjectSessionRuntime<Runtime>> {
    const runtime = this.options.resolveRuntime(context.projectKey);
    const override = this.options.getSessionOverride(context.sessionKey);
    const gateway = this.options.getGateway();
    const gatewayInteraction = gateway
      ? {
          permissionBus: gateway.getPermissionBus(),
          elicitationBus: gateway.getElicitationBus(),
          userDialogBus: gateway.getUserDialogBus(),
          interactionReconnect: gateway.getInteractionReconnectPort(),
          emit: (event: GatewayEvent) => gateway.emitForSession(context.sessionKey, event),
          registerAsyncHook: (input: {
            hookName: string;
            hookEvent: string;
            invocationId: string;
            timeoutMs?: number;
            includeHookEvents: boolean;
          }) => gateway.registerAsyncHook({
            sessionKey: context.sessionKey,
            ...input,
          }),
          registerConfigChangeHandler: (handler: (
            payload: { changedPaths: string[]; changeClasses: string[] },
          ) => void) =>
            this.options.registerSdkConfigChangeHandler(context.sessionKey, handler),
          registerSessionHookHandler: (handler: (
            event: PilotDeckHookEvent,
            payload: Record<string, unknown>,
          ) => void) => this.options.registerSessionHookHandler(context.sessionKey, handler),
        }
      : undefined;
    const prepared = await new ProjectSessionRuntimeBundle({
      context,
      runtime,
      sdkSessionConfig: this.options.getSdkSessionConfig(context.sessionKey, runtime),
      sdkSessionPlugins: this.options.getSdkSessionPlugins(context.sessionKey),
      sdkOutputStyleContent: this.options.getSdkOutputStyleContent(context.sessionKey, runtime),
      sdkMcpServers: this.options.getSdkMcpServers(context.sessionKey),
      sdkThinking: this.options.getSdkThinking(context.sessionKey),
      userDialogStore: this.options.userDialogStore,
      organizationToolPolicy: this.options.organizationToolPolicy,
      organizationPolicy: this.options.organizationPolicy,
      acquireRuntimeLease: () => this.options.acquireRuntimeLease(runtime),
      acquirePermissionRuleSet: () => this.options.acquirePermissionRuleSet({
        sessionKey: context.sessionKey,
        permissionRules: override?.permissionRules,
      }),
      sessionOverride: override,
      interaction: {
        profile: runtime.profile.interaction,
        canPrompt: override?.canPrompt ?? runtime.profile.interaction.canPrompt,
      },
      permissionMode: this.options.permissionMode,
      additionalWorkingDirectories: this.options.additionalWorkingDirectories,
      gateway: gatewayInteraction,
      sessionMcpRuntimes: this.sessionMcpRuntimes,
      mcpRuntimeFactory: this.options.mcpRuntimeFactory,
      preparePerSessionSpecs: (specs, sessionContext) => this.options.preparePerSessionSpecs({
        runtime,
        context,
        specs,
        storageRoot: sessionContext?.storageRoot,
      }),
      alwaysOnToolNames: this.options.getAlwaysOnToolNames(),
      permissionTimeoutMs: this.options.permissionTimeoutMs,
      elicitationTimeoutMs: this.options.elicitationTimeoutMs,
      pilotHome: this.options.pilotHome,
      env: this.options.env,
      now: this.options.now,
      continuations: this.options.continuations,
      agentLoopFactory: this.options.agentLoopFactory,
      testAgentConfigOverrides: this.options.testAgentConfigOverrides,
      testAgentLoopFactory: this.options.testAgentLoopFactory,
      testOnAutomaticCompactionTrigger: this.options.testOnAutomaticCompactionTrigger,
      collectFileArtifacts: this.options.shouldCollectFileArtifacts(runtime),
      onDiagnostic: this.options.onDiagnostic,
    }).compose();
    if (prepared.sessionExecution && this.options.registerSessionExecution) {
      try {
        const unregister = this.options.registerSessionExecution(context.sessionKey, prepared.sessionExecution);
        prepared.resources.add("session execution lookup", async () => { unregister(); });
      } catch (error) { logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.prepare:327", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey })); await prepared.resources.release(); throw error; }
    }
    return { runtime, ...prepared };
  }

  private composeDisposer(
    prepared: PreparedProjectSessionRuntime<Runtime>,
    configure: NonNullable<CreateAgentSessionOptions["__configure"]>,
  ): NonNullable<CreateAgentSessionOptions["__configure"]> {
    return (input) => {
      const configured = configure(input);
      let released = false;
      return async () => {
        try {
          await configured?.();
        } finally {
          if (!released) {
            released = true;
            await this.releasePreparedResources(prepared);
          }
        }
      };
    };
  }

  private async releasePreparedResources(
    prepared: Pick<PreparedProjectSessionRuntime<Runtime>, "resources">,
  ): Promise<void> {
    await prepared.resources.release();
  }
}

function mergeSessionDependencies(
  base: CreateAgentSessionOptions["dependencies"],
  extension: Partial<
    Pick<
      AgentRuntimeDependencies,
      "context" | "promptContributions" | "fileHistory" | "fileUpdateNotifier" | "subagentTranscript" | "elicitation" | "userDialog" | "eventEmitter" | "drainEvents" | "planFileManager" | "planTodoManager" | "goalManager"
      | "ownedElicitation" | "interactionReconnect" | "subagentComposition" | "compactionModelBinding" | "memoryModelBinding"
    >
  >,
): CreateAgentSessionOptions["dependencies"] {
  return {
    ...base,
    ...(extension.context ? { context: extension.context } : {}),
    ...(extension.compactionModelBinding ? { compactionModelBinding: extension.compactionModelBinding } : {}),
    ...(extension.memoryModelBinding ? { memoryModelBinding: extension.memoryModelBinding } : {}),
    ...(extension.promptContributions ? { promptContributions: extension.promptContributions } : {}),
    ...(extension.fileHistory ? { fileHistory: extension.fileHistory } : {}),
    ...(extension.fileUpdateNotifier ? { fileUpdateNotifier: extension.fileUpdateNotifier } : {}),
    ...(extension.subagentTranscript ? { subagentTranscript: extension.subagentTranscript } : {}),
    ...(extension.elicitation ? { elicitation: extension.elicitation } : {}),
    ...(extension.userDialog ? { userDialog: extension.userDialog } : {}),
    ...(extension.ownedElicitation !== undefined ? { ownedElicitation: extension.ownedElicitation } : {}),
    ...(extension.interactionReconnect ? { interactionReconnect: extension.interactionReconnect } : {}),
    ...(extension.subagentComposition ? { subagentComposition: extension.subagentComposition } : {}),
    ...(extension.eventEmitter ? { eventEmitter: extension.eventEmitter } : {}),
    ...(extension.drainEvents ? { drainEvents: extension.drainEvents } : {}),
    ...(extension.planFileManager ? { planFileManager: extension.planFileManager } : {}),
    ...(extension.planTodoManager ? { planTodoManager: extension.planTodoManager } : {}),
    ...(extension.goalManager ? { goalManager: extension.goalManager } : {}),
  };
}
