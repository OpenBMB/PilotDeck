import { logCaughtError } from "../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "./ModuleAssemblyAssociation.js";
import type { SessionConfigOverride } from "../always-on/runtime/SessionConfigOverrides.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../agent/modules/transport/AgentLoopDeploymentProfile.js";
import { withLoopPlugin } from "../agent/loop/plugins/config.js";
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
  initializeAgentProjectSessionScope,
  resumeAgentSession,
} from "../session/index.js";
import type { PilotDeckMcpServerSpec } from "../mcp/protocol/types.js";
import { SessionMcpRuntimeRegistry } from "../mcp/runtime/SessionMcpRuntimeRegistry.js";
import { validateAgentProjectSessionRecovery } from "../session/storage/ProjectSessionStorage.js";
import type { GatewaySessionResourceLeaseBundle } from "./GatewaySessionResourceLeaseBundle.js";
import {
  ProjectSessionRuntimeBundle,
  type ProjectSessionPermissionRuleSet,
  type ProjectSessionRuntime,
  type ProjectSessionRuntimeBundleResult,
  type ExtensionBindingRelease,
} from "./ProjectSessionRuntimeBundle.js";
import type { GatewaySubagentContinuations } from "./GatewaySubagentRuntimeBundle.js";
import type { PilotDeckLoadedPlugin } from "../extension/index.js";
import type { PilotDeckHookEvent } from "../extension/hooks/protocol/events.js";
import type { GatewayUserDialogStore } from "../gateway/user-dialog/GatewayUserDialogStore.js";
import type { ResolvedGatewayOrganizationPolicy } from "./createLocalGateway.js";
import type { CompactionAutomaticTriggerObservation } from "../context/index.js";
import type { SessionExecutionHandle } from "../sandbox/SessionExecutionProvider.js";
import type { SessionMcpRuntimeBundleOptions } from "./SessionMcpRuntimeBundle.js";
import type { AgentHandle } from "../agent/scope/AgentHandle.js";
import type { A2AFiniteOutcome } from "../agent/sub/SubagentProvider.js";
import type { OneShotSubagentPort } from "../agent/sub/OneShotSubagentPort.js";
import type { AgentTranscriptWriter } from "../session/transcript/TranscriptWriter.js";
import type { A2AObservationSource, A2ATerminalConsumer } from "../session/events/A2AObservation.js";
import { A2AClientAdapter, type FrozenBinding, type LocalRelease } from "../adapters/a2a/A2AClientAdapter.js";
import { executeSessionA2AOperation, verifySessionA2AActivation, type A2AHostGeneration, type SessionA2AOperation,
  type SessionA2AOperationOutcome } from "./SessionA2AOperation.js";

