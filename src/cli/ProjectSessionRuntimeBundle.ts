import { logCaughtError } from "../composition/catchLogging.js";
import type { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import type { A2AHostGeneration } from "./SessionA2AOperation.js";
import type { SessionConfigOverride } from "../always-on/runtime/SessionConfigOverrides.js";
import {
  createAgentEventBuffer,
  type AgentLoopRuntimeFactory,
  type AgentRuntimeConfig,
  type AgentRuntimeDependencies,
  type AgentInputAdmission,
  type CreateAgentSessionOptions,
  type SubagentProviderRegistry,
} from "../agent/index.js";
import {
  createReadSkillTool,
  createRequestUserChoiceTool,
  createRequestUserConfirmationTool,
  createRequestUserFormTool,
  createRequestUserInputTool,
} from "../tool/index.js";
import { withBuiltinAgentToolDescription } from "../tool/builtin/agent.js";
import { buildMcpToolWireName } from "../tool/index.js";
import { createDeferredToolSearchTool } from "../tool/builtin/searchTools.js";
import { resolveRoutedModelMaxContextTokens } from "../agent/runtime/modelContextWindow.js";
import {
  InputProcessor,
  PluginRuntimeExtensionResolver,
  type CompactionPort,
  type CompactionAutomaticTriggerObservation,
  type InstructionStoragePort,
  type MemoryResolver,
  type PromptCacheCoordinatorPort,
  type TokenAccountingRuntime,
  type ToolResultSpillPort,
} from "../context/index.js";
import type { PilotDeckLoadedPlugin, PluginRuntime, PluginSessionContributionSnapshot } from "../extension/index.js";
import {
  GatewaySessionLiveProjectionBundle,
  GatewayUserDialogChannel,
  createGatewayUserDialogJournal,
  type GatewayProjectStorageOptions,
  type GatewaySessionContext,
  type GatewaySessionSdkConfig,
  type GatewayUserDialogStore,
} from "../gateway/index.js";
import type { McpRuntimeFactory, ProjectMcpRuntimeProvider } from "../mcp/index.js";
import type { ModelRuntime } from "../model/index.js";
import type { PermissionRuleSet } from "../permission/index.js";
import type { PilotConfigSnapshot } from "../pilot/config/types.js";
import type { RouterRuntime } from "../router/index.js";
import type { RouterSessionCustomRouterPort } from "../router/index.js";
import {
  createAgentProjectSessionStorage,
  replayTranscriptEntries,
  type AgentTranscriptEntry,
} from "../session/index.js";
import { createSessionTitleGenerator } from "../session/title/SessionTitleGenerator.js";
import { createPromptSuggestionGenerator } from "../session/prompt/PromptSuggestionGenerator.js";
import type {
  ExecutionWorldBundle,
  PilotDeckToolDefinition,
  PilotDeckUnavailableToolDiagnostic,
  ToolRegistry,
} from "../tool/index.js";
import { SessionMcpRuntimeRegistry } from "../mcp/runtime/SessionMcpRuntimeRegistry.js";
import {
  createNativeSessionTitleProvider,
  type SessionTitlePort,
} from "../session/index.js";
import { GatewaySessionResourceLeaseBundle } from "./GatewaySessionResourceLeaseBundle.js";
import {
  SessionInteractionBundle,
  type GatewaySessionInteractionFacade,
} from "./SessionInteractionBundle.js";
import {
  SessionMcpRuntimeBundle,
  type SessionMcpRuntimeBundleOptions,
} from "./SessionMcpRuntimeBundle.js";
import { SessionToolCompositionBundle } from "./SessionToolCompositionBundle.js";
import { SessionContextRuntimeBundle } from "./SessionContextRuntimeBundle.js";
import { createSessionCompactionModelBinding } from "../agent/session/SessionCompactionModelBinding.js";
import { createSessionMemoryModelBinding } from "../agent/session/SessionMemoryModelBinding.js";
import { SessionFileHistoryBundle } from "./SessionFileHistoryBundle.js";
import { SessionPlanTodoBundle } from "./SessionPlanTodoBundle.js";
import { SessionGoalBundle } from "./SessionGoalBundle.js";
import { createKnowledgeAgentTools } from '../composition/knowledgeAgentTools.js';
import { createRuntimeModulePorts } from '../composition/runtimePorts.js';
import {
  SessionSubagentContinuationBundle,
  type SessionSubagentContinuationRuntime,
} from "./SessionSubagentContinuationBundle.js";
import { SessionSubagentTranscriptBundle } from "./SessionSubagentTranscriptBundle.js";
import { SessionAgentConfigBundle } from "./SessionAgentConfigBundle.js";
import type { PilotDeckRuntimeProfile } from "./PilotDeckRuntimeProfile.js";
import type { InteractionProfile } from "../interaction/index.js";
import type { BackgroundSubagentRuntime } from "../agent/sub/BackgroundSubagentRuntime.js";
import type { ResolvedGatewayOrganizationPolicy } from "./createLocalGateway.js";
import type { SessionExecutionHandle } from "../sandbox/SessionExecutionProvider.js";
import type { LspServicePort } from "../lsp/index.js";
import { McpRuntime } from "../mcp/runtime/McpRuntime.js";
import {
  createSkillModulePort,
  isDisabledModuleBinding,
  isExternalModuleBinding,
  readSelectedPortAssembly,
} from "../composition/index.js";
import type { ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "./ModuleAssemblyAssociation.js";
import { randomUUID } from "node:crypto";
import { sessionModuleAssembly } from "../session/storage/SessionModuleAssembly.js";

/**
 * The project-generation services consumed while composing one Agent session.
 * The ProjectRuntimeRegistry retains generation publication and lease state;
 * this bundle only consumes a published generation.
 */
export type ProjectSessionRuntime = {
  a2a?: A2AHostGeneration;
  projectRoot: string;
  projectStorage: GatewayProjectStorageOptions;
  snapshot: PilotConfigSnapshot;
  profile: PilotDeckRuntimeProfile;
  model: ModelRuntime;
  router: RouterRuntime;
  routerSessionCustomRouters: RouterSessionCustomRouterPort;
  tools: ToolRegistry;
  createSessionTools?: (executionWorld: ExecutionWorldBundle, lsp?: LspServicePort) => ToolRegistry;
  lsp?: LspServicePort;
  createSessionExecution?: (input: {
    sessionKey: string;
    generation: number;
  }) => Promise<{ handle: SessionExecutionHandle; release: () => Promise<void> }>;
  mcpProvider: ProjectMcpRuntimeProvider;
  pluginRuntime: Pick<PluginRuntime, "refresh" | "acquireSessionContributions" | "getOutputStyle">;
  executionWorld: ExecutionWorldBundle;
  backgroundSubagents: BackgroundSubagentRuntime;
  instructionStorage: InstructionStoragePort;
  toolResultSpill: ToolResultSpillPort;
  compaction?: CompactionPort;
  promptCacheCoordinator?: PromptCacheCoordinatorPort;
  sessionTitleProvider?: SessionTitlePort;
  tokenAccounting: TokenAccountingRuntime;
  memory?: MemoryResolver;
  unavailableTools?: PilotDeckUnavailableToolDiagnostic[];
};

export type ProjectSessionPermissionRuleSet = {
  rules: PermissionRuleSet;
  release(): void | Promise<void>;
};

export type ExtensionBindingRelease = (() => Promise<void>) & {
  markPrepared?(): void;
  markActive?(): void;
  markReleasing?(): void;
  markCleanupFailed?(error: unknown): void;
};

export type ProjectSessionRuntimeBundleResult = {
  getModuleAssemblySnapshot(): ModuleAssemblyAssociation;
  markExtensionActive?(): void;
  markExtensionReleasing?(): void;
  /** Exact selected module records retained by this session composition owner. */
  moduleAssemblyRecords: readonly ModuleAssemblyRecord[];
  sessionExecution?: SessionExecutionHandle;
  /** Retains the exact project, plugin, MCP and permission resources used here. */
  resources: GatewaySessionResourceLeaseBundle;
  permissionRules: PermissionRuleSet;
  agentConfig: AgentRuntimeConfig;
  baseDependencies: CreateAgentSessionOptions["dependencies"];
  sessionTitleGenerator: ReturnType<typeof createSessionTitleGenerator>;
  promptSuggestionGenerator: ReturnType<typeof createPromptSuggestionGenerator>;
  /** Selected provider consumed by TurnRunner; generator remains compatibility output. */
  sessionTitleProvider: SessionTitlePort;
  /** Session-owned input admission against the exact extension lease. */
  inputProcessor: AgentInputAdmission;
  extendDependencies: (
    storage: ReturnType<typeof createAgentProjectSessionStorage>,
    entries?: readonly AgentTranscriptEntry[],
  ) => Partial<AgentRuntimeDependencies> | Promise<Partial<AgentRuntimeDependencies>>;
  configureContinuableSubagents: NonNullable<CreateAgentSessionOptions["__configure"]>;
};

export type ProjectSessionRuntimeBundleOptions = {
  entityObservation?: RuntimeObservation;
  context: GatewaySessionContext;
  runtime: ProjectSessionRuntime;
  sdkSessionConfig?: GatewaySessionSdkConfig;
  sdkSessionPlugins?: readonly PilotDeckLoadedPlugin[];
  retainExtensionBinding?(snapshot: PluginSessionContributionSnapshot): ExtensionBindingRelease;
  sdkOutputStyleContent?: string;
  sdkMcpServers?: Readonly<Record<string, unknown>>;
  strictMcpPreparation?: SessionMcpRuntimeBundleOptions["strictPreparation"];
  sdkThinking?: AgentRuntimeConfig["thinking"];
  userDialogStore?: GatewayUserDialogStore;
  organizationToolPolicy?: { allow: readonly string[]; deny: readonly string[] };
  organizationPolicy?: ResolvedGatewayOrganizationPolicy;
  /** Acquires the current generation lease only after composition begins. */
  acquireRuntimeLease: () => () => Promise<void>;
  acquirePermissionRuleSet: () => ProjectSessionPermissionRuleSet;
  sessionOverride?: SessionConfigOverride;
  interaction: {
    profile: InteractionProfile;
    canPrompt: boolean;
  };
  permissionMode: AgentRuntimeConfig["permissionMode"];
  additionalWorkingDirectories?: string[];
  gateway?: GatewaySessionInteractionFacade;
  sessionMcpRuntimes: SessionMcpRuntimeRegistry;
  mcpRuntimeFactory?: McpRuntimeFactory;
  preparePerSessionSpecs: NonNullable<SessionMcpRuntimeBundleOptions["preparePerSessionSpecs"]>;
  alwaysOnToolNames: readonly string[];
  permissionTimeoutMs?: number;
  elicitationTimeoutMs?: number;
  pilotHome: string;
  env: Record<string, string | undefined>;
  now: () => Date;
  continuations: SessionSubagentContinuationRuntime & {
    readonly providers: SubagentProviderRegistry;
  };
  agentLoopFactory?: AgentLoopRuntimeFactory;
  testAgentConfigOverrides?: Pick<AgentRuntimeConfig, "maxContextMessages">;
  testAgentLoopFactory?: CreateAgentSessionOptions["__agentLoopFactory"];
  testOnAutomaticCompactionTrigger?: (observation: CompactionAutomaticTriggerObservation) => void;
  collectFileArtifacts: boolean;
  onDiagnostic?: (message: string, error?: unknown) => void;
  /** @internal Test-only observation of the exact published session assembly inventory. */
  __testObserveModuleAssemblyRecords?: (records: readonly ModuleAssemblyRecord[]) => void;
  /** @internal Test-only capture of the original selected record before inventory publication. */
  __testObserveSelectedModuleAssemblyRecord?: (record: ModuleAssemblyRecord) => void;
  /** @internal Test-only notification that an unpublished session registry was disposed. */
  __testOnSessionToolRegistryDispose?: () => void;
};

/**
 * Session-level application composition for one published project generation.
 *
 * It owns only the temporary resource-lease aggregate and releases it on a
 * failed build. Project generation publication, Gateway pending state,
 * storage, AgentLoop execution and final ToolRegistry ownership remain with
 * their established owners.
 */
export class ProjectSessionRuntimeBundle {
  private assemblyRecords: ModuleAssemblyRecord[] = [];
  private nativeAssembly: ModuleAssemblyAssociation = { records: [], bindings: [] };
  private readonly assemblySources: { getModuleAssemblySnapshot(): ModuleAssemblyAssociation }[] = [];
  private readonly assemblyOwner: ModuleAssemblyRecord;
  private readonly assemblyOwnership = new WeakMap<ModuleAssemblyRecord, NonNullable<ModuleAssemblyAssociation["ownership"]>[number]>();
  private assemblyRetired = false;

  constructor(private readonly options: ProjectSessionRuntimeBundleOptions) {
    this.assemblyOwner = sessionModuleAssembly({ moduleId: "ProjectSessionRuntimeBundle",
      scope: { kind: "session", id: JSON.stringify([options.runtime.projectRoot, options.context.sessionKey, randomUUID()]) },
      implementationId: "ProjectSessionRuntimeBundle", owner: "ProjectSessionFactory", port: this, requiredMethods: ["compose"],
      state: [], entities: [], lifecycle: { activate: "Original session composition acquires existing leases.",
        ready: "Original preparation returns selected dependencies.", stopAccepting: "Original Handle admission cutoff.",
        drain: "Original session resource lease bundle.", dispose: "Original Handle and resource cleanup only.",
        rollback: "Original preparation rollback; failed cleanup retains selected producer snapshots." } });
  }

  getModuleAssemblySnapshot(externalRecords: readonly ModuleAssemblyRecord[] = []): ModuleAssemblyAssociation {
    if (this.assemblyRetired) return { records: [], bindings: [] };
    const selected = combineModuleAssemblyAssociations([{ records: this.assemblyRecords, bindings: [] }, this.nativeAssembly,
      ...this.assemblySources.map(source => source.getModuleAssemblySnapshot())]);
    const members = selected.records.filter(record => !externalRecords.includes(record)
      && !selected.ownership?.some(relation => relation.member === record));
    const ownership = members.map(member => {
      let relation = this.assemblyOwnership.get(member);
      if (!relation) { relation = Object.freeze({ owner: this.assemblyOwner, member }); this.assemblyOwnership.set(member, relation); }
      return relation;
    });
    return combineModuleAssemblyAssociations([{ records: [this.assemblyOwner], bindings: [{ value: this, record: this.assemblyOwner }] },
      selected, { records: [], bindings: [], ownership }]);
  }

  async compose(): Promise<ProjectSessionRuntimeBundleResult> {
    return this.options.entityObservation
      ? this.options.entityObservation.run(() => this.composeObserved()) : this.composeObserved();
  }

  private async composeObserved(): Promise<ProjectSessionRuntimeBundleResult> {
    const { context, runtime } = this.options;
    let releaseBinding: ExtensionBindingRelease | undefined;
    const resources = new GatewaySessionResourceLeaseBundle(error => releaseBinding?.markCleanupFailed?.(error));
    const moduleAssemblyRecords = this.assemblyRecords;
    const getModuleAssemblySnapshot = () => this.getModuleAssemblySnapshot();
    resources.add("project runtime lease", this.options.acquireRuntimeLease(), { requiresConfirmedCleanup: true });
    try {
      const permissionRuleSet = this.options.acquirePermissionRuleSet();
      resources.add("permission rule-set lease", async () => permissionRuleSet.release());

      const sessionExecution = runtime.createSessionExecution
        ? await runtime.createSessionExecution({ sessionKey: context.sessionKey, generation: 1 })
        : undefined;
      if (sessionExecution) resources.add("session execution lease", sessionExecution.release);
      const executionWorld = sessionExecution?.handle.world ?? runtime.executionWorld;
      if (sessionExecution && !runtime.createSessionTools) {
        throw new Error("Session execution provider requires a session-owned tool registry");
      }
      let sessionLsp: LspServicePort | undefined;
      if (sessionExecution && runtime.lsp) {
        if (!runtime.lsp.bindSession) throw new Error("LSP service cannot bind session execution");
        sessionLsp = runtime.lsp.bindSession({
          workspaceRoot: sessionExecution.handle.hostWorkspaceRoot ?? runtime.projectRoot,
          fs: executionWorld.fs,
          prepareSubprocess: async (command) => executionWorld.executeCodeSandbox.port.prepare({
            ...command,
            policy: executionWorld.executeCodeSandbox.resolvePolicy({ workspaceRoot: command.cwd, executionRoot: command.cwd }),
          }),
        });
        resources.add("session LSP service", () => sessionLsp!.dispose());
      }
      const baseTools = sessionExecution && runtime.createSessionTools
        ? runtime.createSessionTools(executionWorld, sessionLsp)
        : runtime.tools;

      await runtime.pluginRuntime.refresh();
      const extensionLease = runtime.pluginRuntime.acquireSessionContributions(this.options.sdkSessionPlugins);
      resources.add("plugin contribution lease", async () => {
        await extensionLease.release();
        await releaseBinding?.();
      }, { requiresConfirmedCleanup: true });
      const skillBinding = runtime.snapshot.config.modules?.skills;
      const skillsDisabled = isDisabledModuleBinding(skillBinding);
      const externalSkillPort = isExternalModuleBinding(skillBinding)
        ? createSkillModulePort(skillBinding, { scope: { kind: "session", id: context.sessionKey } })
        : undefined;
      if (externalSkillPort && !readSelectedPortAssembly(externalSkillPort)) {
        throw new Error("Selected Skill discovery port did not retain its assembly metadata.");
      }
      const selectedSkillAssembly = externalSkillPort && readSelectedPortAssembly(externalSkillPort);
      if (selectedSkillAssembly) moduleAssemblyRecords.push(selectedSkillAssembly.record);
      const selectedContributions = externalSkillPort
        ? await replaceSkillContributions(
            extensionLease.contributions,
            await externalSkillPort.list({ projectKey: runtime.projectRoot }),
          )
        : skillsDisabled
          ? await replaceSkillContributions(extensionLease.contributions, [])
        : extensionLease.contributions;
      const contributions = filterSessionSkills(selectedContributions, this.options.sdkSessionConfig?.skills);
      releaseBinding = this.options.retainExtensionBinding?.(contributions);
      const extension = new PluginRuntimeExtensionResolver(contributions);
      const inputProcessor = new InputProcessor({ extension });
      const routerRegistration = runtime.routerSessionCustomRouters.register(
        context.sessionKey,
        contributions.routers.map(({ contribution }) => contribution.createCustomRouter()),
      );
      resources.add("session custom-router registration", async () => routerRegistration.release());

      const sessionToolCompositionBundle = new SessionToolCompositionBundle({
        sessionKey: context.sessionKey,
        ...(sessionExecution ? { sessionExecutionWorld: executionWorld } : {}),
        composeMcpTools: () => {
          const bundle = new SessionMcpRuntimeBundle({
          strictPreparation: this.options.strictMcpPreparation,
          networkFetch: executionWorld.network?.fetch,
          sessionKey: context.sessionKey,
          baseTools,
          mcpProvider: runtime.mcpProvider,
          mcpServers: { ...contributions.mcpServers, ...this.options.sdkMcpServers },
          resources,
          perSessionRuntimes: this.options.sessionMcpRuntimes,
          maxPerSessionInstances: runtime.snapshot.config.gateway?.maxPerSessionMcpInstances ?? 5,
          sessionStorageRoot: sessionExecution?.handle.hostStorageRoot,
          prepareSubprocess: sessionExecution?.handle.prepareSubprocess,
          createRuntime: this.options.mcpRuntimeFactory,
          preparePerSessionSpecs: (specs, specContext) => this.options.preparePerSessionSpecs(specs, {
            sessionKey: specContext?.sessionKey ?? context.sessionKey,
            storageRoot: sessionExecution?.handle.hostStorageRoot,
          }),
          onDiagnostic: (message, error) => this.options.onDiagnostic?.(message, error),
          });
          this.assemblySources.push(bundle);
          return bundle.compose();
        },
        extension,
        availability: { cwd: runtime.projectRoot, env: this.options.env },
        excludeTools: this.options.sessionOverride?.excludeTools,
        isAlwaysOnSession: context.sessionKey.startsWith("always-on/"),
        alwaysOnToolNames: this.options.alwaysOnToolNames,
      });
      const sessionToolComposition = await sessionToolCompositionBundle.compose();
      moduleAssemblyRecords.push(...sessionToolCompositionBundle.moduleAssemblyRecords);
      const sessionTools = sessionToolComposition.registry;
      let toolsTransferred = false;
      resources.add("unpublished session tool registry", async () => {
        if (!toolsTransferred) {
          sessionTools.dispose();
          this.options.__testOnSessionToolRegistryDispose?.();
        }
      });
      if (skillsDisabled && sessionTools.has("read_skill")) {
        sessionTools.unregister("read_skill");
      }
      if (!skillsDisabled && (externalSkillPort || Array.isArray(this.options.sdkSessionConfig?.skills)
        || this.options.sdkSessionPlugins?.length)) {
        const skillByName = new Map(contributions.skills.map((skill) => [skill.name, skill]));
        if (!sessionTools.has("read_skill")) {
          throw new Error("read_skill is unavailable for this SDK skill-scoped session.");
        }
        sessionTools.replace(createReadSkillTool({
          loader: async (name) => externalSkillPort
            ? externalSkillPort.read({ name, projectKey: runtime.projectRoot })
            : skillByName.get(name)?.content,
          lister: () => contributions.skills.map((skill) => ({
            name: skill.name,
            description: skill.description,
            path: skill.path,
          })),
        }));
      }
      const knowledgeBinding = runtime.snapshot.config.modules?.knowledge;
      if (isExternalModuleBinding(knowledgeBinding)) {
        const knowledgeTools = await createKnowledgeAgentTools(knowledgeBinding, {
          scope: { kind: "session", id: context.sessionKey },
        });
        if (knowledgeTools.selection) {
          this.options.__testObserveSelectedModuleAssemblyRecord?.(knowledgeTools.selection.record);
          moduleAssemblyRecords.push(knowledgeTools.selection.record);
        }
        for (const tool of knowledgeTools) {
          if (sessionTools.has(tool.name)) throw new Error(`${tool.name} is already owned by this session.`);
          sessionTools.register(tool);
        }
      }
      const userDialogTools = [
        ...(this.options.sdkSessionConfig?.userDialogKinds?.includes("input") ? [createRequestUserInputTool()] : []),
        ...(this.options.sdkSessionConfig?.userDialogKinds?.includes("select") ? [createRequestUserChoiceTool()] : []),
        ...(this.options.sdkSessionConfig?.userDialogKinds?.includes("confirm") ? [createRequestUserConfirmationTool()] : []),
        ...(this.options.sdkSessionConfig?.userDialogKinds?.includes("form") ? [createRequestUserFormTool()] : []),
      ];
      for (const tool of userDialogTools) {
        if (sessionTools.has(tool.name)) {
          throw new Error(`${tool.name} is already owned by this session.`);
        }
        sessionTools.register(tool);
      }
      const descriptorTools = createRuntimeModulePorts({ tools: runtime.snapshot.config.modules?.tools }, context.sessionKey, {
        scope: { kind: "operation", id: `${context.sessionKey}:tool-descriptors` },
      }).tools;
      if (descriptorTools && !readSelectedPortAssembly(descriptorTools)) {
        throw new Error("Selected descriptor-only tools port did not retain its assembly metadata.");
      }
      const selectedDescriptorAssembly = descriptorTools && readSelectedPortAssembly(descriptorTools);
      if (selectedDescriptorAssembly) moduleAssemblyRecords.push(selectedDescriptorAssembly.record);
      const externalTools = descriptorTools?.list() ?? [];
      const policyBlockedTools = blockedToolNames({
        organization: this.options.organizationToolPolicy,
        managed: this.options.sdkSessionConfig?.managedTools,
        sandbox: this.options.sdkSessionConfig?.sandbox,
        explicit: context,
        tools: [...sessionTools.listAll(), ...externalTools],
      });
      for (const name of policyBlockedTools) sessionTools.unregister(name);
      const deferredTools = collectDeferredTools(
        this.options.sdkSessionConfig,
        this.options.sdkMcpServers,
        sessionTools,
        policyBlockedTools,
      );
      if (deferredTools.length > 0) {
        for (const tool of deferredTools) sessionTools.hide(tool.name);
        if (!policyBlockedTools.has("search_tools") && sessionTools.has("search_tools")) {
          throw new Error("Deferred SDK tools conflict with an existing search_tools registration.");
        }
        if (!policyBlockedTools.has("search_tools")) {
          sessionTools.register(createDeferredToolSearchTool({ registry: sessionTools, tools: deferredTools }));
          for (const name of blockedToolNames({
            organization: this.options.organizationToolPolicy,
            managed: this.options.sdkSessionConfig?.managedTools,
            sandbox: this.options.sdkSessionConfig?.sandbox,
            explicit: context,
            tools: sessionTools.listAll(),
          })) {
            sessionTools.unregister(name);
          }
        }
      }
      runtime.unavailableTools = sessionToolComposition.unavailable;

      const eventBuf = createAgentEventBuffer();
      const sessionInteraction = new SessionInteractionBundle({
        sessionKey: context.sessionKey,
        profile: this.options.interaction.profile,
        canPrompt: this.options.interaction.canPrompt,
        permissionRules: permissionRuleSet.rules.allow,
        hookSettings: contributions.hooks,
        sdkHooks: this.options.sdkSessionConfig?.hooks,
        includeHookEvents: this.options.sdkSessionConfig?.includeHookEvents,
        shell: executionWorld.shell,
        networkFetch: executionWorld.network?.fetch,
        hookCwd: sessionExecution?.handle.hostWorkspaceRoot,
        projectRoot: sessionExecution?.handle.hostWorkspaceRoot ?? runtime.projectRoot,
        permissionTimeoutMs: this.options.permissionTimeoutMs,
        questionTimeoutMs: this.options.elicitationTimeoutMs,
        eventEmitter: eventBuf.emitter,
        gateway: this.options.gateway,
      });
      const lifecycle = sessionInteraction.lifecycle;
      const styleAppend = this.options.sdkOutputStyleContent?.trim();
      const sdkSessionConfig = this.options.sdkSessionConfig
        ? {
            ...this.options.sdkSessionConfig,
            appendSystemPrompt: [this.options.sdkSessionConfig.appendSystemPrompt, styleAppend]
              .filter((value): value is string => Boolean(value?.trim()))
              .join("\n\n") || undefined,
          }
        : undefined;
      const agentConfig = new SessionAgentConfigBundle({
        runtime,
        ...(sessionExecution?.handle.hostWorkspaceRoot
          ? { executionWorkspaceRoot: sessionExecution.handle.hostWorkspaceRoot }
          : {}),
        sdkSessionConfig,
        sdkThinking: this.options.sdkThinking,
        sessionOverride: this.options.sessionOverride,
        permissionRules: permissionRuleSet.rules,
        interaction: this.options.interaction,
        permissionMode: this.options.permissionMode,
        additionalWorkingDirectories: this.options.additionalWorkingDirectories,
        organizationPolicy: this.options.organizationPolicy,
        env: this.options.env,
        testAgentConfigOverrides: this.options.testAgentConfigOverrides,
      }).compose();
      const toolBinding = agentConfig.moduleBindings?.tools;
      if (isExternalModuleBinding(toolBinding)) {
        agentConfig.moduleBindings = { ...agentConfig.moduleBindings, tools: {
          ...toolBinding, tools: toolBinding.tools?.filter(tool => !policyBlockedTools.has(tool.name)),
        } };
      }
      // The project registry is shared across sessions. Shadow only this
      // session's agent definition so SDK and organization depth caps cannot
      // leak into another session's tool description.
      const sessionAgent = sessionTools.get("agent");
      const describedSessionAgent = sessionAgent && withBuiltinAgentToolDescription(sessionAgent, {
        maxSubagentDepth: agentConfig.maxSubagentDepth ?? 1,
        subagentDepth: agentConfig.subagentDepth ?? 0,
      });
      if (describedSessionAgent) {
        sessionTools.registerOrReplace(describedSessionAgent);
      }
      if (context.channelKey === "sop-v4") {
        const output = sessionTools.get("structured_output");
        if (output) sessionTools.registerOrReplace({ ...output, inputSchema: {
          type: "object", required: ["value"], additionalProperties: false,
          properties: { value: { type: "object", required: ["status", "reply"], additionalProperties: false,
            properties: { status: { type: "string", enum: ["completed", "failed"] }, reply: { type: "string" },
              handoffText: { type: "string" }, slotUpdates: { type: "object", additionalProperties: true },
              output: {}, error: { type: "object", additionalProperties: true }, nextNodeId: { type: "string" },
              foreach: { type: "object", required: ["concurrency"], additionalProperties: false,
                properties: { concurrency: { type: "integer", minimum: 1 }, items: { type: "array", items: {
                  type: "object", required: ["itemKey", "input"], additionalProperties: false,
                  properties: { itemKey: { type: "string" }, input: { type: "object", additionalProperties: true } },
                } } },
              },
            },
          } },
        } });
      }
      const baseDependencies: CreateAgentSessionOptions["dependencies"] = {
        router: runtime.router,
        tools: { registry: sessionTools },
        permission: sessionInteraction.permission,
        interactionPolicy: sessionInteraction.policy,
        subagentProviders: this.options.continuations.providers,
        backgroundSubagents: {
          launch: (input) => runtime.backgroundSubagents.start({
            kind: "background",
            sessionId: input.sessionId,
            parentTurnId: input.turnId,
            subagentId: input.subagentId,
            subagentType: input.subagentType,
            run: input.run,
          }),
        },
        observerSubagents: {
          launch: (input) => {
            runtime.backgroundSubagents.start({
              kind: "observer",
              sessionId: input.sessionId,
              parentTurnId: input.turnId,
              subagentId: input.observerSubagentId,
              subagentType: input.observerSubagentType,
              observedSubagentId: input.observedSubagentId,
              run: input.run,
            });
          },
        },
        interactionDeadlinePolicy: sessionInteraction.deadlinePolicy,
        ...(sessionInteraction.interactionReconnect
          ? { interactionReconnect: sessionInteraction.interactionReconnect }
          : {}),
        lifecycle,
        ownedLifecycle: true,
        now: this.options.now,
        eventEmitter: eventBuf.emitter,
        drainEvents: eventBuf.drain,
        tokenAccounting: runtime.tokenAccounting,
        getModelMaxContextTokens: (provider, model) => resolveRoutedModelMaxContextTokens({
          modelRuntime: runtime.model,
          agentModel: runtime.snapshot.config.agent.model,
          agentMaxContextTokens: runtime.snapshot.config.agent.maxContextTokens,
          provider,
          model,
        }),
        getModelMaxOutputTokens: (provider, model) => {
          try {
            return runtime.model.getCapabilities(provider, model).maxOutputTokens;
          } catch (caughtError) {
            logCaughtError("cli/ProjectSessionRuntimeBundle.ProjectSessionRuntimeBundle.compose.baseDependencies:478", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
            return undefined;
          }
        },
        getModelTokenLimits: (provider, model) => {
          try {
            const caps = runtime.model.getCapabilities(provider, model);
            return { maxContextTokens: caps.maxContextTokens, maxOutputTokens: caps.maxOutputTokens };
          } catch (caughtError) {
            logCaughtError("cli/ProjectSessionRuntimeBundle.ProjectSessionRuntimeBundle.compose.baseDependencies:486", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
            return undefined;
          }
        },
        getModelProtocol: (provider) => runtime.model.getProviderProtocol(provider),
        getModelSupportsPromptCache: (provider, model) => {
          try {
            return runtime.model.getCapabilities(provider, model).supportsPromptCache;
          } catch (caughtError) {
            logCaughtError("cli/ProjectSessionRuntimeBundle.ProjectSessionRuntimeBundle.compose.baseDependencies:494", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
            return undefined;
          }
        },
      };
      const sessionTitleProvider = runtime.sessionTitleProvider ?? createNativeSessionTitleProvider({
        modelRuntime: runtime.model,
        agentModel: runtime.snapshot.config.agent.model,
      });
      const sessionTitleGenerator = sessionTitleProvider.generate;
      const promptSuggestionGenerator = createPromptSuggestionGenerator({
        modelRuntime: runtime.model,
        agentModel: runtime.snapshot.config.agent.model,
      });
      let goalSequence = 0;
      const extendDependencies = (
        storage: ReturnType<typeof createAgentProjectSessionStorage>,
        entries: readonly AgentTranscriptEntry[] = [],
      ) => {
        const producerAssembly = readModuleAssemblyAssociation(storage);
        if (producerAssembly) this.nativeAssembly = combineModuleAssemblyAssociations([this.nativeAssembly, producerAssembly]);
        const agentModel = runtime.snapshot.config.agent.model;
        const caps = runtime.model.getCapabilities(agentModel.provider, agentModel.model);
        const compactionModelBinding = createSessionCompactionModelBinding();
        const memoryModelBinding = createSessionMemoryModelBinding();
        const sessionContext = new SessionContextRuntimeBundle({
          sessionKey: context.sessionKey,
          projectKey: context.projectKey,
          projectRoot: sessionExecution?.handle.hostWorkspaceRoot ?? runtime.projectRoot,
          pilotHome: this.options.pilotHome,
          toolResultsDir: executionWorld.contextStorage?.spillRoot ?? storage.toolResultsDir,
          toolResultArtifactStorage: sessionExecution ? undefined : storage.toolResultArtifactStorage,
          extension,
          instructionStorage: executionWorld.contextStorage?.instructionStorage ?? runtime.instructionStorage,
          toolResultSpill: executionWorld.contextStorage?.toolResultSpill ?? runtime.toolResultSpill,
          compaction: runtime.compaction,
          testOnAutomaticCompactionTrigger: this.options.testOnAutomaticCompactionTrigger,
          promptCacheCoordinator: runtime.promptCacheCoordinator,
          compactionModelBinding,
          memoryModelBinding,
          tokenAccounting: runtime.tokenAccounting,
          lifecycle,
          modelProvider: agentModel.provider,
          modelName: agentModel.model,
          maxContextTokens: runtime.snapshot.config.agent.maxContextTokens ?? caps.maxContextTokens,
          runtimeContextSurface: runtime.profile.runtimeContextSurface,
          memoryResolver: runtime.memory,
          memoryRetrievalTimeoutMs: runtime.snapshot.config.memory?.retrievalTimeoutMs,
          now: this.options.now,
          eventEmitter: eventBuf.emitter,
        }).compose();
        const fileHistory = new SessionFileHistoryBundle({
          observation: this.options.entityObservation,
          fs: executionWorld.contextStorage?.fileHistoryFs,
          backupRoot: executionWorld.contextStorage?.fileHistoryRoot,
          sessionKey: context.sessionKey,
          storage,
          now: this.options.now,
        }).compose();
        const subagentTranscript = new SessionSubagentTranscriptBundle({
          storage,
          now: this.options.now,
        }).compose();
        const subagentComposition: NonNullable<AgentRuntimeDependencies["subagentComposition"]> = {
          ...(sessionExecution ? {
            createMcpRuntime: async (servers: import("../mcp/protocol/types.js").PilotDeckMcpServerSpec[]) => {
              const handle = sessionExecution.handle;
              const specs = await Promise.all(servers.map(async (server) => {
                if (server.transport !== "stdio") return server;
                if (!handle.prepareSubprocess || !handle.hostWorkspaceRoot) throw new Error("Subagent MCP requires session process execution");
                const prepared = await handle.prepareSubprocess({
                  executable: server.command, args: server.args ?? [],
                  cwd: handle.hostWorkspaceRoot, env: { ...process.env, ...server.env },
                });
                return { ...server, command: prepared.executable, args: [...prepared.args], cwd: prepared.cwd, env: prepared.env as Record<string, string> };
              }));
              return new McpRuntime(specs, { clientOptions: { fetch: executionWorld.network?.fetch ?? (async () => { throw new Error("Subagent session network denied"); }) } });
            },
          } : {}),
          createContext: (definition, options) => {
            return new SessionContextRuntimeBundle({
              sessionKey: context.sessionKey,
              projectKey: context.projectKey,
              projectRoot: sessionExecution?.handle.hostWorkspaceRoot ?? runtime.projectRoot,
              pilotHome: this.options.pilotHome,
              toolResultsDir: executionWorld.contextStorage?.spillRoot ?? storage.toolResultsDir,
              toolResultArtifactStorage: sessionExecution ? undefined : storage.toolResultArtifactStorage,
              extension: new PluginRuntimeExtensionResolver(filterSessionSkills(
                contributions,
                definition.skills === "all" || definition.skills === undefined
                  ? undefined
                  : [...definition.skills],
              )),
              includeExtensionsWithCustomSystemPrompt: true,
              instructionStorage: executionWorld.contextStorage?.instructionStorage ?? runtime.instructionStorage,
              toolResultSpill: executionWorld.contextStorage?.toolResultSpill ?? runtime.toolResultSpill,
              compaction: runtime.compaction,
              testOnAutomaticCompactionTrigger: this.options.testOnAutomaticCompactionTrigger,
              promptCacheCoordinator: runtime.promptCacheCoordinator,
              compactionModelBinding: options?.compactionModelBinding,
              memoryModelBinding: options?.memoryModelBinding,
              tokenAccounting: runtime.tokenAccounting,
              lifecycle,
              modelProvider: agentModel.provider,
              modelName: agentModel.model,
              maxContextTokens: runtime.snapshot.config.agent.maxContextTokens ?? caps.maxContextTokens,
              runtimeContextSurface: runtime.profile.runtimeContextSurface,
              memoryResolver: definition.memory === "disabled" ? undefined : runtime.memory,
              memoryRetrievalTimeoutMs: runtime.snapshot.config.memory?.retrievalTimeoutMs,
              now: this.options.now,
              eventEmitter: eventBuf.emitter,
            }).compose().context;
          },
          configureTools: (definition, registry) => {
            if (Array.isArray(definition.skills)) {
              const selected = new Set(definition.skills);
              const skills = contributions.skills.filter((skill) => selected.has(skill.name));
              if (registry.has("read_skill")) {
                registry.registerOrReplace(createReadSkillTool({
                  loader: async (name) => skills.find((skill) => skill.name === name)?.content,
                  lister: () => skills.map((skill) => ({
                    name: skill.name,
                    description: skill.description,
                    path: skill.path,
                  })),
                }));
              }
            }
            for (const name of blockedToolNames({
              organization: this.options.organizationToolPolicy,
              managed: this.options.sdkSessionConfig?.managedTools,
              sandbox: this.options.sdkSessionConfig?.sandbox,
              explicit: context,
              tools: registry.listAll(),
            })) {
              registry.unregister(name);
            }
          },
        };
        const planTodo = new SessionPlanTodoBundle({
          observation: this.options.entityObservation,
          sessionKey: context.sessionKey,
          projectRoot: sessionExecution?.handle.hostWorkspaceRoot ?? runtime.projectRoot,
          storage,
          planStorage: executionWorld.planStorage,
        }).compose();
        this.nativeAssembly = combineModuleAssemblyAssociations([this.nativeAssembly, planTodo.moduleAssembly]);
        this.options.__testObserveModuleAssemblyRecords?.(getModuleAssemblySnapshot().records);
        const goal = new SessionGoalBundle({
          observation: this.options.entityObservation,
          sessionKey: context.sessionKey,
          storage,
          uuid: () => `${this.options.now().getTime()}-${++goalSequence}`,
        }).compose();
        const userDialog = this.options.sdkSessionConfig?.userDialogKinds?.length && this.options.gateway?.userDialogBus
          ? new GatewayUserDialogChannel({
              sessionKey: context.sessionKey,
              projectKey: runtime.projectRoot,
              bus: this.options.gateway.userDialogBus,
              emit: this.options.gateway.emit,
              journal: createGatewayUserDialogJournal(storage),
              ...(this.options.userDialogStore ? createUserDialogStoreOptions({
                store: this.options.userDialogStore,
                projectRoot: runtime.projectRoot,
                pilotHome: this.options.pilotHome,
                sessionKey: context.sessionKey,
              }) : {}),
            })
          : undefined;
        return sessionContext.hydrateToolResultReferences(replayTranscriptEntries([...entries]).messages).then(() => ({
          context: sessionContext.context,
          compactionModelBinding,
          memoryModelBinding,
          ownedContext: true,
          promptContributions: sessionContext.promptContributions,
          fileHistory,
          fileUpdateNotifier: sessionInteraction.fileUpdateNotifier,
          subagentTranscript,
          subagentComposition,
          elicitation: sessionInteraction.elicitation,
          ownedElicitation: sessionInteraction.ownedElicitation,
          userDialog,
          planFileManager: planTodo.planFileManager,
          planTodoManager: planTodo.planTodoManager,
          goalManager: goal.goalManager,
        }));
      };
      const configureContinuableSubagents: NonNullable<CreateAgentSessionOptions["__configure"]> = (input) => {
        if (this.options.gateway) {
          new GatewaySessionLiveProjectionBundle({
            scope: input.scope,
            sessionKey: context.sessionKey,
            hookExecutionEvents: lifecycle,
            hookEventFormat: this.options.sdkSessionConfig?.includeHookEvents === true ? "sdk" : "agent_status",
            backgroundTaskCompletionEvents: executionWorld.backgroundTasks,
            emit: this.options.gateway.emit,
          }).attach();
        }
        sessionInteraction.attach(input.scope, drain => {
          resources.add("interaction rollback drain", () => drain);
        });
        const continuationDisposer = new SessionSubagentContinuationBundle({
          runtime: this.options.continuations,
        }).attach({
          handle: input.handle,
          config: input.config,
          dependencies: input.dependencies,
          projectStorage: runtime.projectStorage,
          agentLoopFactory: this.options.agentLoopFactory,
          testAgentLoopFactory: this.options.testAgentLoopFactory,
          collectFileArtifacts: this.options.collectFileArtifacts,
        });
        for (const name of blockedToolNames({
          organization: this.options.organizationToolPolicy,
          managed: this.options.sdkSessionConfig?.managedTools,
          sandbox: this.options.sdkSessionConfig?.sandbox,
          explicit: context,
          tools: input.dependencies.tools.registry.listAll(),
        })) {
          input.dependencies.tools.registry.unregister(name);
        }
        return continuationDisposer;
      };

      this.options.strictMcpPreparation?.onPermissionReady?.({
        available: sessionInteraction.hasGatewayPermissionAnswerer && agentConfig.permissionContext?.canPrompt === true,
      });
      const publishedModuleAssemblyRecords = getModuleAssemblySnapshot().records;
      this.options.__testObserveModuleAssemblyRecords?.(publishedModuleAssemblyRecords);
      toolsTransferred = true;
      releaseBinding?.markPrepared?.();
      return {
        markExtensionActive: () => releaseBinding?.markActive?.(),
        markExtensionReleasing: () => releaseBinding?.markReleasing?.(),
        getModuleAssemblySnapshot,
        get moduleAssemblyRecords() { return getModuleAssemblySnapshot().records; },
        ...(sessionExecution ? { sessionExecution: sessionExecution.handle } : {}),
        resources,
        permissionRules: permissionRuleSet.rules,
        agentConfig,
        baseDependencies,
        sessionTitleGenerator,
        sessionTitleProvider,
        promptSuggestionGenerator,
        inputProcessor,
        extendDependencies,
        configureContinuableSubagents,
      };
    } catch (error) {
      logCaughtError("cli/ProjectSessionRuntimeBundle.ProjectSessionRuntimeBundle.compose:716", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: context?.sessionKey }));
      try { await resources.release(); this.assemblyRetired = true; }
      catch (cleanupError) {
        logCaughtError("cli.projectSession.rollback", cleanupError, "warn", { sessionId: context.sessionKey });
        throw Object.assign(new AggregateError([error, cleanupError], "Session preparation rollback could not be confirmed.", { cause: error }), { code: "result_unknown" });
      }
      throw error;
    }
  }
}

function filterSessionSkills(
  contributions: PluginSessionContributionSnapshot,
  selected: GatewaySessionSdkConfig["skills"],
): PluginSessionContributionSnapshot {
  if (!Array.isArray(selected)) return contributions;
  const names = new Set(selected);
  return Object.freeze({
    ...contributions,
    skills: Object.freeze(contributions.skills.filter((skill) => names.has(skill.name))),
  });
}

async function replaceSkillContributions(
  source: PluginSessionContributionSnapshot,
  skills: readonly PluginSessionContributionSnapshot["skills"][number][],
): Promise<PluginSessionContributionSnapshot> {
  return Object.freeze({
    ...source,
    skills: Object.freeze(skills.map((skill) => Object.freeze({ ...skill }))),
  });
}

function collectDeferredTools(
  sdk: GatewaySessionSdkConfig | undefined,
  mcpServers: Readonly<Record<string, unknown>> | undefined,
  registry: ToolRegistry,
  blockedTools: ReadonlySet<string> = new Set(),
): Array<{ name: string; description: string; searchHint?: string }> {
  const requested = [
    ...(sdk?.deferredTools ?? []).map((entry) => ({ name: entry.name, searchHint: entry.searchHint })),
    ...Object.entries(mcpServers ?? {}).flatMap(([serverName, rawConfig]) => {
      const config = rawConfig as import("../gateway/protocol/types.js").GatewayMcpServerConfig;
      return (config.deferredTools ?? []).map((entry) => ({
        name: buildMcpToolWireName(serverName, entry.name),
        searchHint: entry.searchHint,
      }));
    }),
  ];
  const result = new Map<string, { name: string; description: string; searchHint?: string }>();
  for (const entry of requested) {
    if (blockedTools.has(entry.name)) continue;
    const tool = registry.listAll().find((candidate) => candidate.name === entry.name);
    if (!tool) throw new Error(`SDK deferred tool ${entry.name} is not available in this session.`);
    result.set(entry.name, {
      name: entry.name,
      description: tool.description,
      ...(entry.searchHint ? { searchHint: entry.searchHint } : {}),
    });
  }
  return [...result.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function blockedToolNames(input: {
  organization?: { allow: readonly string[]; deny: readonly string[] };
  managed?: { allow?: readonly string[]; deny?: readonly string[] };
  sandbox?: GatewaySessionSdkConfig["sandbox"];
  explicit: Pick<GatewaySessionContext, "allowedTools" | "disallowedTools">;
  tools: readonly PilotDeckToolDefinition[];
}): Set<string> {
  const blocked = new Set<string>();
  const restrict = (policy: { allow?: readonly string[]; deny?: readonly string[] } | undefined) => {
    if (!policy) return;
    for (const tool of input.tools) {
      if (policy.deny?.some((selector) => matchesToolSelector(tool.name, selector))) {
        blocked.add(tool.name);
      } else if (policy.allow?.length && !policy.allow.some((selector) => matchesToolSelector(tool.name, selector))) {
        blocked.add(tool.name);
      }
    }
  };
  restrict(input.organization);
  restrict(input.managed);

  if (input.explicit.allowedTools !== undefined || input.explicit.disallowedTools !== undefined) {
    const allowed = new Set(input.explicit.allowedTools ?? []);
    const denied = new Set(input.explicit.disallowedTools ?? []);
    for (const tool of input.tools) {
      if ((input.explicit.allowedTools !== undefined && !allowed.has(tool.name)) || denied.has(tool.name)) {
        blocked.add(tool.name);
      }
    }
  }

  const sandbox = input.sandbox;
  if (sandbox) {
    const hostBridge = (tool: PilotDeckToolDefinition) => tool.kind === "shell"
      || tool.kind === "mcp"
      || tool.kind === "custom"
      || tool.name === "execute_code"
      || tool.name === "agent"
      || tool.name.startsWith("task_");
    for (const tool of input.tools) {
      const denyHostBridge = sandbox.process === "deny" && hostBridge(tool);
      const denyFilesystem = sandbox.filesystem === "deny"
        ? tool.kind === "filesystem" || hostBridge(tool)
        : sandbox.filesystem === "read_only" && (
          tool.name === "write_file"
          || tool.name === "edit_file"
          || tool.name === "edit_notebook"
          || hostBridge(tool)
        );
      const denyNetwork = sandbox.network === "deny" && (tool.kind === "network" || hostBridge(tool));
      if (denyHostBridge || denyFilesystem || denyNetwork) blocked.add(tool.name);
    }
  }
  return blocked;
}

function matchesToolSelector(name: string, selector: string): boolean {
  return selector === "*"
    || selector === name
    || (selector.endsWith("*") && name.startsWith(selector.slice(0, -1)));
}

const HOSTED_USER_DIALOG_OWNER_TTL_MS = 5_000;

function createUserDialogStoreOptions(input: {
  store: GatewayUserDialogStore;
  projectRoot: string;
  pilotHome: string;
  sessionKey: string;
}) {
  const storeKey = Object.freeze({
    projectRoot: input.projectRoot,
    pilotHome: input.pilotHome,
    sessionId: input.sessionKey,
  });
  return {
    store: input.store,
    storeKey,
    ...(hasLiveUserDialogStore(input.store) ? {
      takeStoredAnswer: (requestId: string) => input.store.takeLiveAnswer!(storeKey, requestId),
    } : {}),
    ...(hasLiveUserDialogOwnerStore(input.store) ? {
      claimStoredOwner: async (requestId: string, ownerId: string) => {
        const claim = await input.store.claimLiveOwner!(storeKey, {
          requestId,
          ownerId,
          ttlMs: HOSTED_USER_DIALOG_OWNER_TTL_MS,
        });
        return claim.owned;
      },
      renewStoredOwner: (requestId: string, ownerId: string) => input.store.renewLiveOwner!(storeKey, {
        requestId,
        ownerId,
        ttlMs: HOSTED_USER_DIALOG_OWNER_TTL_MS,
      }),
      releaseStoredOwner: (requestId: string, ownerId: string) => input.store.releaseLiveOwner!(storeKey, {
        requestId,
        ownerId,
      }),
    } : {}),
  };
}

function hasLiveUserDialogStore(
  store: GatewayUserDialogStore,
): store is GatewayUserDialogStore & Required<Pick<GatewayUserDialogStore, "takeLiveAnswer">> {
  return typeof store.takeLiveAnswer === "function";
}

function hasLiveUserDialogOwnerStore(
  store: GatewayUserDialogStore,
): store is GatewayUserDialogStore & Required<Pick<
  GatewayUserDialogStore,
  "claimLiveOwner" | "renewLiveOwner" | "releaseLiveOwner"
>> {
  return Boolean(store.claimLiveOwner && store.renewLiveOwner && store.releaseLiveOwner);
}