export type SessionA2AHostPort = Readonly<{
  execute(operation: SessionA2AOperation): Promise<SessionA2AOperationOutcome>;
  recover(input: Readonly<{
    consumer: A2ATerminalConsumer; source: A2AObservationSource; localRelease: LocalRelease;
    /** Original saved binding for cold reads; never changes the live host binding. */
    binding?: FrozenBinding;
  }>): Promise<A2AFiniteOutcome>;
}>;
export type ProjectSessionHandle = AgentHandle & Readonly<{ a2a?: SessionA2AHostPort }>;
type SessionA2AHost = {
  port: SessionA2AHostPort; verifyActivation(): Promise<void>; activate(): void; stop(reason?: string): void; drain(): Promise<void>;
};
type SessionA2AAssembly = { host?: SessionA2AHost; error?: unknown; failed?: boolean };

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
  handleObservationForSession?(context: GatewaySessionContext, runtime: Runtime): import("../agent/runtime/observation/RuntimeObservation.js").RuntimeObservation | undefined;
  registerServerTaskFacts?(sessionKey: string,
    storage: Pick<import("../session/storage/ProjectSessionStorage.js").AgentProjectSessionStorage, "persistence" | "transcript">,
    handle: AgentHandle): () => void | Promise<void>;
  getSessionLoadRequirement?(sessionKey: string): import("../session/storage/ProjectSessionStorage.js").ProjectSessionLoadScope | undefined;
  sessionAdmission?(runtime: Runtime): Promise<import('../session/transcript/TranscriptEntry.js').SessionMetadataValue['staffDeckAdmission'] | import('../session/transcript/TranscriptEntry.js').SessionMetadataValue['pilotDeckAdmission']>;
  registerSessionExecution?: (sessionKey: string, handle: SessionExecutionHandle) => () => void;
  resolveRuntime(projectKey?: string): Runtime | Promise<Runtime>;
  getProjectModuleAssemblySnapshot?(runtime: Runtime): ModuleAssemblyAssociation;
  acquireRuntimeLease(runtime: Runtime): () => Promise<void>;
  acquirePermissionRuleSet(input: {
    sessionKey: string;
    permissionRules?: SessionConfigOverride["permissionRules"];
  }): ProjectSessionPermissionRuleSet;
  getSessionOverride(sessionKey: string): SessionConfigOverride | undefined;
  getGateway(): InProcessGateway | undefined;
  getSdkSessionConfig(sessionKey: string, runtime: Runtime): GatewaySessionSdkConfig | undefined;
  getSdkSessionPlugins(sessionKey: string): readonly PilotDeckLoadedPlugin[];
  retainExtensionBinding?(context: GatewaySessionContext, runtime: Runtime,
    snapshot: import("../extension/index.js").PluginSessionContributionSnapshot): ExtensionBindingRelease;
  getSdkOutputStyleContent(sessionKey: string, runtime: Runtime): string | undefined;
  getSdkMcpServers(sessionKey: string): Readonly<Record<string, unknown>>;
  getSessionMcpPreparation?(sessionKey: string): SessionMcpRuntimeBundleOptions["strictPreparation"];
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
    observation?: import("../agent/runtime/observation/RuntimeObservation.js").RuntimeObservation;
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
  /** @internal Test-only observation of the exact published session assembly inventory. */
  __testObserveModuleAssemblyRecords?: (records: readonly import("../composition/moduleAssembly.js").ModuleAssemblyRecord[]) => void;
  /** @internal Test-only capture of the original selected record before inventory publication. */
  __testObserveSelectedModuleAssemblyRecord?: (record: import("../composition/moduleAssembly.js").ModuleAssemblyRecord) => void;
  /** @internal Test-only notification that an unpublished session registry was disposed. */
  __testOnSessionToolRegistryDispose?: () => void;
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
  private readonly assemblies = new Map<ProjectSessionRuntimeBundle, {
    runtime: Runtime; handle?: AgentHandle; storage?: object; projectSnapshot?: ModuleAssemblyAssociation;
    ownership: WeakMap<object, NonNullable<ModuleAssemblyAssociation["ownership"]>[number]>;
  }>();
  private readonly preparedBundles = new WeakMap<object, ProjectSessionRuntimeBundle>();

  constructor(private readonly options: ProjectSessionFactoryOptions<Runtime>) {}

  getRetainedProjectModuleAssemblySnapshots(): readonly ModuleAssemblyAssociation[] {
    const snapshots: ModuleAssemblyAssociation[] = [];
    for (const [bundle, entry] of this.assemblies) {
      if (entry.handle?.state === "disposed") { this.assemblies.delete(bundle); continue; }
      const current = this.options.getProjectModuleAssemblySnapshot?.(entry.runtime);
      if (current?.records.length) entry.projectSnapshot = current;
      if (entry.projectSnapshot) snapshots.push(entry.projectSnapshot);
    }
    return snapshots;
  }

  getModuleAssemblySnapshots(external: ModuleAssemblyAssociation = { records: [], bindings: [] }): readonly { runtime: Runtime; snapshot: ModuleAssemblyAssociation }[] {
    const snapshots: { runtime: Runtime; snapshot: ModuleAssemblyAssociation }[] = [];
    for (const [bundle, entry] of this.assemblies) {
      if (entry.handle?.state === "disposed") { this.assemblies.delete(bundle); continue; }
      const base = bundle.getModuleAssemblySnapshot(external.records);
      if (base.records.length === 0) { this.assemblies.delete(bundle); continue; }
      const owner = base.bindings.find(binding => binding.value === bundle)!.record;
      const sources = [entry.storage, entry.handle].flatMap(value => {
        const snapshot = value && readModuleAssemblyAssociation(value);
        return snapshot ? [snapshot] : [];
      });
      const selected = combineModuleAssemblyAssociations([base, ...sources]);
      const ownership = selected.records.filter(record => record !== owner && !external.records.includes(record)
        && !selected.ownership?.some(relation => relation.member === record)).map(member => {
        let relation = entry.ownership.get(member);
        if (!relation) { relation = Object.freeze({ owner, member }); entry.ownership.set(member, relation); }
        return relation;
      });
      snapshots.push({ runtime: entry.runtime, snapshot: combineModuleAssemblyAssociations([selected, { records: [], bindings: [], ownership }]) });
    }
    return snapshots;
  }

  private retainSelected(prepared: PreparedProjectSessionRuntime<Runtime>, values: { storage?: object; handle?: AgentHandle }): void {
    const bundle = this.preparedBundles.get(prepared)!;
    Object.assign(this.assemblies.get(bundle)!, values);
    this.getModuleAssemblySnapshots();
  }

  private retireRolledBack(prepared: PreparedProjectSessionRuntime<Runtime>): void {
    const bundle = this.preparedBundles.get(prepared);
    if (bundle) this.assemblies.delete(bundle);
  }

  async dispose(): Promise<void> {
    await this.sessionMcpRuntimes.dispose();
  }

  async createSession(context: GatewaySessionContext, options?: { requireExisting?: boolean }): Promise<ProjectSessionHandle> {
    const prepared = await this.prepare(context);
    const a2a: SessionA2AAssembly = {};
    let createdHandle: AgentHandle | undefined;
    let storage: Awaited<ReturnType<ProjectSessionFactoryOptions<Runtime>["createStorage"]>> | undefined;
    let storageTransferred = false;
    try {
      storage = await this.options.createStorage({
        observation: this.options.handleObservationForSession?.(context, prepared.runtime),
        runtime: prepared.runtime,
        sessionKey: context.sessionKey,
        now: this.options.now,
      });
      this.retainSelected(prepared, { storage });
      const requireExisting = this.options.getSessionLoadRequirement?.(context.sessionKey)
        ?? (options?.requireExisting ? { sessionId: context.sessionKey, projectRoot: prepared.runtime.projectRoot,
          workspaceCwd: this.options.getSessionOverride(context.sessionKey)?.cwd ?? prepared.runtime.projectRoot } : undefined);
      if (!requireExisting) {
        if (await initializeAgentProjectSessionScope(storage, { sessionId: context.sessionKey, projectRoot: prepared.runtime.projectRoot,
          workspaceCwd: this.options.getSessionOverride(context.sessionKey)?.cwd ?? prepared.runtime.projectRoot })) {
          const admission = await this.options.sessionAdmission?.(prepared.runtime);
          if (admission) await storage.transcript.recordSessionMetadata(context.sessionKey, 'host-admission',
            'hostAdapter' in admission ? { pilotDeckAdmission: admission } : { staffDeckAdmission: admission });
        }
      }
      const resumeOptions: Parameters<typeof resumeAgentSession>[0] = {
        sessionId: context.sessionKey,
        handleObservation: this.options.handleObservationForSession?.(context, prepared.runtime),
        config: prepared.agentConfig,
        dependencies: prepared.baseDependencies,
        storage,
        ...(requireExisting ? { requireExisting } : {}),
        extendDependencies: prepared.extendDependencies,
        ownedToolRegistry: true,
        __configure: this.composeDisposer(prepared, prepared.configureContinuableSubagents, a2a),
        sessionTitleProvider: prepared.sessionTitleProvider,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        promptSuggestionGenerator: this.options.getSdkSessionConfig(context.sessionKey, prepared.runtime)?.promptSuggestions === true
          ? prepared.promptSuggestionGenerator
          : undefined,
        inputProcessor: prepared.inputProcessor,
        collectFileArtifacts: this.options.shouldCollectFileArtifacts(prepared.runtime),
        agentLoopFactory: this.sessionLoopFactory(context, prepared),
        __agentLoopFactory: this.options.testAgentLoopFactory,
      };
      storageTransferred = true;
      const resumed = await resumeAgentSession(resumeOptions);
      createdHandle = resumed.handle;
      this.retainSelected(prepared, { handle: createdHandle });
      if (!a2a.failed) await a2a.host?.verifyActivation();
      prepared.markExtensionActive?.();
      return this.publishA2A(createdHandle, a2a);
    } catch (error) {
      logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.createSession:164", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
      const failures = [error];
      if (createdHandle) {
        try { await createdHandle.dispose("a2a_session_publication_failed"); }
        catch (cleanupError) {
          logCaughtError("a2a.host.create.publication_cleanup", cleanupError, "warn", () => ({ sessionId: context.sessionKey }));
          failures.push(cleanupError);
        }
      }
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
      if (!(error instanceof AggregateError)) this.retireRolledBack(prepared);
      throw error;
    }
  }

  async recreateSession(context: GatewaySessionContext, previousSession: AgentSession, releasePrevious?: () => Promise<void>): Promise<ProjectSessionHandle> {
    const a2a: SessionA2AAssembly = {};
    let createdHandle: AgentHandle | undefined;
    let prepared: PreparedProjectSessionRuntime<Runtime> | undefined;
    let storage: Awaited<ReturnType<ProjectSessionFactoryOptions<Runtime>["createStorage"]>> | undefined;
    try {
      const previous = previousSession.snapshotForRuntimeReload();
      if (!releasePrevious) throw new Error("Session runtime reload requires the previous Handle release callback.");
      await releasePrevious();
      prepared = await this.prepare(context);
      storage = await this.options.createStorage({
        observation: this.options.handleObservationForSession?.(context, prepared.runtime),
        runtime: prepared.runtime,
        sessionKey: context.sessionKey,
        now: this.options.now,
      });
      this.retainSelected(prepared, { storage });
      const readResult = await storage.restore();
      const admission = validateAgentProjectSessionRecovery(readResult, storage.transcript, context.sessionKey);
      if (!admission.canContinue) {
        throw Object.assign(new Error("Session history contains unresolved execution; continuation requires explicit resolution."),
          { code: "session_execution_unresolved", unresolved: admission.unresolved });
      }
      const extensionDependencies = await prepared.extendDependencies(storage, readResult.entries);
      const { handle } = await createAgentSessionWithStorageAsync({
        sessionId: context.sessionKey,
        handleObservation: this.options.handleObservationForSession?.(context, prepared.runtime),
        config: prepared.agentConfig,
        dependencies: mergeSessionDependencies(prepared.baseDependencies, extensionDependencies),
        storage,
        transcript: storage.transcript,
        initialState: previous.state,
        seedState: previous.fileState,
        restoredEntries: readResult.entries,
        ownedToolRegistry: true,
        __configure: this.composeDisposer(prepared, prepared.configureContinuableSubagents, a2a),
        sessionTitleProvider: prepared.sessionTitleProvider,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        promptSuggestionGenerator: this.options.getSdkSessionConfig(context.sessionKey, prepared.runtime)?.promptSuggestions === true
          ? prepared.promptSuggestionGenerator
          : undefined,
        inputProcessor: prepared.inputProcessor,
        collectFileArtifacts: this.options.shouldCollectFileArtifacts(prepared.runtime),
        agentLoopFactory: this.sessionLoopFactory(context, prepared),
        __agentLoopFactory: this.options.testAgentLoopFactory,
      });
      createdHandle = handle;
      this.retainSelected(prepared, { handle });
      if (!a2a.failed) await a2a.host?.verifyActivation();
      prepared.markExtensionActive?.();
      return this.publishA2A(handle, a2a);
    } catch (error) {
      logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.recreateSession:221", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
      const failures: unknown[] = [error];
      if (createdHandle) {
        try { await createdHandle.dispose("a2a_session_publication_failed"); }
        catch (cleanupError) {
          logCaughtError("a2a.host.recreate.publication_cleanup", cleanupError, "warn", () => ({ sessionId: context.sessionKey }));
          failures.push(cleanupError);
        }
      }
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
      if (prepared && !(error instanceof AggregateError)) this.retireRolledBack(prepared);
      throw error;
    }
  }

  private sessionLoopFactory(context: GatewaySessionContext, prepared: PreparedProjectSessionRuntime<Runtime>): AgentLoopRuntimeFactory | undefined {
    if (context.channelKey !== "sop-v4") return this.options.agentLoopFactory;
    const factory = this.options.agentLoopFactory ?? prepared.baseDependencies.agentLoopFactory
      ?? createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: this.options.env, cwd: prepared.agentConfig.cwd }));
    return input => {
      const { staffDeckSop: _sop, ...base } = input.config;
      return factory({ ...input, config: { ...base, stopOnStructuredOutput: true,
        agentLoop: withLoopPlugin(base.agentLoop, "pilotdeck.structured-output") } });
    };
  }

  private async prepare(
    context: GatewaySessionContext,
  ): Promise<PreparedProjectSessionRuntime<Runtime>> {
    const runtime = await this.options.resolveRuntime(context.projectKey);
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
    const bundle = new ProjectSessionRuntimeBundle({
      entityObservation: this.options.handleObservationForSession?.(context, runtime),
      context,
      runtime,
      sdkSessionConfig: this.options.getSdkSessionConfig(context.sessionKey, runtime),
      sdkSessionPlugins: this.options.getSdkSessionPlugins(context.sessionKey),
      retainExtensionBinding: snapshot => this.options.retainExtensionBinding?.(context, runtime, snapshot) ?? (async () => {}),
      sdkOutputStyleContent: this.options.getSdkOutputStyleContent(context.sessionKey, runtime),
      sdkMcpServers: this.options.getSdkMcpServers(context.sessionKey),
      strictMcpPreparation: this.options.getSessionMcpPreparation?.(context.sessionKey),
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
      __testObserveModuleAssemblyRecords: this.options.__testObserveModuleAssemblyRecords,
      __testObserveSelectedModuleAssemblyRecord: this.options.__testObserveSelectedModuleAssemblyRecord,
      __testOnSessionToolRegistryDispose: this.options.__testOnSessionToolRegistryDispose,
    });
    this.assemblies.set(bundle, { runtime, ownership: new WeakMap(),
      projectSnapshot: this.options.getProjectModuleAssemblySnapshot?.(runtime) });
    const prepared = await bundle.compose();
    if (context.channelKey === "sop-v4" && prepared.baseDependencies.router) {
      const router = prepared.baseDependencies.router;
      prepared.baseDependencies = { ...prepared.baseDependencies, router: {
        ...router,
        execute: (decision, request, execution) => router.execute(decision, request, { ...execution,
          fallbackModels: [], managedModelPolicy: { allow: [`${decision.provider}/${decision.model}`], deny: [] },
        }),
      } };
    }
    const result = { runtime, ...prepared };
    this.preparedBundles.set(result, bundle);
    if (prepared.sessionExecution && this.options.registerSessionExecution) {
      try {
        const unregister = this.options.registerSessionExecution(context.sessionKey, prepared.sessionExecution);
        prepared.resources.add("session execution lookup", async () => { unregister(); });
      } catch (error) {
        logCaughtError("cli/ProjectSessionFactory.ProjectSessionFactory.prepare:327", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
        await prepared.resources.release();
        this.retireRolledBack(result);
        throw error;
      }
    }
    return result;
  }

  private composeDisposer(
    prepared: PreparedProjectSessionRuntime<Runtime>,
    configure: NonNullable<CreateAgentSessionOptions["__configure"]>,
    assembly: SessionA2AAssembly,
  ): NonNullable<CreateAgentSessionOptions["__configure"]> {
    return (input) => {
      // Scope effects can still consume the selected world after fetch returns headers.
      prepared.resources.add("Agent scope drain", () => input.scope.dispose());
      const configured = configure(input);
      let removeListener: (() => void) | undefined;
      let unregisterFacts: (() => void | Promise<void>) | undefined;
      let removeFactsListener: (() => void) | undefined;
      let factsDrain: Promise<void> | undefined;
      const releaseFacts = () => {
        if (factsDrain) return factsDrain;
        const unregister = unregisterFacts; unregisterFacts = undefined;
        try { factsDrain = Promise.resolve(unregister?.()); }
        catch (error) { factsDrain = Promise.reject(error); }
        return factsDrain;
      };
      try {
        if (this.options.registerServerTaskFacts) {
          if (!input.storage || input.handle.state !== "active") throw new Error("Server task facts require an active original session writer");
          unregisterFacts = this.options.registerServerTaskFacts(input.handle.sessionId, input.storage, input.handle);
          removeFactsListener = input.handle.addDisposeStartListener(() => releaseFacts());
        }
        if (prepared.runtime.a2a) {
          const port = input.dependencies.oneShotSubagentPort;
          if (!input.storage || !port || input.handle.state !== "active") throw new Error("A2A session is not ready for host assembly");
          const host = createSessionA2AHost({ generation: prepared.runtime.a2a, projectKey: prepared.runtime.projectRoot,
            sessionId: input.handle.sessionId, writer: input.storage.transcript,
            finite: { consumeA2AObservation: value => port.consumeA2AObservation(value) },
            isActive: () => input.handle.state === "active" });
          assembly.host = host;
          removeListener = input.handle.addDisposeStartListener(reason => {
            host.stop(reason);
            input.handle.abort(reason);
            return host.drain();
          });
        }
      } catch (error) {
        logCaughtError("a2a.host.assembly", error, "warn", () => ({ sessionId: input.handle.sessionId }));
        // Return the original disposer to the Handle even when unpublished assembly fails.
        assembly.failed = true; assembly.error = error;
        assembly.host?.stop("a2a_assembly_failed");
      }
      let released = false;
      return async () => {
        prepared.markExtensionReleasing?.();
        const errors: unknown[] = [];
        try {
          try { await releaseFacts(); } catch (error) { errors.push(error); }
          assembly.host?.stop("session_closed");
          try { await assembly.host?.drain(); } catch (error) {
            logCaughtError("a2a.host.configured.drain", error, "warn", () => ({ sessionId: input.handle.sessionId }));
            errors.push(error);
          }
          try { await configured?.(); } catch (error) {
            logCaughtError("a2a.host.configured.release", error, "warn", () => ({ sessionId: input.handle.sessionId }));
            errors.push(error);
          }
        } finally {
          removeListener?.();
          removeFactsListener?.();
          if (!released) {
            released = true;
            try { await this.releasePreparedResources(prepared); } catch (error) {
              logCaughtError("a2a.host.prepared.release", error, "warn", () => ({ sessionId: input.handle.sessionId }));
              errors.push(error);
            }
          }
        }
        if (errors.length === 1) throw errors[0];
        if (errors.length) throw new AggregateError(errors, "Failed to release project session resources");
      };
    };
  }

  private publishA2A(handle: AgentHandle, assembly: SessionA2AAssembly): ProjectSessionHandle {
    if (assembly.failed) throw assembly.error;
    if (assembly.host) {
      if (handle.state !== "active") throw new Error("Cannot publish A2A on a closing session");
      Object.defineProperty(handle, "a2a", { value: assembly.host.port, enumerable: false, writable: false, configurable: false });
      assembly.host.activate();
    }
    return handle;
  }

  private async releasePreparedResources(
    prepared: Pick<PreparedProjectSessionRuntime<Runtime>, "resources" | "markExtensionReleasing">,
  ): Promise<void> {
    prepared.markExtensionReleasing?.();
    await prepared.resources.release();
  }
}

const A2A_ACTIVATION_TIMEOUT_MS = 30_000;

function createSessionA2AHost(input: {
  generation: A2AHostGeneration; projectKey: string; sessionId: string; writer: AgentTranscriptWriter;
  finite: Pick<OneShotSubagentPort, "consumeA2AObservation">; isActive(): boolean;
}): SessionA2AHost {
  const generation = structuredClone(input.generation);
  const selection = generation.selection;
  const binding: FrozenBinding = Object.freeze({ bindingId: JSON.stringify([selection.bindingId, generation.generationId]),
    generation: generation.generation, projectKey: input.projectKey, sessionId: input.sessionId,
    endpoint: selection.endpoint, cardUrl: selection.cardUrl,
    protocolVersion: selection.protocolVersion, protocolBinding: selection.protocolBinding });
  type Active = { controller: AbortController; client?: A2AClientAdapter; task: Promise<unknown>; disposal?: Promise<void>;
    signal?: AbortSignal; correlation: Readonly<Record<string, string>>; logged: Set<unknown> };
  const active = new Set<Active>();
  let state: "staged" | "active" | "stopped" = "staged";
  let draining: Promise<void> | undefined;
  let activation: Promise<void> | undefined;
  let verified = false;
  const admit = (consumer: A2ATerminalConsumer): void => {
    if (state !== "active" || !input.isActive()) throw new Error("A2A host is not accepting operations");
    if (active.size >= 8) throw new Error("A2A host operation capacity reached");
    const fields = ["kind", "sessionId", "turnId", "subagentId", "subagentSessionId", "definitionId"];
    if (!consumer || Object.keys(consumer).length !== fields.length || Object.keys(consumer).some(key => !fields.includes(key))
      || consumer.kind !== "one-shot-subagent" || consumer.sessionId !== input.sessionId
      || ![consumer.sessionId, consumer.turnId, consumer.subagentId, consumer.subagentSessionId, consumer.definitionId]
        .every(value => typeof value === "string" && value.trim())) throw new Error("Invalid A2A host consumer");
  };
  const disposeClient = (entry: Active): Promise<void> => entry.disposal ??= entry.client?.dispose() ?? Promise.resolve();
  const report = (entry: Active, operation: string, error: unknown, cleanup = false): void => {
    if (entry.logged.has(error)) return;
    entry.logged.add(error);
    logCaughtError(operation, error, () => !cleanup && entry.signal?.aborted && Object.is(error, entry.signal.reason) ? "debug" : "warn",
      () => entry.correlation);
  };
  const track = <Result>(entry: Active, work: () => Promise<Result>): Promise<Result> => {
    // Publish the entire operation before any prepare/read can suspend.
    const task = Promise.resolve().then(work).then(async result => {
      await disposeClient(entry); return result;
    }, async error => {
      report(entry, "a2a.host.operation", error);
      try { await disposeClient(entry); }
      catch (cleanupError) {
        report(entry, "a2a.host.operation.io_release", cleanupError, true);
        const failure = new AggregateError([error, cleanupError], "A2A operation and IO release failed");
        entry.logged.add(failure);
        throw failure;
      }
      throw error;
    });
    entry.task = task; active.add(entry);
    void task.then(() => { active.delete(entry); }, error => {
      report(entry, "a2a.host.operation.finished", error, true);
      active.delete(entry);
    });
    return task;
  };
  const port: SessionA2AHostPort = Object.freeze({
    execute(operation) {
      const { signal, ...data } = operation;
      const captured = freezeA2AInput(structuredClone(data)); admit(captured.consumer);
      if (!selection.operations.includes(captured.action) || captured.call.projectKey !== binding.projectKey
        || captured.call.sessionId !== binding.sessionId) throw new Error("A2A operation is outside the fixed host scope");
      const controller = new AbortController();
      const client = new A2AClientAdapter({ binding, credentials: selection.credentials,
        scope: { call: captured.call, operations: [captured.action] } });
      const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const entry: Active = { controller, client, task: Promise.resolve(), signal: combined, logged: new Set(),
        correlation: { sessionId: input.sessionId,
          ...([captured.call.turnId, captured.call.operationId].every(value => typeof value === "string" && value.trim())
            ? { turnId: captured.call.turnId, operationId: captured.call.operationId } : {}) } };
      return track(entry, () => executeSessionA2AOperation({ client, binding, writer: input.writer, finite: input.finite,
        operation: { ...captured, signal: combined } }));
    },
    recover(request) {
      const captured = freezeA2AInput(structuredClone(request)); admit(captured.consumer);
      const savedBinding = captured.binding ?? binding;
      if (savedBinding.projectKey !== input.projectKey || savedBinding.sessionId !== input.sessionId) {
        throw new Error("A2A recovery is outside the fixed host scope");
      }
      const entry: Active = { controller: new AbortController(), task: Promise.resolve(), logged: new Set(),
        correlation: { sessionId: captured.consumer.sessionId, turnId: captured.consumer.turnId } };
      return track(entry, () => input.finite.consumeA2AObservation({ writer: input.writer, binding: savedBinding,
        consumer: captured.consumer, localRelease: captured.localRelease,
        observationPersistence: { kind: "confirmed", source: captured.source } }));
    },
  });
  return {
    port,
    verifyActivation() {
      if (activation) return activation;
      if (state !== "staged" || !input.isActive()) return Promise.reject(new Error("Cannot verify a closing A2A host"));
      const call = { projectKey: binding.projectKey, sessionId: binding.sessionId,
        turnId: `a2a-activation:${generation.generationId}`, operationId: randomUUID() };
      const controller = new AbortController();
      const client = new A2AClientAdapter({ binding, credentials: selection.credentials, scope: { call, operations: ["card"] } });
      const entry: Active = { controller, client, task: Promise.resolve(), signal: controller.signal, logged: new Set(),
        correlation: { sessionId: call.sessionId, turnId: call.turnId, operationId: call.operationId } };
      const operationDeadline = new Date(Date.now() + A2A_ACTIVATION_TIMEOUT_MS).toISOString();
      activation = track(entry, async () => {
        await verifySessionA2AActivation({ client, binding, operations: selection.operations,
          call: { call, operationDeadline, signal: controller.signal } });
      }).then(() => {
        if (state !== "staged" || !input.isActive()) throw new Error("Cannot activate a closing A2A host");
        verified = true;
      });
      return activation;
    },
    activate() {
      if (!verified || state !== "staged" || !input.isActive()) throw new Error("Cannot activate an unverified or closing A2A host");
      state = "active";
    },
    stop(reason = "session_closed") {
      state = "stopped";
      for (const entry of active) {
        entry.controller.abort(reason);
        void disposeClient(entry).catch(error => { report(entry, "a2a.host.io_release", error, true); });
      }
    },
    drain() {
      if (!draining) {
        if (state !== "stopped") throw new Error("A2A admission must stop before draining");
        const entries = [...active];
        draining = Promise.allSettled(entries.map(entry => entry.task)).then(results => {
          results.forEach((result, index) => {
            if (result.status === "rejected") report(entries[index], "a2a.host.drain", result.reason, true);
          });
          const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason);
          if (errors.length) throw new AggregateError(errors, "Failed to drain A2A host operations");
        });
      }
      return draining;
    },
  };
}

function freezeA2AInput<Value>(value: Value): Value {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeA2AInput(child);
    Object.freeze(value);
  }
  return value;
}

function mergeSessionDependencies(
  base: CreateAgentSessionOptions["dependencies"],
  extension: Partial<
    Pick<
      AgentRuntimeDependencies,
      "context" | "ownedContext" | "promptContributions" | "fileHistory" | "fileUpdateNotifier" | "subagentTranscript" | "elicitation" | "userDialog" | "eventEmitter" | "drainEvents" | "planFileManager" | "planTodoManager" | "goalManager"
      | "ownedElicitation" | "interactionReconnect" | "subagentComposition" | "compactionModelBinding" | "memoryModelBinding"
    >
  >,
): CreateAgentSessionOptions["dependencies"] {
  return {
    ...base,
    ...(extension.context ? { context: extension.context } : {}),
    ...(extension.ownedContext !== undefined ? { ownedContext: extension.ownedContext } : {}),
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
