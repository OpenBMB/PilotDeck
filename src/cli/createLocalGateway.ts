import { logCaughtError } from "../composition/catchLogging.js";
import { RuntimeEntityStore } from "../agent/runtime/observation/EntityTracking.js";
import { validatePortAssembly } from "../composition/portAssembly.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { createRuntimeTraceEntitySource, createStoredRuntimeObservation } from "../agent/runtime/observation/TraceStore.js";
import { createEntityQuery, type EntityQueryAuthorizer } from "../composition/entityQuery.js";
import { createSessionEntitySource } from "../session/events/SessionEntitySource.js";
import { FileHistoryStore } from "../session/filesystem/FileHistoryStore.js";
import { createModelStatsEntitySource } from "../router/stats/ModelStatsEntitySource.js";
import { createCronEntitySource } from "../cron/storage/CronEntitySource.js";
import { resolveCronPaths } from "../cron/storage/CronPaths.js";
import { createAlwaysOnEntitySource } from "../always-on/storage/AlwaysOnEntitySource.js";
import { resolveAlwaysOnPaths } from "../always-on/storage/AlwaysOnPaths.js";
import { SessionExecutionTracking } from "../sandbox/SessionExecutionTracking.js";
import { randomUUID } from "node:crypto";
import { SopExecutionClient } from "../sop/execution/SopExecutionClient.js";
import { SopExecutionHost } from "../sop/execution/SopExecutionHost.js";
import { createSopNodeExecutor } from "../sop/execution/createSopNodeExecutor.js";
import { createSopExecutionTools } from "../sop/execution/sopExecutionTools.js";
import { SopInputCapture } from "../sop/execution/SopInputCapture.js";
import { createOwnerSopApprovalAuthority, type SopApprovalAuthority } from "../sop/execution/SopApprovalAuthority.js";
import { startLocalSopV4 } from "../sop/execution/localSopV4.js";
import { projectBindingEnvironment, projectForStaffDeckPrincipal } from '../pilot/staffdeck/projectBinding.js';
import {
  readFile as readFileAsync,
  realpath,
  rename as renameAsync,
  rm as rmAsync,
  stat as statAsync,
  mkdtemp,
} from "node:fs/promises";
import { resolve, join as joinPath, isAbsolute, relative, sep, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { SessionConfigOverrides } from "../always-on/runtime/SessionConfigOverrides.js";
import { readAgentProjectSessionPersistence } from "../session/storage/ProjectSessionStorage.js";
import type { AlwaysOnControlPort } from "../always-on/protocol/AlwaysOnControlPort.js";
import {
  type AgentRuntimeConfig,
  type AgentRuntimeDependencies,
  type AgentLoopRuntimeFactory,
  type AgentLoopSeedState,
  type AgentLoopRunner,
  type AgentLoopSidecarTransportObserver,
} from "../agent/index.js";
import {
  createStaffDeckSopAgentLoop,
  StaffDeckSopControlPlane,
} from "../sop/staffdeck/index.js";
import { createActiveRuntimeModelPorts } from "../composition/activeRuntimeModelPorts.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import {
  combineModuleAssemblyAssociations, readModuleAssemblyAssociation, validateModuleAssemblyAssociation, type ModuleAssemblyAssociation,
} from "./ModuleAssemblyAssociation.js";
import { createActiveRuntimeTextParsingPort } from "../composition/activeRuntimeTextParsing.js";
import { authenticateNativeStaffDeckAdmission, createNativeApprovalSessionResolver, readNativeInstallationOwner, readNativeSessionAdmission, readPilotDeckSessionAdmission } from "../composition/nativeApprovalSessionResolver.js";
import {
  createNodeAttachmentPort,
  type CompactionPort,
  type CompactionAutomaticTriggerObservation,
  type PromptCacheCoordinatorPort,
  type AttachmentPort,
} from "../context/index.js";
import type { PilotDeckLoadedPlugin } from "../extension/index.js";
import { isPilotDeckHookEvent } from "../extension/hooks/protocol/events.js";
import {
  InProcessGateway,
  type InProcessGatewayOptions,
  SessionRouter,
  GatewayAgentEventProjector,
  GatewayAgentEventTelemetryObserver,
  GatewayToolResultArtifactStore,
  GatewayManualCompactionCoordinator,
  GatewayTurnReplayStore,
  GatewayTurnTelemetryContextResolver,
  isGatewayMemoryDiagnosticsEnabled,
  logGatewayMemoryDiagnostic,
  summarizeCanonicalMessages,
  type Gateway,
  type GatewayCronController,
  type GatewayToolResultArtifactStorePort,
  type GatewayTrustedContextAuthorizer,
  type GatewayNativeArchiveAuthorizer,
  FileRunRegistry,
  type RunRegistryPort,
} from "../gateway/index.js";
import {
  createGatewayNativeSessionCatalog,
  type GatewayNativeSessionStorageAdapter,
} from "../gateway/storage/NativeSessionStorageAdapter.js";
import type { GatewayUserDialogStore } from "../gateway/user-dialog/GatewayUserDialogStore.js";
import { DialogGatewayError } from "../gateway/dialog/errors.js";
import type { UploadLifecyclePort } from "../gateway/dialog/UploadLifecyclePort.js";
import {
  type McpRuntimeFactory,
} from "../mcp/index.js";
import {
  NativeSessionModelSelectionPolicy,
  NativeSessionModelSelectionPort,
  flattenToolResultBlockText,
  type CanonicalMessage,
  type ModelRuntime,
  type ModelInvocationProvider,
} from "../model/index.js";
import {
  type InteractionProfileName,
} from "../interaction/index.js";
import type { RouterSessionStateProvider } from "../router/index.js";
import type { RouterSessionCustomRouterPort } from "../router/index.js";
import type { RouterProviderHealthPort } from "../router/index.js";
import type { LspServicePort } from "../lsp/index.js";
import {
  ensureWritableDirectory,
  resolveProjectStorageId,
  updatePilotLocalSettings,
  validatePilotSdkSessionSettings,
  validatePilotSdkSettingSources,
  PilotSdkSessionSettingsError,
  type PilotProxyConfig,
  type PilotSdkSessionSettings,
} from "../pilot/index.js";
import { createPilotConfigStoreSync, type PilotConfigStore } from "../pilot/config/PilotConfigStore.js";
import { redactConfig } from "../pilot/config/redact.js";
import type { PilotConfigSnapshot } from "../pilot/config/types.js";
import {
  ContentAddressedWorkspaceSnapshotRecorder,
  createWorkspaceSnapshotProvider,
  resolveWorkspaceSnapshotConfig,
  JsonlInvocationLogSink,
  resolveInvocationStorageConfig,
  type ModelInvocationLogSink,
} from "../storage/index.js";
import {
  createProjectSessionDataPlane,
  ProjectSessionWriteCoordinator,
  type ProjectSessionDataPlane,
  type ProjectSessionForkPort,
  type ProjectSessionPersistenceProvider,
  type ProjectSessionReplacementPort,
  type ProjectSessionStorageProvider,
  type SessionCatalogPort,
  type SessionSearchPort,
  type SessionTitlePort,
  sanitizeSessionIdForPath,
  JsonlTranscriptWriter,
  InMemoryTranscriptWriter,
  replayTranscriptEntries,
} from "../session/index.js";
import { readAgentProjectSessionTranscript } from "../session/storage/ProjectSessionStorage.js";
import { SessionMetadataStore } from "../session/metadata/SessionMetadataStore.js";
import type { GatewaySessionMetadataInput } from "../gateway/protocol/types.js";
import {
  type ExecutionWorldBundle,
  type SandboxMode,
} from "../tool/index.js";
import type {
  PilotDeckToolDefinition,
} from "../tool/index.js";
import type { SessionExecutionHandle, SessionExecutionProvider, SessionIsolationPolicy } from "../sandbox/SessionExecutionProvider.js";
import { GatewayAttachmentTurnComposer } from "../gateway/dialog/GatewayAttachmentTurnComposer.js";
import { AttachmentResolver } from "../context/attachments/AttachmentResolver.js";
import {
  SkillManager,
  migrateLegacyBundledSkillCopies,
  type SkillManagementPort,
} from "../extension/skills/index.js";
import {
  createSkillManagementPort,
  isDisabledModuleBinding,
  isExternalModuleBinding,
  readSelectedPortAssembly,
} from "../composition/index.js";
import { createRuntimeHostCapabilityProvider } from "../composition/publicHostRuntimeAdapter.js";
import { createNativeSopAuthorityReader } from "../composition/nativeSopAuthority.js";
import { createKnowledgeAgentTools } from "../composition/knowledgeAgentTools.js";
import { createSopCapabilityAuthorityPort } from "../composition/sopCapabilityAuthority.js";
import type { PublicHostCapabilityProvider } from "../composition/nativeHostCapabilityProvider.js";
import { createPublicApprovalBridge, type PublicApprovalBridge, type PublicApprovalSessionResolver } from "../composition/publicApprovalBridge.js";
import { getPilotDeckInstallCommand } from "../mcp/runtime/projectMcpSpec.js";
import { isPathWithinRoot } from "../tool/builtin/filesystem/pathSafety.js";
import { ExtensionWatchManager, type ExtensionWatchEvent } from "./ExtensionWatchManager.js";
import {
  type TelemetryClient,
  type TelemetryObserverRegistry,
} from "../telemetry/index.js";
import { LocalGatewayBootResources } from "./LocalGatewayBootResources.js";
import { readPositiveIntegerEnv, resolveLocalGatewayBootConfig } from "./LocalGatewayBootConfig.js";
import {
  createAgentLoopDeploymentFactory,
  createAgentLoopBindingFactory,
  resolveAgentLoopDeploymentProfile,
} from "./AgentLoopDeploymentProfile.js";
import { GatewaySessionModelBundle } from "./GatewaySessionModelBundle.js";
import { listModelCatalog } from "../gateway/dialog/modelCatalog.js";
import { streamModelInvocation, finalizeModelInvocation } from "../agent/modules/llm/modelInvocationStream.js";
import { GatewaySessionHistoryBundle } from "./GatewaySessionHistoryBundle.js";
import { nextSessionExecutionBinding, retargetExecutionSnapshot } from "../sandbox/SessionExecutionStorage.js";
import { GatewayDialogBundle } from "./GatewayDialogBundle.js";
import type { ProjectContextStorageBundleOptions } from "./ProjectContextStorageBundle.js";
import type { ProjectMemoryProviderFactory } from "./ProjectMemoryBundle.js";
import { GatewayCommandCatalogBundle } from "./GatewayCommandCatalogBundle.js";
import { GatewayRuntimeRefreshBundle } from "./GatewayRuntimeRefreshBundle.js";
import { GatewayTelemetryBundle } from "./GatewayTelemetryBundle.js";
import { ProjectMemoryMaintenanceController } from "./ProjectMemoryMaintenanceController.js";
import { ProjectRuntimeRegistry } from "./ProjectRuntimeRegistry.js";
import { PluginContributionAuthority } from "./PluginContributionAuthority.js";
import { createNativePluginDeletionCoverage } from "./NativePluginDeletionCoverage.js";
import {
  GatewaySubagentRuntimeBundle,
  type GatewaySubagentContinuations,
} from "./GatewaySubagentRuntimeBundle.js";

export type CreateLocalGatewayOptions = {
  /** Host authorization for entity queries outside the boot project. Never a wire callback. */
  entityQueryAuthorizer?: EntityQueryAuthorizer;
  /** Original process-local store shared with host-owned automation producers. */
  entityStore?: RuntimeEntityStore;
  projectRoot?: string;
  pilotHome?: string;
  /** Injected host clock for deterministic lifecycle and retention tests. */
  now?: () => Date;
  /** Read-only skills shipped with this PilotDeck build. Auto-discovered when omitted. */
  builtinSkillsRoot?: string;
  env?: Record<string, string | undefined>;
  sopApprovalAuthority?: SopApprovalAuthority;
  /** Original session authority must provide the verified cross-host binding; no external-ID inference. */
  resolveStaffDeckApprovalSession?: PublicApprovalSessionResolver;
  /** Host-injected provider request/response audit sink. */
  invocationLogSink?: ModelInvocationLogSink;
  permissionMode?: AgentRuntimeConfig["permissionMode"];
  /** Maximum time an interactive permission request may wait for a host answer. */
  permissionTimeoutMs?: number;
  /** Maximum time an interactive question may wait for a host answer. */
  elicitationTimeoutMs?: number;
  /**
   * Explicit provider profile for approval and user-question interaction.
   * Takes precedence over the project config; `autoElicitation` remains a
   * compatibility alias for `headless` when this option is omitted.
   */
  interactionProfile?: InteractionProfileName;
  /** Tools merged into every per-project ToolRegistry. */
  extraTools?: PilotDeckToolDefinition[];
  /**
   * Gateway-host-only organization policy. It is deliberately not part of
   * the SDK wire schema: a remote client may request narrower session rules,
   * but can never install or relax this host-owned restriction.
   */
  organizationPolicy?: GatewayOrganizationPolicy;
  /** Host-owned authorization for SDK trusted context; never supplied by the SDK client. */
  trustedContextAuthorizer?: GatewayTrustedContextAuthorizer;
  /** Host-owned authorization for native transcript projections. */
  nativeArchiveAuthorizer?: GatewayNativeArchiveAuthorizer;
  /** Optional max age for filesystem-backed native archive artifacts. */
  nativeArchiveRetentionMs?: number;
  /** Optional durable run registry; defaults to a file under the Gateway home. */
  runRegistry?: RunRegistryPort;
  automationAssemblySource?: { getModuleAssemblySnapshot(): ModuleAssemblyAssociation };
  /**
   * Host-owned layout for persistent native session files. The adapter is
   * evaluated only by this Gateway process; SDK clients cannot provide or
   * override it. Omit it to retain the historical project JSONL layout.
   */
  nativeSessionStorage?: GatewayNativeSessionStorageAdapter;
  /**
   * Optional host-owned persistence for pending SDK generic dialogs. It is
   * never configurable through the SDK wire and does not revive a stopped
   * AgentLoop; it gives independently running Gateway hosts a common durable
   * dialog discovery surface.
   */
  userDialogStore?: GatewayUserDialogStore;
  /** Per-sessionKey config overrides (cwd / permissionMode). */
  sessionOverrides?: SessionConfigOverrides;
  /** Optional Cron runtime controller exposed through Gateway management methods. */
  cron?: GatewayCronController;
  /** Application-selected manager for browser sessions; no local fallback is invented. */
  managerBrowsers?: InProcessGatewayOptions["managerBrowsers"];
  /**
   * Additional directories the agent is allowed to read/write outside of `projectRoot`.
   * Passed to PermissionContext so `pathSafety` accepts paths within these roots.
   */
  additionalWorkingDirectories?: string[];
  /**
   * @internal Testing hook — replaces the production `createModelRuntime`
   * call when present. Tests can return a fake `ModelRuntime` (e.g. a scripted
   * stream) so the rest of the wiring (Router, Tools, Context, AgentLoop) runs
   * end-to-end against a deterministic transport. NOT part of the public API.
   */
  __testModelFactory?: (snapshot: PilotConfigSnapshot) => ModelRuntime;
  /** @internal Narrow session-config override for production-path Gateway tests. */
  __testAgentConfigOverrides?: Pick<AgentRuntimeConfig, "maxContextMessages">;
  /** @internal Deterministic subagent identities for production-path tests. */
  __testSubagentIdFactory?: () => string;
  /** @internal Test-only observer for native Context automatic-compaction triggers. */
  __testOnAutomaticCompactionTrigger?: (observation: CompactionAutomaticTriggerObservation) => void;
  /** Application-selected model invocation providers for each project generation. */
  modelInvocationProviderFactory?: (snapshot: PilotConfigSnapshot) => readonly ModelInvocationProvider[];
  /** Application-selected project execution-world provider. */
  executionWorldBundleFactory?: (input: {
    projectRoot: string;
    now: () => Date;
    sandboxMode: SandboxMode;
  }) => ExecutionWorldBundle;
  /** Application-selected provider for per-session isolated execution worlds. */
  sessionExecutionProvider?: SessionExecutionProvider;
  /** Stable host root for per-session persistent workspace/home/tmp directories. */
  sessionExecutionStorageRoot?: string;
  /** Host-only resource limits for each isolated session. */
  sessionIsolationPolicy?: SessionIsolationPolicy;
  /** Explicit host requirements; omission preserves legacy behavior without isolation certification. */
  requiredSessionExecutionCapabilities?: readonly string[];
  /** Application-selected MCP runtime provider factory. */
  mcpRuntimeFactory?: McpRuntimeFactory;
  /** Application-selected context I/O providers for each project generation. */
  contextStorage?: ProjectContextStorageBundleOptions;
  /** Application-selected project memory provider for each project generation. */
  memoryProviderFactory?: ProjectMemoryProviderFactory;
  /** Application-selected compaction provider for each project generation. */
  compactionProviderFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    now: () => Date;
  }) => CompactionPort | undefined;
  /** Application-selected prompt-cache generation provider for each project generation. */
  promptCacheCoordinatorFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    now: () => Date;
  }) => PromptCacheCoordinatorPort | undefined;
  /** Application-selected session-title provider for each project generation. */
  sessionTitleProviderFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    modelRuntime: ModelRuntime;
    now: () => Date;
  }) => SessionTitlePort | undefined;
  /** Application-selected project-generation LSP capability provider. */
  lspServiceFactory?: (input: { projectRoot: string; now: () => Date }) => LspServicePort;
  /** Application-owned volatile routing state retained across generation reloads. */
  routerSessionState?: RouterSessionStateProvider;
  /** Application-selected per-generation session custom-router provider. */
  routerSessionCustomRouterFactory?: () => RouterSessionCustomRouterPort;
  /** Application-selected per-generation Router provider-health policy. */
  routerProviderHealthFactory?: (input: { now: () => number }) => RouterProviderHealthPort;
  /** Application-selected frozen builtin plugin contribution set. */
  builtinPlugins?: PilotDeckLoadedPlugin[];
  /** @deprecated Use `modelInvocationProviderFactory`. */
  __testModelInvocationProviderFactory?: (snapshot: PilotConfigSnapshot) => readonly ModelInvocationProvider[];
  /** @deprecated Use `executionWorldBundleFactory`. */
  __testExecutionWorldBundleFactory?: (input: {
    projectRoot: string;
    now: () => Date;
    sandboxMode: SandboxMode;
  }) => ExecutionWorldBundle;
  /** @deprecated Use `mcpRuntimeFactory`. */
  __testMcpRuntimeFactory?: McpRuntimeFactory;
  /** @deprecated Use `contextStorage`. */
  __testContextStorage?: ProjectContextStorageBundleOptions;
  /** @deprecated Use `builtinPlugins`. */
  __testBuiltinPlugins?: PilotDeckLoadedPlugin[];
  /**
   * Application-selected external AgentLoop runtime. It receives the
   * capability-only contract required by a sidecar or other provider.
   */
  agentLoopFactory?: AgentLoopRuntimeFactory;
  /** Optional live observer for the selected stdio/TCP AgentLoop deployment. */
  agentLoopTransportObserver?: AgentLoopSidecarTransportObserver;
  /** @internal Test hook for exercising the complete Gateway with an external AgentLoop transport. */
  __testAgentLoopFactory?: (input: {
    config: AgentRuntimeConfig;
    dependencies: AgentRuntimeDependencies;
    seedState?: AgentLoopSeedState;
  }) => AgentLoopRunner;
  /** @internal Test hook for asserting rollback after both filesystem watchers are active. */
  __testFailAfterBootstrapWatchers?: () => void;
  /** @internal Test-only observation of the exact published session assembly inventory. */
  __testObserveModuleAssemblyRecords?: (records: readonly ModuleAssemblyRecord[]) => void;
  /** @internal Test-only capture of the original selected record before inventory publication. */
  __testObserveSelectedModuleAssemblyRecord?: (record: ModuleAssemblyRecord) => void;
  /** @internal Test-only notification that an unpublished session registry was disposed. */
  __testOnSessionToolRegistryDispose?: () => void;
  /**
   * Fallback project root used as the agent cwd when no explicit
   * `projectKey` is provided (e.g. IM channels without a bound project).
   * Defaults to `projectRoot` when omitted; server mode should set this
   * to `pilotHome` so IM sessions land in the general workspace instead
   * of the gateway process's cwd.
   */
  fallbackProjectRoot?: string;
  /** @deprecated Use `interactionProfile: "headless"`. */
  autoElicitation?: boolean;
  telemetry?: TelemetryClient;
  /**
   * Read-only durable-session query provider. The local Gateway selects the
   * JSONL provider when omitted; callers may supply a compatible catalog.
   */
  sessionCatalog?: SessionCatalogPort;
  sessionForkPort?: ProjectSessionForkPort;
  sessionReplacementPort?: ProjectSessionReplacementPort;
  sessionSearch?: SessionSearchPort;
  /** Application-owned session data plane, resolved once before consumer composition. */
  sessionDataPlane?: ProjectSessionDataPlane;
  /** Application-selected backend for project-session events and projection caches. */
  persistenceProvider?: ProjectSessionPersistenceProvider;
  /** @deprecated Use persistenceProvider and independent session ports. */
  storageProvider?: ProjectSessionStorageProvider;
  /**
   * Application-selected attachment I/O provider for Gateway turn composition.
   * The provider only reads declared attachment paths; AttachmentResolver keeps
   * MIME, size, and model-visible projection policy.
   */
  attachmentPort?: AttachmentPort;
  /**
   * Application-selected upload lifecycle provider for browser artifacts.
   * The provider owns upload admission, retention, cleanup, and attachment
   * leases; Gateway only consumes the resolved lease projection.
   */
  uploadLifecycle?: UploadLifecyclePort;
  /**
   * Application-selected advisory store for large Gateway tool-result previews.
   * It participates only in live event projection and never replaces the
   * Session transcript or turn terminal owner.
   */
  toolResultArtifactStore?: GatewayToolResultArtifactStorePort;
};

/**
 * Organization policy available to a Gateway embedding host. Permission,
 * model, tool, source, and token-cap fields are restrictive. Session defaults
 * and enforced settings are host-owned non-secret settings applied only while
 * an SDK session is constructed; remote callers cannot install or relax them.
 */
export type GatewayOrganizationPolicy = {
  permissions?: {
    deny?: string[];
    ask?: string[];
    /** The only permitted mode change because it only narrows execution. */
    defaultMode?: "plan";
    /** A host policy may disable prompting but can never enable it. */
    canPrompt?: false;
  };
  /**
   * Gateway-host model allow/deny policy. Entries are exact `provider/model`,
   * `provider/*`, or `*`; this policy never carries provider credentials.
   */
  models?: {
    allow?: string[];
    deny?: string[];
  };
  /**
   * Host-only provider and credential restrictions. Provider IDs and origins
   * are evaluated before a model request. Credential source labels describe
   * only host-local provenance, never a key value or variable name.
   */
  providers?: {
    /** Exact provider IDs from the resolved Gateway model config. */
    allow?: string[];
    deny?: string[];
    /** Exact normalized HTTP(S) origins, for example `https://api.example`. */
    origins?: {
      allow?: string[];
      deny?: string[];
    };
    credentials?: {
      allow?: Array<"environment" | "literal" | "provider_default">;
      deny?: Array<"environment" | "literal" | "provider_default">;
    };
  };
  /**
   * Host-only model-visible tool policy. Entries are an exact tool name, a
   * `prefix*` selector, or `*`. An explicit allow list narrows the surface;
   * deny always wins. This policy never registers, grants, or executes a
   * tool; it only removes already-resolved tools from every session.
   */
  tools?: {
    allow?: string[];
    deny?: string[];
  };
  /**
   * Host-only restrictions over Gateway-owned SDK settings layers. This lets
   * an embedding host reject a remote request to load an untrusted source
   * without exposing its filesystem or configuration contents.
   */
  settingSources?: {
    allow?: Array<"managed" | "user" | "project" | "local">;
    deny?: Array<"managed" | "user" | "project" | "local">;
  };
  /**
   * Host-owned turn ceilings. They are applied by the Gateway when a turn is
   * submitted and cannot be raised by an SDK caller.
   */
  limits?: {
    maxTurns?: number;
    /** Non-negative cap for agent-tool fork depth; zero disables forks. */
    maxSubagentDepth?: number;
  };
  /**
   * Host-owned SDK settings controls. `sessionDefaults`,
   * `managedSessionSettings`, `sessionDefaultSources`, and
   * `enforcedSessionSettings` use the same
   * narrow, non-secret session overlay; none is serialized on the SDK wire
   * and none can configure credentials, plugins, paths, tools, or permission
   * grants.
   */
  settings?: {
    canUpdateLocalSettings?: false;
    /** Positive token ceilings; a host policy can only lower SDK values. */
    maxContextTokens?: number;
    maxOutputTokens?: number;
    /** Non-negative thinking-token ceiling; zero disables thinking. */
    maxThinkingTokens?: number;
    /** Positive subagent timeout ceiling; it also supplies the host default. */
    maxSubagentTimeoutMs?: number;
    /** Applied below selected Gateway-local sources and SDK session settings. */
    sessionDefaults?: PilotSdkSessionSettings;
    /**
     * Gateway-host-only contents of the selectable `managed` source. It is
     * never serialized to, read by, or supplied by an SDK client.
     */
    managedSessionSettings?: PilotSdkSessionSettings;
    /** Gateway-local source layers applied to every marked SDK session. */
    sessionDefaultSources?: Array<"managed" | "user" | "project" | "local">;
    /**
     * Applied after selected sources and all SDK session settings. It also
     * overrides an SDK `model`, `fallbackModel`, and thinking update for the
     * marked session, while organization token caps remain final.
     */
    enforcedSessionSettings?: PilotSdkSessionSettings;
  };
};

type RestrictivePermissionPolicy = {
  deny: string[];
  ask: string[];
  defaultMode?: "plan";
  canPrompt?: false;
};

export type ResolvedGatewayOrganizationPolicy = {
  permissions?: RestrictivePermissionPolicy;
  models?: RestrictiveModelPolicy;
  providers?: RestrictiveProviderPolicy;
  tools?: RestrictiveToolPolicy;
  settingSources?: RestrictiveSettingSourcePolicy;
  limits?: RestrictiveTurnLimitPolicy;
  settings?: RestrictiveSettingsPolicy;
};

type RestrictiveModelPolicy = {
  allow: string[];
  deny: string[];
};

type ProviderCredentialSource = "environment" | "literal" | "provider_default";

type RestrictiveProviderPolicy = {
  allow: string[];
  deny: string[];
  origins: {
    allow: string[];
    deny: string[];
  };
  credentials: {
    allow: ProviderCredentialSource[];
    deny: ProviderCredentialSource[];
  };
};

type RestrictiveToolPolicy = {
  allow: string[];
  deny: string[];
};

type RestrictiveSettingSourcePolicy = {
  allow: Array<"managed" | "user" | "project" | "local">;
  deny: Array<"managed" | "user" | "project" | "local">;
};

type RestrictiveTurnLimitPolicy = {
  maxTurns?: number;
  maxSubagentDepth?: number;
};

type RestrictiveSettingsPolicy = {
  canUpdateLocalSettings?: false;
  maxContextTokens?: number;
  maxOutputTokens?: number;
  maxThinkingTokens?: number;
  maxSubagentTimeoutMs?: number;
  sessionDefaults?: PilotSdkSessionSettings;
  managedSessionSettings?: PilotSdkSessionSettings;
  sessionDefaultSources?: Array<"managed" | "user" | "project" | "local">;
  enforcedSessionSettings?: PilotSdkSessionSettings;
};

export type SubsystemUpdate = {
  extraTools: PilotDeckToolDefinition[];
  sessionOverrides?: SessionConfigOverrides;
  cron?: GatewayCronController;
  alwaysOnControl?: AlwaysOnControlPort;
};

export function resolveBrowserUseOutputDir(input: {
  pilotHome: string;
  projectRoot: string;
  sessionKey: string;
}): string {
  const projectId = resolveProjectStorageId(input.projectRoot, input.pilotHome);
  const sessionId = sanitizeSessionIdForPath(input.sessionKey);
  return ensureWritableDirectory({
    preferredDir: joinPath(input.pilotHome, "browser_screenshots", projectId, sessionId),
    fallbackDir: joinPath(input.pilotHome, "runtime", "browser_screenshots", projectId, sessionId),
    purpose: "browser-use",
  }).dir;
}

export type CreateLocalGatewayResult = {
  getRootModuleAssemblySnapshot(): ModuleAssemblyAssociation;
  getModuleAssemblySnapshot(): ModuleAssemblyAssociation;
  /** Exact selected module records retained by the Gateway composition owner. */
  readonly moduleAssemblyRecords: readonly ModuleAssemblyRecord[];
  ready: Promise<void>;
  prepareA2AServerSession: (input: { sessionKey: string; projectKey: string; workspaceCwd: string; skills: readonly string[] }) => Promise<{ sessionKey: string }>;
  loadAcpSession: (input: import("./ProjectRuntimeRegistry.js").AcpSessionPreparationInput & {
    workspaceCwd: string; channelKey: import("../gateway/protocol/types.js").GatewayChannelKey;
  }) => Promise<import("./ProjectRuntimeRegistry.js").AcpSessionPreparationResult & {
    messages: import("../model/protocol/canonical.js").CanonicalMessage[];
  }>;
  prepareAcpSession: (input: import("./ProjectRuntimeRegistry.js").AcpSessionPreparationInput & {
    workspaceCwd: string;
    channelKey: import("../gateway/protocol/types.js").GatewayChannelKey;
  }) => Promise<import("./ProjectRuntimeRegistry.js").AcpSessionPreparationResult>;
  gateway: Gateway;
  sopControl: StaffDeckSopControlPlane;
  configStore: PilotConfigStore;
  registry: ProjectRuntimeRegistry;
  /** Application-owned registration point for live, non-durable telemetry observers. */
  telemetryObservers: TelemetryObserverRegistry;
  sessionDataPlane: ProjectSessionDataPlane;
  dispose: () => void | Promise<void>;
  bindServer: (server: { broadcastNotification(name: string, payload?: unknown): void }) => void;
  /**
   * Returns true when at least one interactive (non-background) turn is
   * in flight for `projectKey`.  Used by AlwaysOnManager to feed the
   * `agent_busy` gate with real session data.
   */
  isProjectBusy: (projectKey: string) => boolean;
  /**
   * Replace subsystem-owned tools, session overrides, and cron controller.
   * Called by the server command after tearing down and rebuilding
   * AlwaysOnManager / CronManager in response to a config change.
   */
  updateSubsystems: (update: SubsystemUpdate) => void;
  getPublicHostCapabilities: (principal?: import('../composition/nativeHostCapabilityProvider.js').PublicHostPrincipal) => PublicHostCapabilityProvider;
  getPublicApprovals: () => PublicApprovalBridge;
};

export function createLocalGateway(options: CreateLocalGatewayOptions = {}): CreateLocalGatewayResult {
  const bootConfig = resolveLocalGatewayBootConfig(options);
  const moduleAssemblyRecords = [...localGatewayAssemblyRecords({ ...bootConfig, runRegistry: options.runRegistry })];
  options = { ...options, requiredSessionExecutionCapabilities: Object.freeze([...(options.requiredSessionExecutionCapabilities ?? [])]) };
  const entityStore = options.entityStore ?? new RuntimeEntityStore();
  const executionTracking = options.sessionExecutionProvider ? new SessionExecutionTracking(entityStore) : undefined;
  if (options.nativeArchiveRetentionMs !== undefined
    && (!Number.isSafeInteger(options.nativeArchiveRetentionMs) || options.nativeArchiveRetentionMs <= 0)) {
    throw new TypeError("nativeArchiveRetentionMs must be a positive safe integer.");
  }
  const {
    env,
    projectRoot,
    pilotHome,
    builtinSkillsRoot,
    fallbackProjectRoot,
    permissionMode,
    permissionTimeoutMs,
    elicitationTimeoutMs,
  } = bootConfig;
  const workspaceSnapshotConfig = resolveWorkspaceSnapshotConfig(env);
  const invocationStorageConfig = resolveInvocationStorageConfig(env);
  const invocationLogSink = options.invocationLogSink
    ?? (invocationStorageConfig ? new JsonlInvocationLogSink(invocationStorageConfig) : undefined);
  const workspaceSnapshotRecorder = workspaceSnapshotConfig
    ? new ContentAddressedWorkspaceSnapshotRecorder(workspaceSnapshotConfig)
    : undefined;
  const workspaceSnapshotProvider = workspaceSnapshotConfig
    ? createWorkspaceSnapshotProvider(workspaceSnapshotConfig)
    : undefined;
  const organizationPolicy = normalizeGatewayOrganizationPolicy(options.organizationPolicy);
  const sessionOverrides = options.sessionOverrides ?? new SessionConfigOverrides();
  const deploymentProfile = resolveAgentLoopDeploymentProfile({ env, cwd: projectRoot });
  const configuredAgentLoopFactory = options.agentLoopFactory ?? createAgentLoopDeploymentFactory(
    deploymentProfile,
    { transportObserver: options.agentLoopTransportObserver },
  );
  let registry!: ProjectRuntimeRegistry;
  const agentLoopFactory: AgentLoopRuntimeFactory = (input) => {
    const sop = input.config.staffDeckSop;
    const bindingFactory = createAgentLoopBindingFactory(input.config.agentLoopBinding, {
      transportObserver: options.agentLoopTransportObserver,
    });
    const selectedFactory = bindingFactory ?? configuredAgentLoopFactory;
    if (sop && input.config.isSubagent !== true) {
      const knowledge = registry.resolve(input.config.cwd).snapshot.config.modules?.knowledge;
      const authority = sop.hostAdapter !== 'pilotdeck' && isExternalModuleBinding(knowledge) && knowledge.implementationId === "staffdeck.knowledge"
        && knowledge.contract === "staffdeck.knowledge/v1" && knowledge.credentialEnv && knowledge.agentId
        && knowledge.agentId === sop.discoveryAgentId && sop.discoveryEndpoint
        && new URL(knowledge.endpoint).origin === new URL(sop.discoveryEndpoint).origin
        ? createSopCapabilityAuthorityPort(knowledge) : undefined;
      return createStaffDeckSopAgentLoop(input, sop, selectedFactory, authority);
    }
    return selectedFactory(input);
  };
  const sessionDataPlane = options.sessionDataPlane ?? createProjectSessionDataPlane({
    projectId: projectRoot,
    observation: new RuntimeObservation({ projectId: projectRoot }, entityStore),
    ...(options.persistenceProvider ? { persistenceProvider: options.persistenceProvider } : {}),
    ...(options.storageProvider ? { storageProvider: options.storageProvider } : {}),
    ...(options.sessionCatalog ? { catalog: options.sessionCatalog } : {}),
    ...(options.sessionForkPort ? { fork: options.sessionForkPort } : {}),
    ...(options.sessionReplacementPort ? { replacement: options.sessionReplacementPort } : {}),
    ...(options.sessionSearch ? { search: options.sessionSearch } : {}),
  });
  const dataPlaneAssembly = readModuleAssemblyAssociation(sessionDataPlane);
  const replacementTransactionOwner = { instanceId: randomUUID(), pid: process.pid };
  const replacementRecovery = sessionDataPlane.replacement.recover({ pilotHome });
  if (replacementRecovery.committed > 0 || replacementRecovery.rolledBack > 0) {
    // eslint-disable-next-line no-console
    console.log(
      `[pilotdeck] Recovered last-turn replacements: committed=${replacementRecovery.committed} ` +
      `rolledBack=${replacementRecovery.rolledBack}.`,
    );
  }
  for (const failure of replacementRecovery.failures) {
    // Keep the backup/journal in place so a later startup can retry safely.
    // eslint-disable-next-line no-console
    console.warn(
      `[pilotdeck] Could not recover replacement transaction for ${failure.scope}: ${failure.message}`,
    );
  }
  const legacySkillMigration = migrateLegacyBundledSkillCopies({ pilotHome, builtinSkillsRoot });
  if (legacySkillMigration.migrated.length > 0) {
    // eslint-disable-next-line no-console
    console.log(
      `[pilotdeck] Activated bundled skills directly; moved ${legacySkillMigration.migrated.length} ` +
      `unchanged legacy ${legacySkillMigration.migrated.length === 1 ? "copy" : "copies"} to ` +
      `${joinPath(pilotHome, "skill-backups", "legacy-bundled-v1")}.`,
    );
  }
  for (const failure of legacySkillMigration.failures) {
    // eslint-disable-next-line no-console
    console.warn(`[pilotdeck] Could not migrate legacy skill '${failure.slug}': ${failure.message}`);
  }
  const now = options.now ?? (() => new Date());
  const sessionCatalog = options.sessionCatalog
    ?? (options.nativeSessionStorage
      ? createGatewayNativeSessionCatalog(options.nativeSessionStorage)
      : sessionDataPlane.catalog);
  const telemetryBundle = new GatewayTelemetryBundle({
    observation: new RuntimeObservation({ projectId: projectRoot, sessionId: "$project" }, entityStore),
    env,
    pilotHome,
    telemetry: options.telemetry,
  });
  const telemetryObservers = telemetryBundle.observers;
  const telemetry = telemetryBundle.client;
  const bootResources = new LocalGatewayBootResources({
    observation: new RuntimeObservation({ projectId: projectRoot, sessionId: "$project", operationId: randomUUID() }, entityStore),
    warn: (message, error) => console.warn(message, error),
  });
  bootResources.ownTelemetry(telemetryBundle);
  try {
  const attachmentPort = options.attachmentPort ?? createNodeAttachmentPort();
  const subagentRuntime = new GatewaySubagentRuntimeBundle({
    uuid: options.__testSubagentIdFactory,
    onCleanupError: (error) => {
      console.warn("[pilotdeck] failed to clean up continuable subagent resources:", error);
    },
  });
  bootResources.ownSubagentRuntime(subagentRuntime);
  const liveAgents = subagentRuntime.agents;
  const continuations: GatewaySubagentContinuations = subagentRuntime.continuations;
  let router: SessionRouter | undefined;
  const extensionWatchManager = new ExtensionWatchManager({
    pilotHome,
    builtinSkillsRoot,
    onChange: (event) => {
      handleExtensionWatchEvent(event, registry, router);
    },
    onError: (scope, error) => {
      // eslint-disable-next-line no-console
      console.warn(
        `[pilotdeck] Extension watcher failed for ${describeExtensionScope(scope)}:`,
        error.message,
      );
    },
  });
  const sessionExecutions = new Map<string, SessionExecutionHandle>();
  const configStore = createPilotConfigStoreSync({ projectRoot, env });
  const sopBinding = configStore.getSnapshot().config.modules?.sop;
  const v4Binding = sopBinding && "contract" in sopBinding && sopBinding.contract === "sop.lifecycle/v4" ? sopBinding : undefined;
  const endpoint = v4Binding?.endpoint ?? env.PILOTDECK_SOP_V4_ENDPOINT;
  const token = v4Binding ? env[v4Binding.credentialEnv!] : env.SOP_V4_HOST_TOKEN;
  if (env.PILOTDECK_SOP_V4_ENDPOINT && ((v4Binding && new URL(v4Binding.endpoint).href !== new URL(env.PILOTDECK_SOP_V4_ENDPOINT).href)
    || (sopBinding && !v4Binding))) throw new Error("SOP v4 environment conflicts with modules.sop");
  if (v4Binding && env.SOP_V4_HOST_TOKEN && env.SOP_V4_HOST_TOKEN !== token) throw new Error("SOP v4 credential environment conflict");
  if (endpoint && !token) throw new Error("SOP v4 host credential is required");
  const sopApprovalAuthority = options.sopApprovalAuthority ?? ((v4Binding?.approval?.provider === "pilotdeck" || (!v4Binding && endpoint))
    ? createOwnerSopApprovalAuthority({ databasePath: env.DATABASE_PATH || joinPath(pilotHome, "auth.db"), jwtSecret: env.JWT_SECRET }) : undefined);
  const sopExecutionClient = endpoint
    ? new SopExecutionClient(endpoint, token ?? "", async (scope, definitions, model) => {
      for (const definition of definitions) for (const node of definition.nodes as import("../sop/execution/SopExecutionClient.js").SopJson[]) {
        await validateSopBinding(scope, node, model);
      }
    }, v4Binding?.timeoutMs) : undefined;
  async function validateSopBinding(scope: string, node: import("../sop/execution/SopExecutionClient.js").SopJson, fallback?: import("../sop/execution/SopExecutionClient.js").SopJson): Promise<void> {
    if (node.type === "approval" && !sopApprovalAuthority) throw new Error("SOP_APPROVAL_UNAVAILABLE: configure a host approval authority");
    const runtime = registry.resolve(scope);
    const selection = (node.model ?? fallback ?? runtime.snapshot.config.agent.model) as { provider: string; model: string };
    registry.assertSdkModelAllowed("sop-v4-preflight", selection, scope);
    runtime.model.getCapabilities(selection.provider, selection.model);
    const modules = runtime.snapshot.config.modules;
    const requestedTools = ["structured_output", ...(node.tools as string[] ?? [])];
    const knowledgeTools = requestedTools.some(tool => tool.startsWith("knowledge_")) && isExternalModuleBinding(modules?.knowledge)
      ? await createKnowledgeAgentTools(modules.knowledge, { scope: { kind: "operation", id: `sop-preflight:${scope}` } }) : [];
    if (knowledgeTools.selection) {
      options.__testObserveSelectedModuleAssemblyRecord?.(knowledgeTools.selection.record);
      moduleAssemblyRecords.push(knowledgeTools.selection.record);
    }
    for (const tool of requestedTools) {
      if (tool === "read_skill" && isDisabledModuleBinding(modules?.skills)) throw new Error(`SOP tool unavailable: ${tool}`);
      const externalTool = isExternalModuleBinding(modules?.tools) && modules.tools.tools?.some(entry => entry.name === tool);
      const knowledgeTool = knowledgeTools.some(entry => entry.name === tool);
      if (!runtime.tools.has(tool) && !externalTool && !knowledgeTool) throw new Error(`SOP tool unavailable: ${tool}`);
    }
  }
  const sopInputCapture = new SopInputCapture(pilotHome);
  let sopExecutionHost: SopExecutionHost | undefined;
  const pluginContributionAuthority = new PluginContributionAuthority();
  registry = new ProjectRuntimeRegistry({
    pluginContributionAuthority,
    pluginDeletionCoverage: createNativePluginDeletionCoverage({ pilotHome, authority: pluginContributionAuthority }),
    registerSessionExecution: (sessionKey, handle) => {
      sessionExecutions.set(sessionKey, handle);
      return () => { if (sessionExecutions.get(sessionKey) === handle) sessionExecutions.delete(sessionKey); };
    },
    fallbackProjectRoot,
    pilotHome,
    builtinSkillsRoot,
    env,
    permissionMode,
    permissionTimeoutMs,
    elicitationTimeoutMs,
    now,
    subagentIdFactory: options.__testSubagentIdFactory,
    extraTools: [...(options.extraTools ?? []), ...(sopExecutionClient ? createSopExecutionTools(sopExecutionClient,
      async sessionId => ({ ...await sopInputCapture.get(sessionId), history: router?.snapshotSession(sessionId)?.messages ?? [] })) : [])],
    organizationToolPolicy: organizationPolicy?.tools,
    organizationPolicy,
    sessionOverrides,
    additionalWorkingDirectories: options.additionalWorkingDirectories,
    modelFactory: options.__testModelFactory,
    testAgentConfigOverrides: options.__testAgentConfigOverrides,
    testOnAutomaticCompactionTrigger: options.__testOnAutomaticCompactionTrigger,
    modelInvocationProviderFactory:
      options.modelInvocationProviderFactory ?? options.__testModelInvocationProviderFactory,
    executionWorldBundleFactory: options.executionWorldBundleFactory ?? options.__testExecutionWorldBundleFactory,
    sessionExecutionProvider: options.sessionExecutionProvider,
    sessionExecutionProviderForProject: executionTracking ? (provider, trustedProjectRoot) => executionTracking.wrap(provider,
      () => ({ projectId: trustedProjectRoot, workspaceId: resolveProjectStorageId(trustedProjectRoot, pilotHome) })) : undefined,
    entityObservationSink: entityStore,
    entityObservationScopeForProject: trustedProjectRoot => ({ projectId: trustedProjectRoot,
      workspaceId: resolveProjectStorageId(trustedProjectRoot, pilotHome) }),
    sessionExecutionStorageRoot: options.sessionExecutionStorageRoot,
    sessionIsolationPolicy: options.sessionIsolationPolicy,
    requiredSessionExecutionCapabilities: options.requiredSessionExecutionCapabilities,
    mcpRuntimeFactory: options.mcpRuntimeFactory ?? options.__testMcpRuntimeFactory,
    contextStorage: options.contextStorage ?? options.__testContextStorage,
    memoryProviderFactory: options.memoryProviderFactory,
    compactionProviderFactory: options.compactionProviderFactory,
    promptCacheCoordinatorFactory: options.promptCacheCoordinatorFactory,
    sessionTitleProviderFactory: options.sessionTitleProviderFactory,
    lspServiceFactory: options.lspServiceFactory,
    routerSessionState: options.routerSessionState,
    routerSessionCustomRouterFactory: options.routerSessionCustomRouterFactory,
    routerProviderHealthFactory: options.routerProviderHealthFactory,
    builtinPlugins: options.builtinPlugins ?? options.__testBuiltinPlugins,
    agentLoopFactory,
    testAgentLoopFactory: options.__testAgentLoopFactory,
    interactionProfile: options.interactionProfile,
    autoElicitation: options.autoElicitation,
    telemetry,
    sessionCatalog,
    sessionAdmission: async (runtime) => {
      const projectEnv = projectBindingEnvironment(runtime.projectRoot, env);
      const tenantId = projectEnv.STAFFDECK_COPY_TENANT_ID, agentId = projectEnv.STAFFDECK_COPY_TARGET_AGENT_ID;
      const pilotDeckUserId = env.STAFFDECK_COPY_PILOTDECK_USER_ID;
      const sop = runtime.snapshot.config.modules?.sop;
      if (sop && 'contract' in sop && sop.contract === 'sop.lifecycle/v4') return undefined;
      if (sop?.hostAdapter === 'pilotdeck') {
        const ownerId = readNativeInstallationOwner(env.DATABASE_PATH || joinPath(pilotHome, "auth.db"));
        return ownerId ? { hostAdapter: 'pilotdeck' as const, ownerId, projectKey: runtime.projectRoot,
          executionProfileId: 'implementationId' in sop ? sop.implementationId : 'portable-sop' } : undefined;
      }
      if (!tenantId || !agentId || !pilotDeckUserId || (sop && sop.discoveryAgentId !== agentId)
        || readNativeInstallationOwner(env.DATABASE_PATH || joinPath(pilotHome, "auth.db")) !== pilotDeckUserId) return undefined;
      return authenticateNativeStaffDeckAdmission({ env: projectEnv, projectKey: runtime.projectRoot, pilotDeckUserId,
        discoveryEndpoint: sop?.discoveryEndpoint ?? `${projectEnv.STAFFDECK_FORMAL_API_ORIGIN}/api/v1`,
        discoveryAgentId: sop?.discoveryAgentId ?? agentId, discoveryApiKey: sop?.discoveryApiKey ?? projectEnv.STAFFDECK_SOP_MANAGEMENT_API_KEY });
    },
    storageProvider: sessionDataPlane.persistence,
    nativeSessionStorage: options.nativeSessionStorage,
    userDialogStore: options.userDialogStore,
    continuations,
    buildBrowserUseArgs,
    onProjectActivated: (activeProjectRoot) => extensionWatchManager.watchProject(activeProjectRoot),
    __testObserveModuleAssemblyRecords: options.__testObserveModuleAssemblyRecords,
    __testObserveSelectedModuleAssemblyRecord: options.__testObserveSelectedModuleAssemblyRecord,
    __testOnSessionToolRegistryDispose: options.__testOnSessionToolRegistryDispose,
  });
  bootResources.ownRegistry(registry);
  if (options.sessionExecutionProvider) {
    bootResources.ownSessionExecutionProvider(options.sessionExecutionProvider);
  }
  const defaultRuntime = registry.resolve();
  const memoryDiagnosticsEnabled = isGatewayMemoryDiagnosticsEnabled(
    env,
    defaultRuntime.snapshot.config.gateway?.memoryDiagnostics,
  );

  const stopConfigWatching = configStore.startWatching();
  bootResources.ownConfigWatcher(stopConfigWatching);
  const stopExtensionWatching = extensionWatchManager.start();
  bootResources.ownExtensionWatcher(stopExtensionWatching);
  const runtimeRefresh = new GatewayRuntimeRefreshBundle({
    configStore,
    registry,
    ...(env.STAFFDECK_PROJECT_BINDING_ENABLED === 'true'
      ? { reloadProjectExtensions: (projectKey: string) => registry.reload(projectKey) } : {}),
    memoryMaintenance: new ProjectMemoryMaintenanceController({
      resolveRuntime: (projectKey) => registry.resolve(projectKey),
      telemetry,
    }),
    getRouter: () => router,
    projectRoot,
    memoryDiagnosticsEnabled,
    logMemoryDiagnostic: (input) => logGatewayMemoryDiagnostic(input as Parameters<typeof logGatewayMemoryDiagnostic>[0]),
    summarizeMessages: (messages) => summarizeCanonicalMessages(messages as import("../model/index.js").CanonicalMessage[]),
    dispatchSdkConfigChange: (payload) => registry.dispatchSdkConfigChange(payload),
  });
  runtimeRefresh.attach();
  bootResources.ownRuntimeRefresh(runtimeRefresh);
  options.__testFailAfterBootstrapWatchers?.();

  router = new SessionRouter({
    agents: liveAgents,
    createSession: (ctx) => registry.createSession(ctx),
    recreateSession: (ctx, session, releasePrevious) => registry.recreateSession(ctx, session, releasePrevious),
    listSessions: (input) => registry.listSessions(input),
    idleSessionTimeoutMs:
      (defaultRuntime.snapshot.config.gateway?.idleSessionTimeoutMinutes ?? 30) * 60_000,
    idleSweepIntervalMs:
      Math.max(0, defaultRuntime.snapshot.config.gateway?.idleSweepIntervalSeconds ?? 60) * 1_000,
    now,
    onSessionIdleEvict: memoryDiagnosticsEnabled
      ? (_sessionKey, snapshot) => {
          logGatewayMemoryDiagnostic({
            event: "session_idle_evicted",
            sessionCount: router?.cachedSessionCount(),
            session: {
              sessionKey: snapshot.sessionKey,
              projectKey: snapshot.context.projectKey,
              messageCount: snapshot.messageCount,
            },
          });
        }
      : undefined,
    onSessionEvict: (sessionKey, reason) => {
      if (reason !== "dirty_recreate") registry.permissionModePort().clear(sessionKey);
    },
  });
  bootResources.ownRouter(router);
  const nativeSkillManager = new SkillManager({ pilotHome, builtinSkillsRoot });
  validatePortAssembly({ contract: "SkillManagementPort", version: "1", implementationId: "SkillManager", owner: "createLocalGateway",
    scope: { kind: "project", id: projectRoot }, port: nativeSkillManager,
    methods: ["list", "read", "write", "create", "delete", "import", "validate", "scan"], entities: ["skill"],
    lifecycle: { activate: "Validate native filesystem manager before publication.", ready: "Methods available; individual path/config validation occurs on call.",
      stopAccepting: "Gateway root seals admission.", drain: "Caller awaits original CRUD promises.", dispose: "No manager-owned background resources.", rollback: "No automatic retry or second filesystem history." },
    gaps: "Original SkillManager files are authoritative; root projects mutation results to the shared process-local sink, not durable commit receipts." });
  const disabledSkillManager = createDisabledSkillManagementPort();
  const observeSkillMutation = async <T>(operation: string, input: { projectKey?: string | null; scope?: string; slug?: string }, run: (selection: import("../composition/types.js").ModulePortSelection) => Promise<T>): Promise<T> => {
    const trustedRoot = registry.resolve(input.projectKey ?? projectRoot).projectRoot;
    const operationId = randomUUID();
    const observation = new RuntimeObservation({ projectId: trustedRoot, sessionId: "$project", operationId }, entityStore);
    const record = (phase: "started" | "confirmed" | "result_unknown") => observation.record("mutation", "skill.operation", { entityChange: {
      entity: { type: "skill", id: `${input.scope ?? "import"}:${input.slug ?? operationId}`, owner: "SkillManagementPort", scope: "project" }, action: operation, phase,
    } });
    record("started");
    const selection = { scope: { kind: "operation" as const, id: operationId } };
    try { const result = await observation.run(() => run(selection)); record("confirmed"); return result; }
    catch (error) { record("result_unknown"); throw error; }
  };
  const resolveSkillManager = (projectKey?: string | null, selection?: import("../composition/types.js").ModulePortSelection): SkillManagementPort => {
    const resolvedProject = projectKey ?? projectRoot;
    const skillsBinding = registry.resolve(resolvedProject).snapshot.config.modules?.skills;
    if (isDisabledModuleBinding(skillsBinding)) return disabledSkillManager;
    if (!isExternalModuleBinding(skillsBinding)) return nativeSkillManager;
    const port = createSkillManagementPort(skillsBinding, selection ?? { scope: { kind: "project", id: resolvedProject } });
    if (!readSelectedPortAssembly(port)) throw new Error("Selected Skill management port did not retain its assembly metadata.");
    return port;
  };
  const skillManager: SkillManagementPort = Object.freeze({
    list: (input) => resolveSkillManager(input.projectKey).list(input),
    read: (input) => resolveSkillManager(input.projectKey).read(input),
    write: (input) => observeSkillMutation("write", input, (selection) => resolveSkillManager(input.projectKey, selection).write(input)),
    create: (input) => observeSkillMutation("create", input, (selection) => resolveSkillManager(input.projectKey, selection).create(input)),
    delete: (input) => observeSkillMutation("delete", input, (selection) => resolveSkillManager(input.projectKey, selection).delete(input)),
    import: (input) => observeSkillMutation("import", input, (selection) => resolveSkillManager(input.projectKey, selection).import(input)),
    validate: (input) => resolveSkillManager().validate(input),
    scan: (input) => resolveSkillManager().scan(input),
  });
  const dialog = new GatewayDialogBundle({
    pilotHome,
    sessionCatalog,
    attachmentPort,
    uploadLifecycle: options.uploadLifecycle,
  });
  const validateSessionPreparation = async (
    input: import("../gateway/protocol/types.js").GatewayPrepareSessionInput,
    requireNew = true,
  ): Promise<import("../gateway/protocol/types.js").GatewayPrepareSessionInput> => {
    const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
    const workspaceCwd = input.workspaceCwd ?? projectKey;
    if (!isAbsolute(workspaceCwd)) throw new DialogGatewayError("INVALID_CWD", "workspaceCwd must be absolute.");
    const root = await realpath(projectKey);
    const cwd = await realpath(workspaceCwd);
    const inside = relative(root, cwd);
    if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside) || !(await statAsync(cwd)).isDirectory()) {
      throw new DialogGatewayError("INVALID_CWD", "workspaceCwd is outside the bound project.");
    }
    if (requireNew && options.nativeSessionStorage) {
      throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "New-session validation requires a read-side capability for the selected native layout.");
    }
    if (requireNew) {
      const history = await readAgentProjectSessionPersistence({ projectRoot: projectKey, pilotHome,
        sessionId: input.sessionKey, storageProvider: sessionDataPlane.persistence });
      if (history.entries.length > 0) throw new DialogGatewayError("SESSION_BUSY", "Preparation requires a session without durable history.");
    }
    return { ...input, projectKey, workspaceCwd: cwd };
  };
  const sessionWriteCoordinator = new ProjectSessionWriteCoordinator();
  const sessionModels = new GatewaySessionModelBundle({
    fallbackProjectKey: fallbackProjectRoot,
    resolveProjectKey: dialog.projects.resolveProjectKey,
    router: router!,
    selectionPort: new NativeSessionModelSelectionPort({
      pilotHome,
      now,
      storageProvider: sessionDataPlane.persistence,
      writeCoordinator: sessionWriteCoordinator,
    }),
    policy: new NativeSessionModelSelectionPolicy(env),
  });
  const sessionHistory = new GatewaySessionHistoryBundle({
    restoreForkFiles: async input => {
      const unavailable = (reason: string) => ({ status: "unavailable" as const, reason, messageId: input.messageId,
        coverage: "tracked_only" as const, complete: false as const });
      const runtime = registry.resolve(input.projectRoot);
      if (!runtime.createSessionExecution || !options.sessionExecutionStorageRoot) return unavailable("independent_target_files_unavailable");
      const lease = await runtime.createSessionExecution({ sessionKey: input.targetSessionKey, generation: 1 });
      try {
        const context = lease.handle.world.contextStorage;
        if (!context?.fileHistoryFs || !context.fileHistoryRoot || !lease.handle.hostWorkspaceRoot) return unavailable("target_file_history_fs_unavailable");
        const sourceBinding = await nextSessionExecutionBinding(options.sessionExecutionStorageRoot, input.sourceSessionKey,
          options.sessionIsolationPolicy ?? { network: "deny" });
        const sourceRoot = await realpath(sourceBinding.storage.workspace);
        const targetRoot = await realpath(lease.handle.hostWorkspaceRoot);
        const overlap = (parent: string, child: string) => {
          const path = relative(parent, child);
          return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
        };
        if (overlap(sourceRoot, targetRoot) || overlap(targetRoot, sourceRoot)) return unavailable("target_workspace_not_independent");
        const snapshots = input.entries.filter(entry => entry.type === "file_snapshot_recorded");
        const selected = [...snapshots].reverse().find(entry => entry.messageId === input.messageId);
        if (!selected) return unavailable("selected_checkpoint_unavailable");
        for (const path of Object.keys(selected.trackedFileBackups)) {
          const canonicalPath = joinPath(await realpath(dirname(path)), basename(path));
          if (!overlap(targetRoot, canonicalPath)) return unavailable("checkpoint_outside_target_workspace");
        }
        const history = new FileHistoryStore({ fs: context.fileHistoryFs, backupDir: context.fileHistoryRoot, now });
        history.replayFromTranscript(snapshots.map(entry => ({ messageId: entry.messageId, trackedFileBackups: entry.trackedFileBackups,
          expectedFileStates: entry.expectedFileStates, timestamp: entry.snapshotTimestamp })));
        const restored = await history.rewind(input.messageId);
        return { status: "partial" as const, reason: restored.conflicts.length ? "checkpoint_conflict"
          : restored.missing.length ? "checkpoint_backup_missing" : "untracked_history_unknown", messageId: input.messageId,
          ...restored, coverage: "tracked_only" as const, complete: false as const };
      } finally { await lease.release(); }
    },
    ...(options.sessionExecutionProvider ? {
      retargetExecutionEntry: (entry, sourceKey, targetKey) => retargetExecutionSnapshot(entry, options.sessionExecutionStorageRoot!, sourceKey, targetKey),
      executionStorageFork: async (sourceSessionKey: string, targetSessionKey: string) => {
        if (!options.sessionExecutionStorageRoot || !options.sessionExecutionProvider!.forkSession) throw new Error("Session provider does not support execution-storage fork");
        const policy = options.sessionIsolationPolicy ?? { network: "deny" as const };
        const source = await nextSessionExecutionBinding(options.sessionExecutionStorageRoot, sourceSessionKey, policy);
        const target = await nextSessionExecutionBinding(options.sessionExecutionStorageRoot, targetSessionKey, policy);
        const declaration = options.sessionExecutionProvider!.getForkCapabilities?.(source);
        const capabilities = declaration ? structuredClone(declaration) : undefined;
        const transaction = await options.sessionExecutionProvider!.forkSession({ source, target });
        return { commit: () => transaction.commit(), rollback: () => transaction.rollback(),
          ...(capabilities ? { capabilities } : {}) };
      },
    } : {}),
    fallbackProjectRoot,
    pilotHome,
    sessionCatalog,
    now,
    maxContextTokens: defaultRuntime.snapshot.config.agent.maxContextTokens,
    maxOutputTokens: defaultRuntime.snapshot.config.agent.maxOutputTokens,
    transactionOwner: replacementTransactionOwner,
    storageProvider: sessionDataPlane.persistence,
    ...(options.nativeSessionStorage
      ? {
          resolveStorage: ({ projectRoot: historyProjectRoot, sessionId, now: historyNow }) =>
            registry.createPersistentSessionStorageAsync(historyProjectRoot, sessionId, historyNow),
        }
      : {}),
    sessionForkPort: sessionDataPlane.fork,
    sessionReplacementPort: sessionDataPlane.replacement,
    writeCoordinator: sessionWriteCoordinator,
  });
  const commandCatalog = new GatewayCommandCatalogBundle({
    pilotHome,
    resolveProjectKey: dialog.projects.resolveProjectKey,
    resolveRuntime: (projectKey) => registry.resolve(projectKey),
    retainBinding: (projectKey, runtime, snapshot) => registry.retainCommandCatalogBinding(projectKey,
      runtime as import("./ProjectRuntimeRegistry.js").ProjectRuntime,
      snapshot as import("../extension/plugins/runtime/PluginRuntime.js").PluginCommandCatalogSnapshot),
  });
  const toolResultArtifacts = options.toolResultArtifactStore ?? new GatewayToolResultArtifactStore({
    rootDir: resolve(tmpdir(), "pilotdeck-tool-output", process.pid.toString()),
  });
  const agentEventProjector = new GatewayAgentEventProjector({ toolResultArtifacts });
  const agentEventTelemetryObserver = new GatewayAgentEventTelemetryObserver({ telemetry });
  const turnReplayStore = new GatewayTurnReplayStore();
  const turnTelemetryContextResolver = new GatewayTurnTelemetryContextResolver();
  const manualCompactionCoordinator = new GatewayManualCompactionCoordinator({ router });
  const sopControl = new StaffDeckSopControlPlane(
    (requestedProjectKey) => {
      const sop = registry.resolve(requestedProjectKey).snapshot.config.modules?.sop;
      return sop && 'contract' in sop && sop.contract === 'sop.lifecycle/v4' ? undefined : sop;
    },
  );
  const sessionAdmission = async (projectKey: string, sessionKey: string) => {
    const storage = await registry.createPersistentSessionStorageAsync(projectKey, sessionKey);
    try {
      const { entries, diagnostics } = await storage.persistence.load();
      if (diagnostics.length > 0) return undefined;
      const original = readNativeSessionAdmission(entries, sessionKey);
      if (!original) return undefined;
      const sop = registry.resolve(projectKey).snapshot.config.modules?.sop;
      const projectEnv = projectBindingEnvironment(projectKey, env);
      const current = await authenticateNativeStaffDeckAdmission({ env: projectEnv, projectKey,
        pilotDeckUserId: original.pilotDeckUserId,
        discoveryEndpoint: sop?.discoveryEndpoint ?? `${projectEnv.STAFFDECK_FORMAL_API_ORIGIN}/api/v1`,
        discoveryAgentId: sop?.discoveryAgentId ?? projectEnv.STAFFDECK_COPY_TARGET_AGENT_ID,
        discoveryApiKey: sop?.discoveryApiKey ?? projectEnv.STAFFDECK_SOP_MANAGEMENT_API_KEY });
      if (!current || current.actorUserId !== original.actorUserId || current.credentialId !== original.credentialId
        || current.staffDeckOrigin !== original.staffDeckOrigin || current.tenantId !== original.tenantId
        || current.agentId !== original.agentId || current.pilotDeckUserId !== original.pilotDeckUserId
        || current.projectKey !== original.projectKey) return undefined;
      return original;
    } finally { await storage.dispose(); }
  };
  const readSopAuthority = createNativeSopAuthorityReader({
    readOwner: () => readNativeInstallationOwner(env.DATABASE_PATH || joinPath(pilotHome, "auth.db")),
    listProjects: dialog.projects.listProjectKeys,
    listSessions: projectKey => sessionCatalog.list({ projectRoot: projectKey, pilotHome, includeInternal: true }),
    sessionAdmission,
    readState: input => sopControl.authority(input),
  });
  let approvalAuthenticator: Promise<{ authenticate(input: { bearer: string; signal?: AbortSignal }): Promise<import("../composition/publicApprovalBridge.js").PublicApprovalSubject> }> | undefined;
  const publicApprovals = createPublicApprovalBridge({
    ...(env.STAFFDECK_PROJECT_BINDING_ENABLED === 'true' ? {
      resolveBinding: async (input: import('../gateway/protocol/types.js').GatewaySopStatusInput) => {
        const projects = input.projectKey ? [await dialog.projects.resolveProjectKey(input.projectKey)] : await dialog.projects.listProjectKeys();
        const admissions = await Promise.all(projects.map(key => sessionAdmission(key, input.sessionKey)));
        const matches = admissions.filter(value => value !== undefined);
        if (matches.length !== 1) throw Object.assign(new Error('SOP_APPROVAL_SESSION_FORBIDDEN'), { status: 403 });
        return matches[0]!;
      },
    } : {}),
    binding: { tenantId: env.STAFFDECK_COPY_TENANT_ID ?? "", agentId: env.STAFFDECK_COPY_TARGET_AGENT_ID ?? "",
      pilotDeckUserId: env.STAFFDECK_COPY_PILOTDECK_USER_ID ?? "" },
    authenticate: async (input) => {
      if (!env.STAFFDECK_FORMAL_API_ORIGIN || !env.STAFFDECK_APPROVAL_USER_ID) {
        throw Object.assign(new Error("APPROVAL_BINDING_UNAVAILABLE"), { status: 503, code: "APPROVAL_BINDING_UNAVAILABLE" });
      }
      // Load the owner's single server-only guard in source and built layouts.
      approvalAuthenticator ??= import(new URL("../../ui/server/staffdeck-approval-authority.mjs", import.meta.url).href)
        .then(module => module.createFixedApprovalAuthority({ origin: env.STAFFDECK_FORMAL_API_ORIGIN,
          tenantId: env.STAFFDECK_COPY_TENANT_ID, approverUserId: env.STAFFDECK_APPROVAL_USER_ID }));
      return (await approvalAuthenticator).authenticate(input);
    },
    resolveSession: options.resolveStaffDeckApprovalSession ?? createNativeApprovalSessionResolver({
      readOwner: () => readNativeInstallationOwner(env.DATABASE_PATH || joinPath(pilotHome, "auth.db")),
      listProjects: dialog.projects.listProjectKeys,
      listSessions: (projectKey) => sessionCatalog.list({ projectRoot: projectKey, pilotHome, includeInternal: true }),
      sessionAdmission,
    }),
    status: (input) => sopControl.status(input),
    resume: (input) => sopControl.resume(input),
  });
  const restoringSessionKeys = new Set<string>();
  const ownerDatabasePath = env.DATABASE_PATH || joinPath(pilotHome, "auth.db");
  const readPilotDeckOwner = () => readNativeInstallationOwner(ownerDatabasePath);
  let nativeAuthenticator: typeof approvalAuthenticator;
  const pilotDeckApprovals = createPublicApprovalBridge({
    hostAdapter: 'pilotdeck',
    binding: { tenantId: 'pilotdeck', agentId: 'runtime-sop', pilotDeckUserId: '' },
    resolveBinding: async () => ({ tenantId: 'pilotdeck', agentId: 'runtime-sop', pilotDeckUserId: readPilotDeckOwner() ?? '' }),
    authenticate: async input => {
      nativeAuthenticator ??= import(new URL('../../ui/server/pilotdeck-approval-authority.mjs', import.meta.url).href)
        .then(module => module.createPilotDeckApprovalAuthority({ databasePath: ownerDatabasePath,
          jwtSecret: env.JWT_SECRET, readOwner: readPilotDeckOwner }));
      return (await nativeAuthenticator!).authenticate(input);
    },
    resolveSession: createNativeApprovalSessionResolver({
      readOwner: readPilotDeckOwner,
      listProjects: dialog.projects.listProjectKeys,
      listSessions: projectKey => sessionCatalog.list({ projectRoot: projectKey, pilotHome, includeInternal: true }),
      sessionAdmission: async (projectKey, sessionKey) => {
        const sop = registry.resolve(projectKey).snapshot.config.modules?.sop;
        if (sop?.hostAdapter !== 'pilotdeck') return undefined;
        const storage = await registry.createPersistentSessionStorageAsync(projectKey, sessionKey);
        try {
          const { entries, diagnostics } = await storage.persistence.load();
          if (diagnostics.length) return undefined;
          const admission = readPilotDeckSessionAdmission(entries, sessionKey);
          const profileId = 'implementationId' in sop ? sop.implementationId : 'portable-sop';
          if (!admission || admission.ownerId !== readPilotDeckOwner() || admission.projectKey !== projectKey
            || admission.executionProfileId !== profileId) return undefined;
          return { tenantId: 'pilotdeck', agentId: 'runtime-sop', pilotDeckUserId: admission.ownerId, projectKey };
        } finally { await storage.dispose(); }
      },
    }),
    status: input => sopControl.status(input),
    resume: input => sopControl.resume(input),
  });
  const approvalBridgeFor = (projectKey?: string) => registry.resolve(projectKey).snapshot.config.modules?.sop?.hostAdapter === 'pilotdeck'
    ? pilotDeckApprovals : publicApprovals;
  const runRegistry = options.runRegistry ?? new FileRunRegistry(joinPath(pilotHome, "runs", "registry.json"));
  bootResources.ownStartup(runRegistry.markOrphansInterrupted());
  const nativeArchiveAuthorizer = options.nativeArchiveAuthorizer || options.nativeArchiveRetentionMs !== undefined
    ? {
        authorize: async (input: import("../gateway/protocol/types.js").GatewayNativeArchiveAuthorizationInput) => {
          await options.nativeArchiveAuthorizer?.authorize(input);
          if (input.operation !== "artifact" || options.nativeArchiveRetentionMs === undefined) return;
          if (!input.artifactName || !/^[A-Za-z0-9_.-]+$/u.test(input.artifactName)) return;
          const artifactName = input.artifactName;
          const resolvedProjectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
          const storage = await registry.createPersistentSessionStorageAsync(resolvedProjectKey, input.sessionKey, now);
          return withTemporaryNativeStorage(storage, async () => {
          // External artifact stores own their metadata and retention policy.
          // The local filesystem fallback can enforce the configured age here.
          if (storage.toolResultArtifactStorage) return;
          const artifactPath = joinPath(storage.toolResultsDir, artifactName);
          const info = await statAsync(artifactPath).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.nativeArchiveAuthorizer.info:999", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return undefined; });
          if (info && now().getTime() - info.mtimeMs > options.nativeArchiveRetentionMs!) {
            throw new DialogGatewayError(
              "ARCHIVE_ARTIFACT_EXPIRED",
              `Archive artifact ${input.artifactName} is outside the configured retention window.`,
            );
          }
          });
        },
      }
    : undefined;
  let boundServer: { broadcastNotification(name: string, payload?: unknown): void } | undefined;
  const updateSessionMetadata = async (input: GatewaySessionMetadataInput, field: "title" | "tag") => {
    const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
    if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
    if (router!.hasActiveTurn(input.sessionKey)) {
      throw new DialogGatewayError("SESSION_BUSY", "Cannot update metadata for an active session.");
    }
    await router!.close(input.sessionKey);
    const storage = await registry.createPersistentSessionStorageAsync(projectKey, input.sessionKey, now);
    const metadata = new SessionMetadataStore({ transcript: storage.transcript, sessionId: input.sessionKey, now });
    let updateFailure: { error: unknown } | undefined;
    try {
      const history = await storage.restore();
      metadata.restoreFromReplay(replayTranscriptEntries(history.entries).metadata);
      if (input.value != null) {
        if (field === "title") await metadata.saveTitle(String(input.value), "sdk-rename");
        else await metadata.saveTag(String(input.value), "sdk-tag");
      } else {
        await metadata.record(field === "title" ? "sdk-rename" : "sdk-tag", {
          [field]: undefined, updatedAt: now().toISOString(),
        });
      }
      return { updated: true };
    } catch (error) {
      logCaughtError("cli/createLocalGateway.createLocalGateway.updateSessionMetadata:1032", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
      updateFailure = { error };
      throw error;
    } finally {
      const failures: unknown[] = updateFailure ? [updateFailure.error] : [];
      for (const close of [() => metadata.close(), () => storage.dispose()]) {
        try { await close(); } catch (error) { logCaughtError("cli/createLocalGateway.createLocalGateway.updateSessionMetadata:1038", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); failures.push(error); }
      }
      if (failures.length > (updateFailure ? 1 : 0)) {
        throw new AggregateError(failures, "Failed to update metadata and dispose session storage.", { cause: failures[0] });
      }
    }
  };

  const gateway = new InProcessGateway(router, {
    createTurnObservation: input => {
      const trustedProjectRoot = registry.resolve(input.projectKey).projectRoot;
      return createStoredRuntimeObservation(invocationStorageConfig,
        { workspaceId: resolveProjectStorageId(trustedProjectRoot, pilotHome), sessionId: input.sessionKey, turnId: input.runId },
        { projectId: trustedProjectRoot, runId: input.runId, operationId: input.runId },
        env.PILOTDECK_RUNTIME_TRACE_MODE === "snapshot" ? "snapshot" : "correlation", entityStore);
    },
    entityQueryContractVersion: 2,
    deferReplacementFinalizationUntilDrained: true,
    entitiesQuery: createEntityQuery({
      authorize: options.entityQueryAuthorizer ?? (async query => {
        const boundProject = projectRoot ?? fallbackProjectRoot;
        if (!boundProject) throw new DialogGatewayError("ENTITY_SCOPE_DENIED", "Entity host project is unbound.");
        const boot = await dialog.projects.resolveProjectKey(boundProject);
        if (query.projectId !== boot) throw new DialogGatewayError("ENTITY_SCOPE_DENIED", "Entity project is outside the host binding.");
        return { projectId: query.projectId!, sessionId: query.sessionId };
      }),
      resolve: async scope => {
        const source = createSessionEntitySource({ scope, durability: "durable", reader: { read: async () => {
          const storage = await registry.createPersistentSessionStorageAsync(scope.projectId, scope.sessionId, now);
          let failed = false;
          try { return await storage.persistence.load(); }
          catch (error) { failed = true; logCaughtError("entity_query.native_read", error); throw error; }
          finally {
            try { await storage.dispose(); }
            catch (error) {
              logCaughtError("entity_query.native_dispose", error);
              if (!failed) throw error;
            }
          }
        } } });
        const runtime = registry.resolve(scope.projectId);
        const cronPaths = resolveCronPaths({ pilotHome, projectKey: scope.projectId });
        const alwaysOnPaths = resolveAlwaysOnPaths({ pilotHome, projectKey: scope.projectId });
        const alwaysOnSource = createAlwaysOnEntitySource({ paths: alwaysOnPaths, scope });
        const observedAlwaysOnSource = Object.freeze({ ...alwaysOnSource,
          read: async (request: Parameters<typeof alwaysOnSource.read>[0]) => {
            const page = await alwaysOnSource.read(request);
            if (request.entityType && request.entityType !== "always-on.phase" || page.completeness === "unavailable") return page;
            // Advisory phase appends have no durable attempted-phase coverage receipt.
            return { ...page, completeness: "incomplete" as const,
              reasons: [...new Set([...page.reasons, "always_on_phase_observed_records_only"])] };
          },
        });
        return [source, entityStore.source(scope), createCronEntitySource({ paths: cronPaths, scope }),
          observedAlwaysOnSource, ...(invocationStorageConfig ? [createRuntimeTraceEntitySource({ scope,
            workspaceId: resolveProjectStorageId(runtime.projectRoot, pilotHome), config: invocationStorageConfig })] : []), createModelStatsEntitySource({ scope,
            projectRoot: runtime.projectRoot, collector: runtime.router.stats })];
      },
    }),
    ...(executionTracking ? { executionEntitiesQuery: async ({ sessionKey }: { sessionKey: string }) => executionTracking.query(sessionKey) } : {}),
    ...(sopExecutionClient ? {
      sopInputCapture: input => sopInputCapture.prepare({ ...input, projectRoot: input.projectRoot ?? fallbackProjectRoot }),
      sopExecution: async (input: import("../gateway/protocol/types.js").GatewaySopExecutionInput) => {
        const scope = resolve(input.projectKey ?? fallbackProjectRoot);
        if (input.operation === "sop_resume_execution") {
          if (Object.hasOwn(input.input, "subjectUserId")) throw new Error("Approval subject must be authenticated by host");
          const authorization = input.approverAuthorization;
          if (!authorization?.startsWith("Bearer ")) throw new Error("Approval bearer required");
          if (!sopApprovalAuthority) throw new Error("SOP_APPROVAL_UNAVAILABLE");
          const subject = await sopApprovalAuthority.authenticate({ bearer: authorization.slice(7), projectKey: scope });
          if (!subject.subjectId) throw new Error("SOP_APPROVAL_SUBJECT_INVALID");
          return sopExecutionClient.call(input.operation, scope, { ...input.input, subjectUserId: subject.subjectId });
        }
        return sopExecutionClient.call(input.operation, scope, input.input);
      },
    } : {}),
    invocationLogSink,
    storageConfigVersion: invocationStorageConfig?.storageConfigVersion,
    runRegistry,
    snapshotRecorder: workspaceSnapshotRecorder,
    workspaceIdResolver: workspaceSnapshotRecorder
      ? (requestedProjectKey) => resolveProjectStorageId(requestedProjectKey ?? fallbackProjectRoot, pilotHome)
      : undefined,
    funasrInstallCommand: getPilotDeckInstallCommand(),
    attachmentTurnComposer: dialog.attachmentTurnComposer,
    ...(options.sessionExecutionProvider ? {
      attachmentTurnComposerForSession: (sessionKey: string) => {
        const handle = sessionExecutions.get(sessionKey);
        if (!handle) throw new Error("Session attachment execution world is unavailable");
        return new GatewayAttachmentTurnComposer({
          attachmentResolver: new AttachmentResolver({ attachmentPort: createNodeAttachmentPort(handle.world.fs) }),
          pathPort: handle.world.attachmentDelivery,
        });
      },
    } : {}),
    now,
    serverInfo: { mode: "in_process", projectKey: projectRoot },
    sdkSessionDefaults: organizationPolicy?.settings?.sessionDefaults !== undefined
      || organizationPolicy?.settings?.managedSessionSettings !== undefined
      || organizationPolicy?.settings?.sessionDefaultSources !== undefined
      || organizationPolicy?.settings?.enforcedSessionSettings !== undefined,
    turnLimits: organizationPolicy?.limits,
    trustedContextAuthorizer: options.trustedContextAuthorizer,
    nativeArchiveAuthorizer,
    uploadLifecycle: dialog.uploads,
    resolveRunPolicy: () => configStore.getSnapshot().config.runPolicy,
    // A renderer notification is observational only. The Gateway user-dialog
    // bus remains the authority; disconnected or slow renderers resync with
    // user_dialog_list before acting.
    onUserDialogChange(change) {
      boundServer?.broadcastNotification("user_dialog_changed", change);
    },
    telemetry,
    permissionGrants: registry.permissionGrantPort(),
    permissionModes: registry.permissionModePort(),
    defaultPermissionMode: permissionMode,
    dispatchHookForSession: (sessionKey, event, payload) => {
      if (isPilotDeckHookEvent(event)) registry.dispatchSessionHook(sessionKey, event, payload);
    },
    toolResultArtifacts,
    agentEventProjector,
    agentEventTelemetryObserver,
    turnReplayStore,
    turnTelemetryContextResolver,
    manualCompactionCoordinator,
    sopStatus: async (input) => {
      if (input.approverAuthorization) return approvalBridgeFor(input.projectKey).status(input);
      // The original external-task banner has its own continuation path. An
      // unauthenticated human projection cannot cross this boundary.
      const snapshot = await sopControl.status({ sessionKey: input.sessionKey, projectKey: input.projectKey });
      if (snapshot?.wait?.kind === "external_task") return { ...snapshot, approval: undefined, approvalError: undefined };
      if (!snapshot?.wait) return null;
      throw Object.assign(new Error("APPROVAL_AUTH_REQUIRED"), { status: 401, code: "APPROVAL_AUTH_REQUIRED" });
    },
    resumeSop: (input) => {
      if (Object.hasOwn(input, "authority") || Object.hasOwn(input, "subject")) {
        throw Object.assign(new Error("APPROVAL_AUTHORITY_OVERRIDE"), { status: 400, code: "APPROVAL_AUTHORITY_OVERRIDE" });
      }
      return input.source === "human" ? approvalBridgeFor(input.projectKey).resume(input) : sopControl.resume({
        sessionKey: input.sessionKey, projectKey: input.projectKey, source: input.source,
        requestId: input.requestId, waitId: input.waitId, message: input.message,
        expectedRevision: input.expectedRevision, slotUpdates: input.slotUpdates,
      });
    },
    cron: options.cron,
    skillManager,
    commandsList: (input) => commandCatalog.commandsList(input),
    modelCatalogList: (input) => sessionModels.modelCatalogList(input),
    sessionModelGet: (input) => sessionModels.sessionModelGet(input),
    sessionModelSet: (input) => sessionModels.sessionModelSet(input),
    sessionModelClear: (input) => sessionModels.sessionModelClear(input),
    async projectFileRead(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey);
      const root = await realpath(projectKey);
      const absolute = resolve(root, input.path);
      if (!isPathWithinRoot(absolute, root)) {
        throw new DialogGatewayError("PATH_NOT_ALLOWED", "File path is outside the project workspace.");
      }
      const canonical = await realpath(absolute).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.projectFileRead.canonical:1132", caughtError, () => (caughtError as { code?: string } | null)?.code === "ENOENT" || (caughtError as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {}); return undefined; });
      if (!canonical || !isPathWithinRoot(canonical, root)) {
        throw new DialogGatewayError("PATH_NOT_ALLOWED", "File path resolves outside the project workspace.");
      }
      const info = await statAsync(canonical).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.projectFileRead.info:1136", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
      if (!info?.isFile()) return null;
      const data = await readFileAsync(canonical);
      const maxBytes = Math.max(1, Math.min(input.maxBytes ?? 1_000_000, 10_000_000));
      const encoding = input.encoding === "base64" ? "base64" as const : "utf-8" as const;
      return { path: input.path, content: data.subarray(0, maxBytes).toString(encoding), encoding };
    },
    async renameSession(input) {
      return updateSessionMetadata(input, "title");
    },
    async tagSession(input) {
      return updateSessionMetadata(input, "tag");
    },
    async deleteSession(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
      await router!.close(input.sessionKey);
      const storage = await registry.createPersistentSessionStorageAsync(projectKey, input.sessionKey, now);
      let deleteFailure: { error: unknown } | undefined;
      try {
        const transcriptExists = storage.transcriptExists
          ? await storage.transcriptExists()
          : await statAsync(storage.transcriptPath).then((info) => info.isFile()).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.deleteSession.transcriptExists:1158", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return false; });
        if (!transcriptExists) throw new DialogGatewayError("SESSION_NOT_FOUND", `Session not found: ${input.sessionKey}`);
        await storage.restore();
        await options.sessionExecutionProvider?.deleteSessionStorage?.(input.sessionKey);
        if (storage.deleteSessionTranscripts) await storage.deleteSessionTranscripts();
        else if (storage.deleteTranscript) await storage.deleteTranscript();
        else await rmAsync(storage.transcriptPath, { force: false });
        if (storage.deleteFileHistoryBackups) await storage.deleteFileHistoryBackups();
        else await rmAsync(storage.fileHistoryDir, { recursive: true, force: true });
        if (storage.deleteToolResultArtifacts) await storage.deleteToolResultArtifacts();
        else await rmAsync(storage.toolResultsDir, { recursive: true, force: true });
        await rmAsync(storage.subagentsDir, { recursive: true, force: true });
        registry.clearSdkSessionState(input.sessionKey);
      } catch (error) {
        logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.deleteSession:1171", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
        deleteFailure = { error };
        throw error;
      } finally {
        try {
          await storage.dispose();
        } catch (error) {
          logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.deleteSession:1177", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
          if (deleteFailure) throw new AggregateError([deleteFailure.error, error], "Failed to delete and dispose session storage.", { cause: deleteFailure.error });
          throw error;
        }
      }
    },
    async exportSessionTranscript(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
      if (router!.hasActiveTurn(input.sessionKey)) {
        throw new DialogGatewayError("SESSION_BUSY", "Cannot export a transcript while its session has an active turn.");
      }
      const storage = await registry.createPersistentSessionStorageAsync(projectKey, input.sessionKey, now);
      return withTemporaryNativeStorage(storage, async () => {
      const transcript = await readAgentProjectSessionTranscript(storage, {
        replacementRecovery: typeof storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
      });
      if (transcript.diagnostics.some((diagnostic) => diagnostic.code === "transcript_missing")) {
        throw new DialogGatewayError("SESSION_NOT_FOUND", `Session not found: ${input.sessionKey}`);
      }
      if (transcript.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
        throw new DialogGatewayError("SESSION_TRANSCRIPT_INVALID", "Cannot export a transcript with invalid entries.");
      }
      const archive = validatePortableSessionArchive(toPortableSessionArchive(transcript.entries));
      if (archive.messages.length === 0) {
        throw new DialogGatewayError("SESSION_TRANSCRIPT_EMPTY", "Session has no portable text messages to export.");
      }
      return archive;
      });
    },
    async nativeArchiveManifest(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const transcript = await readNativeArchiveTranscript(projectKey, input.sessionKey, registry, now);
      const entries = transcript.entries;
      return {
        schemaVersion: 1,
        format: "native_transcript_entries",
        sessionKey: input.sessionKey,
        entryCount: entries.length,
        ...(entries.length ? { firstSequence: entries[0]!.sequence, lastSequence: entries.at(-1)!.sequence } : {}),
        subagentCount: entries.filter((entry) => entry.type === "subagent_started").length,
        toolResultReferenceCount: entries.filter((entry) => entry.type === "tool_result_message" || entry.type === "tool_result").length,
      };
    },
    async nativeArchiveEntries(input) {
      if (input.afterSequence !== undefined && (!Number.isSafeInteger(input.afterSequence) || input.afterSequence < -1)) {
        throw new DialogGatewayError("INVALID_ARCHIVE_CURSOR", "afterSequence must be an integer greater than or equal to -1.");
      }
      const limit = input.limit ?? 100;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
        throw new DialogGatewayError("INVALID_ARCHIVE_LIMIT", "limit must be an integer between 1 and 500.");
      }
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const entries = (await readNativeArchiveTranscript(projectKey, input.sessionKey, registry, now)).entries;
      const page = entries.filter((entry) => entry.sequence > (input.afterSequence ?? -1)).slice(0, limit);
      const last = page.at(-1)?.sequence;
      return {
        entries: page,
        ...(last !== undefined && entries.some((entry) => entry.sequence > last) ? { nextSequence: last } : {}),
        complete: last === undefined || !entries.some((entry) => entry.sequence > last),
      };
    },
    async nativeArchiveArtifact(input) {
      if (!input.artifactName || input.artifactName === "." || input.artifactName === ".." || !/^[A-Za-z0-9_.-]+$/u.test(input.artifactName)) {
        throw new DialogGatewayError("INVALID_ARCHIVE_ARTIFACT", "artifactName must be a single safe artifact name.");
      }
      const maxBytes = input.maxBytes ?? 1_000_000;
      if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 10_000_000) {
        throw new DialogGatewayError("INVALID_ARCHIVE_ARTIFACT_LIMIT", "maxBytes must be an integer between 1 and 10000000.");
      }
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const storage = await registry.createPersistentSessionStorageAsync(projectKey, input.sessionKey, now);
      return withTemporaryNativeStorage(storage, async () => {
      const stored = storage.toolResultArtifactStorage
        ? await storage.toolResultArtifactStorage.read(input.artifactName)
        : await readFileAsync(joinPath(storage.toolResultsDir, input.artifactName)).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.nativeArchiveArtifact.stored:1248", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return undefined; });
      if (!stored) throw new DialogGatewayError("ARCHIVE_ARTIFACT_NOT_FOUND", `Archive artifact ${input.artifactName} was not found.`);
      const content = stored.subarray(0, maxBytes);
      return {
        artifactName: input.artifactName,
        content: content.toString("base64"),
        encoding: "base64",
        bytes: stored.byteLength,
        truncated: stored.byteLength > content.byteLength,
      };
      });
    },
    async memoryList(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const management = registry.resolve(projectKey).memoryManagement;
      if (!management) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway memory provider is unavailable.");
      const items = management.list({ limit: 100 });
      return {
        items: input.sessionKey
          ? items.filter((item) => item.sourceSessionKey === input.sessionKey)
          : items,
      };
    },
    async memoryWipe(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const management = registry.resolve(projectKey).memoryManagement;
      if (!management) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway memory provider is unavailable.");
      if (input.scope === "session") {
        if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_MEMORY_SCOPE", "sessionKey is required for a session-scoped wipe.");
        management.clearSession(input.sessionKey);
        return { wiped: true, scope: "session" };
      }
      management.clear("current_project");
      return { wiped: true, scope: "project" };
    },
    async managerSessions(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const listed = await registry.listSessions({ projectKey, limit: 100 });
      return {
        items: input.sessionKey
          ? listed.sessions.filter((session) => session.sessionId === input.sessionKey || session.sessionKey === input.sessionKey)
          : listed.sessions,
      };
    },
    managerBrowsers: options.managerBrowsers,
    async snapshotList(input) {
      if (!workspaceSnapshotProvider) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const workspaceId = resolveProjectStorageId(projectKey, pilotHome);
      const limit = input.limit ?? 100;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
        throw new DialogGatewayError("INVALID_SNAPSHOT_LIMIT", "limit must be an integer between 1 and 500.");
      }
      const items = (await workspaceSnapshotProvider.list())
        .filter((item) => item.workspaceId === workspaceId)
        .filter((item) => !input.sessionKey || item.sessionId === input.sessionKey);
      const start = input.cursor === undefined
        ? 0
        : items.findIndex((item) => item.snapshotId === input.cursor) + 1;
      if (input.cursor !== undefined && start === 0) {
        throw new DialogGatewayError("INVALID_SNAPSHOT_CURSOR", "snapshot cursor does not belong to this project.");
      }
      const page = items.slice(start, start + limit);
      return {
        items: page,
        ...(start + page.length < items.length ? { nextCursor: page.at(-1)!.snapshotId } : {}),
      };
    },
    async snapshotGet(input) {
      if (!workspaceSnapshotProvider) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const workspaceId = resolveProjectStorageId(projectKey, pilotHome);
      const snapshot = await workspaceSnapshotProvider.get(input.snapshotId);
      if (!snapshot || snapshot.workspaceId !== workspaceId) {
        throw new DialogGatewayError("SNAPSHOT_NOT_FOUND", `Snapshot ${input.snapshotId} was not found.`);
      }
      return { snapshot };
    },
    async snapshotRestore(input) {
      if (!workspaceSnapshotProvider) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Gateway snapshot provider is unavailable.");
      const sourceProject = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      const snapshot = await workspaceSnapshotProvider.get(input.snapshotId);
      if (!snapshot || snapshot.workspaceId !== resolveProjectStorageId(sourceProject, pilotHome)) {
        throw new DialogGatewayError("SNAPSHOT_NOT_FOUND", `Snapshot ${input.snapshotId} was not found.`);
      }
      const targetProject = await dialog.projects.resolveProjectKey(input.targetProjectKey ?? input.projectKey);
      const target = await mkdtemp(joinPath(targetProject, ".pilotdeck-restore-"));
      return workspaceSnapshotProvider.restore(input.snapshotId, target);
    },
    async restoreSessionTranscript(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
      if (router!.hasActiveTurn(input.sessionKey) || router!.hasSession(input.sessionKey)) {
        throw new DialogGatewayError("SESSION_BUSY", "Cannot restore over an active Gateway session.");
      }
      if (restoringSessionKeys.has(input.sessionKey)) {
        throw new DialogGatewayError("SESSION_RESTORE_CONFLICT", "A transcript restore is already in progress for this session.");
      }
      const archive = validatePortableSessionArchive(input.archive);
      const storage = await registry.createPersistentSessionStorageAsync(projectKey, input.sessionKey, now);
      return withTemporaryNativeStorage(storage, async () => {
      const transcriptExists = storage.transcriptExists
        ? await storage.transcriptExists()
        : await statAsync(storage.transcriptPath).then((info) => info.isFile()).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.restoreSessionTranscript.transcriptExists:1349", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return false; });
      if (transcriptExists) {
        throw new DialogGatewayError("SESSION_RESTORE_CONFLICT", "A persistent transcript already exists for this session.");
      }
      if (storage.externalTranscriptStore && !storage.replaceTranscript) {
        throw new DialogGatewayError(
          "SESSION_RESTORE_UNSUPPORTED",
          "The configured external transcript store does not support atomic restore.",
        );
      }
      restoringSessionKeys.add(input.sessionKey);
      const restoredEntries: import("../session/index.js").AgentTranscriptEntry[] = [];
      const temporaryPath = `${storage.transcriptPath}.${randomUUID()}.restore.tmp`;
      try {
        const memoryWriter = storage.externalTranscriptStore ? new InMemoryTranscriptWriter({ now }) : undefined;
        const writer = memoryWriter ?? new JsonlTranscriptWriter({ path: temporaryPath, now });
        const turnId = `sdk:restore:${randomUUID()}`;
        if (archive.title) {
          await writer.recordSessionMetadata(input.sessionKey, turnId, {
            title: archive.title,
            updatedAt: now().toISOString(),
          });
        }
        await writer.recordAcceptedInput(
          input.sessionKey,
          turnId,
          archive.messages.map((message) => ({
            role: message.role,
            content: [{ type: "text" as const, text: message.text }],
          })),
          { restoredFromGatewayArchive: true, archiveSchemaVersion: 1 },
        );
        if (memoryWriter) restoredEntries.push(...memoryWriter.entries);
        if (storage.replaceTranscript) await storage.replaceTranscript(restoredEntries);
        else await renameAsync(temporaryPath, storage.transcriptPath);
      } catch (error) {
        logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.restoreSessionTranscript:1384", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
        await rmAsync(temporaryPath, { force: true }).catch((caughtError: unknown) => { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway.restoreSessionTranscript:1385", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return undefined; });
        throw error;
      } finally {
        restoringSessionKeys.delete(input.sessionKey);
      }
      return { sessionKey: input.sessionKey, importedMessages: archive.messages.length };
      });
    },
    async setPermissionMode(input) {
      if (input.mode !== "default" && input.mode !== "plan" && input.mode !== "bypassPermissions") {
        throw new DialogGatewayError("INVALID_PERMISSION_MODE", `Unsupported permission mode: ${input.mode}`);
      }
      if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
      if (router!.hasActiveTurn(input.sessionKey)) {
        throw new DialogGatewayError("SESSION_BUSY", "Cannot change permission mode during an active turn.");
      }
      const existing = sessionOverrides.get(input.sessionKey) ?? {};
      sessionOverrides.set(input.sessionKey, { ...existing, permissionMode: input.mode });
      return { applied: true };
    },
    applyFlagSettings: (input) => registry.applyFlagSettingsForSdk(input),
    async updateSettings(input) {
      if (organizationPolicy?.settings?.canUpdateLocalSettings === false) {
        throw new DialogGatewayError(
          "GATEWAY_ORGANIZATION_SETTINGS_UPDATE_DENIED",
          "Gateway organization policy denies SDK localSettings updates.",
        );
      }
      const updated = await updatePilotLocalSettings({ settings: input.settings, env, projectRoot });
      if (updated.changedPaths.length === 0) return updated;
      let changedPaths = updated.changedPaths;
      const unsubscribe = configStore.subscribe((event) => { changedPaths = event.changedPaths; });
      try {
        await configStore.reload("sdk-update-settings");
      } finally {
        unsubscribe();
      }
      return { ...updated, changedPaths };
    },
    resolveSettings: async () => toGatewayResolvedSettings(configStore.getSnapshot()),
    async setSessionThinking(input) {
      registry.setSessionThinkingForSdk(input.sessionKey, input.thinking);
      await router!.close(input.sessionKey);
      return { applied: true };
    },
    outputStylesList: (input) => registry.outputStylesListForSdk(input),
    setOutputStyle: (input) => registry.setOutputStyleForSdk(input),
    reloadOutputStyles: (input) => registry.reloadOutputStylesForSdk(input),
    usageSnapshot: async (input) => registry.usageSnapshotForSdk(input),
    modelUsageSnapshot: async (input) => registry.modelUsageSnapshotForSdk(input),
    setSdkSessionConfig: (sessionKey, config, projectKey, signal) =>
      registry.setSdkSessionConfig(sessionKey, config, projectKey, signal),
    assertSdkModelAllowed: (sessionKey, model, projectKey) =>
      registry.assertSdkModelAllowed(sessionKey, model, projectKey),
    deleteEphemeralSession: (input) => registry.deleteEphemeralSession(input.sessionKey),
    async listRecoveredUserDialogs(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.listRecoveredUserDialogsForSdk(projectKey, input.sessionKey);
    },
    async acknowledgeRecoveredUserDialog(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.acknowledgeRecoveredUserDialogForSdk(projectKey, input.sessionKey, input.requestId);
    },
    async recoverUserDialog(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.recoverUserDialogReceiptForSdk(projectKey, input);
    },
    async listHostedUserDialogs(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.listHostedUserDialogsForSdk(projectKey, input.sessionKey);
    },
    async claimHostedUserDialog(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.claimHostedUserDialogForSdk(projectKey, input);
    },
    async releaseHostedUserDialog(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.releaseHostedUserDialogForSdk(projectKey, input);
    },
    async submitHostedUserDialogAnswer(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      return registry.submitHostedUserDialogAnswerForSdk(projectKey, input);
    },
    async clearRecoveredUserDialogs(input) {
      const projectKey = await dialog.projects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      await registry.clearRecoveredUserDialogsForSdk(projectKey, input.sessionKey);
    },
    rewindFiles: (input) => registry.rewindFilesForSdk(input),
    stopBackgroundTask: (input) => registry.stopBackgroundTaskForSdk(input),
    backgroundTasks: (input) => registry.backgroundTasksForSdk(input),
    mcpServerStatus: (input) => registry.mcpServerStatusForSdk(input),
    setMcpServers: (input) => registry.setMcpServersForSdk(input),
    reconnectMcpServer: (input) => registry.reconnectMcpServerForSdk(input),
    toggleMcpServer: (input) => registry.toggleMcpServerForSdk(input),
    setMcpPermissionModeOverride: (input) => registry.setMcpPermissionModeOverrideForSdk(input),
    resolveTurnModelSelection: (input) => sessionModels.resolveTurnModelSelection(input),
    resolveUploadedAttachments: async (input) => {
      const lease = await dialog.uploadedAttachments.resolve(input);
      if (!options.sessionExecutionProvider) return lease;
      try {
        const handle = input.sessionKey ? sessionExecutions.get(input.sessionKey) : undefined;
        const delivery = handle?.world.attachmentDelivery;
        if (!delivery?.importBytes) throw new Error("Session upload import is unavailable");
        const attachments = [];
        for (const attachment of lease.attachments) {
          if (!attachment.path) { attachments.push(attachment); continue; }
          const info = await attachmentPort.stat(attachment.path);
          if (info.size > 64 * 1024 * 1024) throw new Error("Session upload exceeds 64 MiB");
          const bytes = await attachmentPort.readBytes(attachment.path);
          if (bytes.byteLength > 64 * 1024 * 1024) throw new Error("Session upload exceeds 64 MiB");
          const imported = await delivery.importBytes(attachment.name || attachment.path, bytes);
          attachments.push({ ...attachment, path: imported.path, bytes: imported.size });
        }
        return { attachments, release: lease.release };
      } catch (error) { logCaughtError("cli/createLocalGateway.createLocalGateway.gateway:1498", error, "warn", () => ({ sessionId: input?.sessionKey })); await lease.release(); throw error; }
    },
    setSessionCwd: (sessionKey, cwd) => registry.setSessionCwd(sessionKey, cwd),
    validateSessionPreparation: input => validateSessionPreparation(input, !registry.isAcpSessionLoading(input.sessionKey)),
    readSessionMessages: (input) => sessionHistory.readSessionMessages(input),
    readSubagentMessages: (input) => sessionHistory.readSubagentMessages(input),
    forkSession: (input) => sessionHistory.forkSession(input),
    queryForkOperation: (input) => sessionHistory.queryForkOperation(input),
    replaceLastTurn: (input) => sessionHistory.replaceLastTurn(input),
    finalizeLastTurnReplacement: (input) => sessionHistory.finalizeLastTurnReplacement(input),
    recordAgentStatusMessage: (input) => sessionHistory.recordAgentStatusMessage(input),
    listProjects: dialog.listProjects,
    describeProject: dialog.describeProject,
    reloadConfig: () => runtimeRefresh.reloadConfig(),
    reloadExtensions: (input) => runtimeRefresh.reloadExtensions(input),
    beginPluginDeletion: (input, caller) => registry.beginPluginDeletion(input, caller),
    finishPluginDeletion: (input, caller) => registry.finishPluginDeletion(input, caller),
    // Defensive: re-check the on-disk config at the start of every
    // turn so an apiKey/url edit applied between two messages takes
    // effect on the next one, even if the fs watcher missed it.
    // Singleton-deduped inside PilotConfigStore.reload — concurrent
    // turns share a single in-flight read, and unchanged config is a
    // no-op (no invalidation, no session recreation).
    refreshConfigBeforeTurn: () => runtimeRefresh.refreshConfigBeforeTurn(),
    afterTurnCompleted: (input) => runtimeRefresh.afterTurnCompleted(input),
  });
  // Hand the gateway back to the registry so per-session creation can
  // build a `GatewayElicitationChannel` against this gateway's bus +
  // emit-sink (B1).
  registry.setGateway(gateway);
  let managedSop: Awaited<ReturnType<typeof startLocalSopV4>> | undefined;
  let ready = Promise.resolve();
  if (sopExecutionClient) {
    sopExecutionHost = new SopExecutionHost(sopExecutionClient, createSopNodeExecutor({
      validate: call => validateSopBinding(call.scope, call.node, call.model),
      createSession: call => registry.createSession({
        sessionKey: `sop-v4:${call.runId}:${call.id}:${call.attempt}`, projectKey: call.scope, channelKey: "sop-v4",
        allowedTools: ["structured_output", ...(call.node.tools ?? [])],
      }),
      defaultModel: scope => registry.resolve(scope).snapshot.config.agent.model,
    }), error => console.warn("SOP v4 host:", error instanceof Error ? error.message : String(error)), 32, 10000,
    call => new RuntimeObservation({ projectId: call.scope, sessionId: `sop-v4:${call.runId}:${call.id}:${call.attempt}`,
      runId: call.runId, operationId: call.id }, entityStore));
    ready = (async () => {
      if (v4Binding?.localRuntime?.enabled && env.PILOTDECK_SOP_MANAGED_EXTERNALLY !== "1") {
        managedSop = await startLocalSopV4({ endpoint: v4Binding.endpoint, token: token!, env,
          python: v4Binding.localRuntime.python!, dataDirectory: v4Binding.localRuntime.dataDirectory!,
          maxConcurrency: v4Binding.localRuntime.maxConcurrency, startupTimeoutMs: v4Binding.localRuntime.startupTimeoutMs });
      }
      await sopExecutionHost!.start();
    })();
    void ready.catch(error => console.warn("SOP v4 preflight failed:", error instanceof Error ? error.message : String(error)));
  }
  const rootAssembly = combineModuleAssemblyAssociations([...(dataPlaneAssembly ? [dataPlaneAssembly] : []), validateModuleAssemblyAssociation({
    records: moduleAssemblyRecords,
    bindings: [
      { value: entityStore, record: moduleAssemblyRecords.find(record => record.instanceId === "gateway:entity-store")! },
      { value: runRegistry, record: moduleAssemblyRecords.find(record => record.instanceId === "gateway:run-registry")! },
      { value: gateway, record: moduleAssemblyRecords.find(record => record.instanceId === "gateway:client")! },
    ],
  }), { records: [], bindings: [], ownership: (dataPlaneAssembly?.records ?? []).filter(record => !record.owner.startsWith("borrowed;")).map(member => ({
      owner: moduleAssemblyRecords.find(record => record.instanceId === "gateway:client")!, member,
    })),
  }]);
  const getModuleAssemblySnapshot = () => {
    const projects = registry.getProjectModuleAssemblySnapshot(rootAssembly);
    return options.automationAssemblySource
      ? combineModuleAssemblyAssociations([projects, options.automationAssemblySource.getModuleAssemblySnapshot()]) : projects;
  };
  const lifecycle = bootResources.commit({ gateway });
  return {
    getRootModuleAssemblySnapshot: () => rootAssembly,
    getModuleAssemblySnapshot,
    get moduleAssemblyRecords() { return getModuleAssemblySnapshot().records; },
    ready,
    gateway,
    prepareA2AServerSession: async input => {
      const preparedInput = await validateSessionPreparation({ ...input, channelKey: "api_server" }, false);
      return registry.prepareA2AServerSession({ ...input, projectKey: preparedInput.projectKey!, workspaceCwd: preparedInput.workspaceCwd! },
        () => gateway.prepareSession(preparedInput));
    },
    loadAcpSession: async input => {
      const preparedInput = await validateSessionPreparation(input, false);
      return registry.loadAcpSession({ ...input, projectKey: preparedInput.projectKey, workspaceCwd: preparedInput.workspaceCwd! },
        () => gateway.prepareSession(preparedInput));
    },
    prepareAcpSession: async input => {
      const preparedInput = await validateSessionPreparation(input);
      return registry.prepareAcpSession({ ...input, projectKey: preparedInput.projectKey },
        () => gateway.prepareSession(preparedInput));
    },
    sopControl,
    configStore,
    registry,
    sessionDataPlane,
    telemetryObservers,
    dispose: async () => { await ready.catch(() => {}); await sopExecutionHost?.dispose(); await managedSop?.stop(); await lifecycle.dispose(); },
    bindServer: (server) => {
      boundServer = server;
      runtimeRefresh.bindServer(server);
    },
    isProjectBusy: (projectKey: string) => router!.hasActiveUserTurn(projectKey),
    getPublicApprovals: () => publicApprovals,
    getPublicHostCapabilities: (principal) => {
      if (principal?.hostAdapter === 'pilotdeck' && (principal.pilotDeckUserId !== readPilotDeckOwner()
        || principal.actorUserId !== principal.pilotDeckUserId || principal.tenantId !== 'pilotdeck')) throw new Error('PILOTDECK_OWNER_REQUIRED');
      const root = principal && principal.hostAdapter !== 'pilotdeck' ? projectForStaffDeckPrincipal(principal, env) : undefined;
      if (env.STAFFDECK_PROJECT_BINDING_ENABLED === 'true' && !root) throw new Error('PROJECT_BINDING_PRINCIPAL_REQUIRED');
      const runtime = registry.resolve(root);
      const catalog = async () => listModelCatalog({ includeAuto: false }, env, runtime.snapshot.config);
      const modelPorts = createActiveRuntimeModelPorts({
        config: runtime.snapshot.config.model,
        model: runtime.model,
        catalog,
        withLease: (signal, run) => registry.withPublicModelRuntime(runtime, signal, run),
        publicModel: {
          projectRoot: runtime.projectRoot,
          operation: streamTimeoutMs => registry.publicModelOperation(runtime, { invocationLogSink, streamTimeoutMs }),
          stream: (scope, request) => streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution, request }),
          prepare: async (scope, request) => {
            const prepared = await scope.modelPort.prepare({ request, context: scope.execution });
            await finalizeModelInvocation({ modelPort: scope.modelPort, prepared, context: scope.execution });
          },
        },
      });
      const textParse = createActiveRuntimeTextParsingPort();
      return createRuntimeHostCapabilityProvider({
        profile: { id: runtime.projectRoot },
        tools: {},
        model: { catalog: async () => {
          const result = await registry.withPublicModelRuntime(runtime, undefined, catalog);
          return { ...result, items: result.items.map(item => ({ ...item,
            name: item.displayName, enabled: item.available,
            is_default: result.defaultSelection?.provider === item.provider && result.defaultSelection.model === item.model,
          })) };
        }, prepare: modelPorts.prepare, stream: modelPorts.stream },
        file: { parse: textParse },
        sopAuthority: { read: (input, caller) => {
          if (root && input.projectKey && input.projectKey !== root) {
            throw Object.assign(new Error('The callback belongs to another project.'), { status: 403, code: 'PROJECT_BINDING_SCOPE_MISMATCH' });
          }
          return readSopAuthority({ ...input, ...(root ? { projectKey: root } : {}) }, caller);
        } },
        skills: isDisabledModuleBinding(runtime.snapshot.config.modules?.skills) ? {} : { list: async () => {
          const result = await skillManager.list({ projectKey: runtime.projectRoot });
          return { ...result, items: result.items.map(item => ({ ...item, id: item.slug })) };
        } },
        // No tool method is advertised without the original bound execution/context Port.
        context: { forTool: () => { throw new Error('PUBLIC_HOST_TOOL_CONTEXT_UNAVAILABLE'); } },
      });
    },
    updateSubsystems: (update: SubsystemUpdate) => {
      registry.updateSubsystems({
        extraTools: update.extraTools,
        sessionOverrides: update.sessionOverrides ?? sessionOverrides,
      });
      gateway.setCronController(update.cron);
      gateway.setAlwaysOnControl(update.alwaysOnControl);
    },
  };
  } catch (error) {
    logCaughtError("cli/createLocalGateway.createLocalGateway:1576", error, "warn", {});
    void bootResources.rollback().catch((rollbackError) => {
      logCaughtError("cli/createLocalGateway.createLocalGateway:1577", rollbackError, () => rollbackError instanceof Error && (rollbackError.name === "AbortError" || rollbackError.name === "SidecarAbortError") ? "debug" : "warn", {});

    });
    throw error;
  }
}

const DEFAULT_BROWSER_ACTION_TIMEOUT_MS = 30_000;
const DEFAULT_BROWSER_NAVIGATION_TIMEOUT_MS = 90_000;
const DEFAULT_SDK_TASK_BUDGET_LEDGER_COMPACT_AFTER_RECORDS = 512;

function toGatewayResolvedSettings(
  snapshot: PilotConfigSnapshot,
): import("../gateway/protocol/types.js").GatewayResolvedSettingsResult {
  return {
    schemaVersion: snapshot.schemaVersion,
    version: snapshot.version,
    loadedAt: snapshot.loadedAt.toISOString(),
    contentHash: snapshot.contentHash,
    config: redactConfig(snapshot.config) as Record<string, unknown>,
    sources: snapshot.sources.map((source) => ({
      kind: source.kind,
      priority: source.priority,
      loadedAt: source.loadedAt.toISOString(),
      ...(source.path ? { path: source.path } : {}),
      ...(source.contentHash ? { contentHash: source.contentHash } : {}),
      ...(source.phase ? { phase: source.phase } : {}),
    })),
    diagnostics: snapshot.diagnostics.map((diagnostic) => ({
      code: diagnostic.code,
      severity: diagnostic.severity,
      message: diagnostic.message,
      ...(diagnostic.path ? { path: diagnostic.path } : {}),
      ...(diagnostic.source ? { source: diagnostic.source } : {}),
      ...(diagnostic.hint ? { hint: diagnostic.hint } : {}),
      ...(diagnostic.redactedValue ? { redactedValue: diagnostic.redactedValue } : {}),
      ...(diagnostic.recoverable !== undefined ? { recoverable: diagnostic.recoverable } : {}),
    })),
  };
}

const MAX_PORTABLE_SESSION_ARCHIVE_MESSAGES = 10_000;
const MAX_PORTABLE_SESSION_ARCHIVE_BYTES = 2 * 1024 * 1024;
const MAX_PORTABLE_SESSION_ARCHIVE_TITLE_LENGTH = 512;

async function readNativeArchiveTranscript(
  projectKey: string,
  sessionKey: string,
  registry: ProjectRuntimeRegistry,
  now: () => Date,
) {
  if (!sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
  const storage = await registry.createPersistentSessionStorageAsync(projectKey, sessionKey, now);
  return withTemporaryNativeStorage(storage, async () => {
  const transcript = await readAgentProjectSessionTranscript(storage, {
    replacementRecovery: typeof storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
  });
  if (transcript.diagnostics.some((diagnostic) => diagnostic.code === "transcript_missing")) {
    throw new DialogGatewayError("SESSION_NOT_FOUND", `Session not found: ${sessionKey}`);
  }
  if (transcript.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    throw new DialogGatewayError("SESSION_TRANSCRIPT_INVALID", "Cannot read a native archive with invalid entries.");
  }
  return transcript;
  });
}

async function withTemporaryNativeStorage<T>(
  storage: Awaited<ReturnType<ProjectRuntimeRegistry["createPersistentSessionStorageAsync"]>>,
  operation: () => Promise<T>,
): Promise<T> {
  let failure: { error: unknown } | undefined;
  try {
    return await operation();
  } catch (error) {
    failure = { error };
    throw error;
  } finally {
    try { await storage.dispose(); }
    catch (error) {
      if (failure) throw new AggregateError([failure.error, error], "Native storage operation and release failed.", { cause: failure.error });
      throw error;
    }
  }
}

function toPortableSessionArchive(
  entries: import("../session/index.js").AgentTranscriptEntry[],
): import("../gateway/protocol/types.js").GatewaySessionTranscriptArchive {
  const replay = replayTranscriptEntries(entries);
  const messages = replay.messages.flatMap((message) => {
    if (message.metadata?.synthetic === true) return [];
    const text = portableTranscriptText(message);
    return text ? [{ role: message.role, text }] : [];
  });
  const title = replay.metadata.title ?? replay.metadata.aiTitle;
  return {
    schemaVersion: 1,
    format: "portable_text_messages",
    messages,
    ...(title && title.length <= MAX_PORTABLE_SESSION_ARCHIVE_TITLE_LENGTH ? { title } : {}),
  };
}

function portableTranscriptText(message: CanonicalMessage): string | undefined {
  const parts: string[] = [];
  for (const block of message.content) {
    if (block.type === "text") {
      if (block.text) parts.push(block.text);
    } else if (block.type === "tool_call") {
      parts.push(`[Tool call: ${block.name}]\n${stringifyPortableTranscriptValue(block.input)}`);
    } else if (block.type === "tool_result") {
      const text = flattenToolResultBlockText(block);
      parts.push(text ? `[Tool result]\n${text}` : "[Tool result]");
    } else if (block.type === "tool_result_reference") {
      parts.push(`[Tool result reference: ${block.toolCallId}]`);
    } else if (block.type === "image") {
      parts.push("[Image]");
    }
  }
  const text = parts.join("\n\n").trim();
  return text || undefined;
}

function stringifyPortableTranscriptValue(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch (caughtError) {
    logCaughtError("cli/createLocalGateway.stringifyPortableTranscriptValue:1683", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
    return String(value);
  }
}

function validatePortableSessionArchive(
  value: import("../gateway/protocol/types.js").GatewaySessionTranscriptArchive,
): import("../gateway/protocol/types.js").GatewaySessionTranscriptArchive {
  if (!value || value.schemaVersion !== 1 || value.format !== "portable_text_messages" || !Array.isArray(value.messages)) {
    throw new DialogGatewayError("INVALID_SESSION_ARCHIVE", "Unsupported or malformed session transcript archive.");
  }
  if (value.messages.length === 0 || value.messages.length > MAX_PORTABLE_SESSION_ARCHIVE_MESSAGES) {
    throw new DialogGatewayError("INVALID_SESSION_ARCHIVE", "Session transcript archive has an invalid message count.");
  }
  if (value.title !== undefined && (typeof value.title !== "string" || value.title.length > MAX_PORTABLE_SESSION_ARCHIVE_TITLE_LENGTH)) {
    throw new DialogGatewayError("INVALID_SESSION_ARCHIVE", "Session transcript archive title is invalid.");
  }
  for (const message of value.messages) {
    if (!message || (message.role !== "user" && message.role !== "assistant") || typeof message.text !== "string") {
      throw new DialogGatewayError("INVALID_SESSION_ARCHIVE", "Session transcript archive contains an invalid message.");
    }
  }
  if (Buffer.byteLength(JSON.stringify(value), "utf8") > MAX_PORTABLE_SESSION_ARCHIVE_BYTES) {
    throw new DialogGatewayError("INVALID_SESSION_ARCHIVE", "Session transcript archive is too large.");
  }
  return value;
}

function handleExtensionWatchEvent(
  event: ExtensionWatchEvent,
  registry: ProjectRuntimeRegistry,
  router: SessionRouter | undefined,
): void {
  const changed = event.changedPaths.join(", ");
  if (event.scope.kind === "global") {
    // eslint-disable-next-line no-console
    console.log("[pilotdeck] Extensions changed, invalidating all runtimes:", changed);
    registry.invalidate();
    router?.markAllDirty("extension_changed");
    return;
  }
  // eslint-disable-next-line no-console
  console.log(
    `[pilotdeck] Extensions changed for project ${event.scope.projectRoot}, invalidating runtime:`,
    changed,
  );
  registry.invalidate(event.scope.projectRoot);
  router?.markProjectDirty(event.scope.projectRoot, "extension_changed");
}

function describeExtensionScope(scope: ExtensionWatchEvent["scope"]): string {
  return scope.kind === "global" ? "global extensions" : `project extensions (${scope.projectRoot})`;
}

export function buildBrowserUseArgs(
  baseArgs: string[],
  outputDir: string,
  env: Record<string, string | undefined>,
  configProxy?: PilotProxyConfig,
): string[] {
  let args = [...baseArgs];
  args = appendCliArg(args, "--output-dir", outputDir);
  args = appendCliArg(
    args,
    "--timeout-action",
    String(
      readPositiveIntegerEnv(env.PILOTDECK_BROWSER_TIMEOUT_ACTION_MS)
        ?? readPositiveIntegerEnv(env.PILOTDECK_BROWSER_ACTION_TIMEOUT_MS)
        ?? DEFAULT_BROWSER_ACTION_TIMEOUT_MS,
    ),
  );
  args = appendCliArg(
    args,
    "--timeout-navigation",
    String(
      readPositiveIntegerEnv(env.PILOTDECK_BROWSER_TIMEOUT_NAVIGATION_MS)
        ?? readPositiveIntegerEnv(env.PILOTDECK_BROWSER_NAVIGATION_TIMEOUT_MS)
        ?? DEFAULT_BROWSER_NAVIGATION_TIMEOUT_MS,
    ),
  );

  const proxy = resolveBrowserProxyServer(env, configProxy);
  if (proxy) {
    args = appendCliArg(args, "--proxy-server", proxy.server);
    const proxyBypass = resolveBrowserProxyBypass(env, configProxy, proxy.source);
    if (proxyBypass) {
      args = appendCliArg(args, "--proxy-bypass", proxyBypass);
    }
  }
  return args;
}

function appendCliArg(args: string[], flag: string, value: string): string[] {
  if (args.includes(flag) || args.some((arg) => arg.startsWith(`${flag}=`))) {
    return args;
  }
  return [...args, flag, value];
}

type BrowserProxySource = "browser-env" | "env" | "config";

function resolveBrowserProxyServer(
  env: Record<string, string | undefined>,
  configProxy?: PilotProxyConfig,
): { server: string; source: BrowserProxySource } | undefined {
  const explicit = cleanEnvValue(env.PILOTDECK_BROWSER_PROXY_SERVER);
  if (explicit) {
    if (/^(0|false|off|none|direct)$/i.test(explicit)) return undefined;
    return { server: explicit, source: "browser-env" };
  }
  if (/^(1|true|on|yes)$/i.test(cleanEnvValue(env.PILOTDECK_BROWSER_PROXY_FROM_ENV) ?? "")) {
    const envProxy = (
      cleanEnvValue(env.PILOTDECK_PROXY)
      ?? cleanEnvValue(env.https_proxy)
      ?? cleanEnvValue(env.HTTPS_PROXY)
      ?? cleanEnvValue(env.http_proxy)
      ?? cleanEnvValue(env.HTTP_PROXY)
    );
    if (envProxy) return { server: envProxy, source: "env" };
  }
  const configUrl = cleanEnvValue(configProxy?.url);
  return configUrl ? { server: configUrl, source: "config" } : undefined;
}

function resolveBrowserProxyBypass(
  env: Record<string, string | undefined>,
  configProxy: PilotProxyConfig | undefined,
  proxySource: BrowserProxySource,
): string {
  const explicit = cleanEnvValue(env.PILOTDECK_BROWSER_PROXY_BYPASS);
  if (explicit) return explicit;
  const noProxy = cleanEnvValue(env.no_proxy) ?? cleanEnvValue(env.NO_PROXY);
  const configNoProxy = proxySource === "config" ? cleanEnvValue(configProxy?.noProxy) : undefined;
  return [noProxy, configNoProxy, "localhost", "127.0.0.1", "host.docker.internal"].filter(Boolean).join(",");
}

function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeGatewayOrganizationPolicy(
  value: GatewayOrganizationPolicy | undefined,
): ResolvedGatewayOrganizationPolicy | undefined {
  if (value === undefined) return undefined;
  const policy = organizationRecord(value, "organizationPolicy");
  assertOrganizationKeys(policy, ["permissions", "models", "providers", "tools", "settingSources", "limits", "settings"]);

  const permissions = policy.permissions === undefined ? undefined : (() => {
    const record = organizationRecord(policy.permissions, "organizationPolicy.permissions");
    assertOrganizationKeys(record, ["deny", "ask", "defaultMode", "canPrompt"]);
    if (record.defaultMode !== undefined && record.defaultMode !== "plan") {
      throw organizationPolicyError("organizationPolicy.permissions.defaultMode may only force plan mode.", true);
    }
    if (record.canPrompt !== undefined && record.canPrompt !== false) {
      throw organizationPolicyError("organizationPolicy.permissions.canPrompt may only disable prompts.", true);
    }
    const deny = organizationStringArray(record.deny, "organizationPolicy.permissions.deny");
    const ask = organizationStringArray(record.ask, "organizationPolicy.permissions.ask");
    return deny.length || ask.length || record.defaultMode === "plan" || record.canPrompt === false
      ? { deny, ask, ...(record.defaultMode === "plan" ? { defaultMode: "plan" as const } : {}), ...(record.canPrompt === false ? { canPrompt: false as const } : {}) }
      : undefined;
  })();
  const models = normalizeSelectorPolicy(policy.models, "models", isOrganizationModelSelector);
  const tools = normalizeSelectorPolicy(policy.tools, "tools", isOrganizationToolSelector);
  const settingSources = policy.settingSources === undefined ? undefined : (() => {
    const record = organizationRecord(policy.settingSources, "organizationPolicy.settingSources");
    assertOrganizationKeys(record, ["allow", "deny"]);
    const normalize = (entry: unknown, label: string) => {
      const values = organizationStringArray(entry, label);
      if (values.some((item) => !["managed", "user", "project", "local"].includes(item))) {
        throw organizationPolicyError(`${label} must contain only managed, user, project, or local.`);
      }
      return values as Array<"managed" | "user" | "project" | "local">;
    };
    const allow = normalize(record.allow, "organizationPolicy.settingSources.allow");
    const deny = normalize(record.deny, "organizationPolicy.settingSources.deny");
    return allow.length || deny.length ? { allow, deny } : undefined;
  })();
  const providers = policy.providers === undefined ? undefined : normalizeOrganizationProviders(policy.providers);
  const limits = policy.limits === undefined ? undefined : normalizeOrganizationLimits(policy.limits);
  const settings = policy.settings === undefined ? undefined : normalizeOrganizationSettings(policy.settings);
  if (!permissions && !models && !providers && !tools && !settingSources && !limits && !settings) return undefined;
  return {
    ...(permissions ? { permissions } : {}),
    ...(models ? { models } : {}),
    ...(providers ? { providers } : {}),
    ...(tools ? { tools } : {}),
    ...(settingSources ? { settingSources } : {}),
    ...(limits ? { limits } : {}),
    ...(settings ? { settings } : {}),
  };
}

function normalizeSelectorPolicy(
  value: unknown,
  name: "models" | "tools",
  valid: (value: string) => boolean,
): RestrictiveModelPolicy | RestrictiveToolPolicy | undefined {
  if (value === undefined) return undefined;
  const record = organizationRecord(value, `organizationPolicy.${name}`);
  assertOrganizationKeys(record, ["allow", "deny"]);
  const normalize = (entry: unknown, label: "allow" | "deny") => {
    const values = organizationStringArray(entry, `organizationPolicy.${name}.${label}`);
    if (values.some((item) => !valid(item))) {
      throw organizationPolicyError(`organizationPolicy.${name}.${label} contains an invalid selector.`);
    }
    return values;
  };
  const allow = normalize(record.allow, "allow");
  const deny = normalize(record.deny, "deny");
  return allow.length || deny.length ? { allow, deny } : undefined;
}

function normalizeOrganizationProviders(value: unknown): RestrictiveProviderPolicy | undefined {
  const record = organizationRecord(value, "organizationPolicy.providers");
  assertOrganizationKeys(record, ["allow", "deny", "origins", "credentials"]);
  const allow = organizationStringArray(record.allow, "organizationPolicy.providers.allow");
  const deny = organizationStringArray(record.deny, "organizationPolicy.providers.deny");
  if ([...allow, ...deny].some((item) => !/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(item))) {
    throw organizationPolicyError("organizationPolicy.providers allow/deny must contain exact provider IDs.");
  }
  const originRecord = record.origins === undefined ? {} : organizationRecord(record.origins, "organizationPolicy.providers.origins");
  assertOrganizationKeys(originRecord, ["allow", "deny"]);
  const normalizeOrigins = (entry: unknown, label: string) => organizationStringArray(entry, label).map((item) => {
    let parsed: URL;
    try { parsed = new URL(item); } catch (caughtError) { logCaughtError("cli/createLocalGateway.normalizeOrganizationProviders.normalizeOrigins:1909", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); throw organizationPolicyError(`${label} contains an invalid origin.`); }
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password || (parsed.pathname !== "/" && parsed.pathname !== "") || parsed.search || parsed.hash) {
      throw organizationPolicyError(`${label} must contain credential-free HTTP(S) origins.`);
    }
    return parsed.origin;
  });
  const origins = {
    allow: normalizeOrigins(originRecord.allow, "organizationPolicy.providers.origins.allow"),
    deny: normalizeOrigins(originRecord.deny, "organizationPolicy.providers.origins.deny"),
  };
  const credentialRecord = record.credentials === undefined ? {} : organizationRecord(record.credentials, "organizationPolicy.providers.credentials");
  assertOrganizationKeys(credentialRecord, ["allow", "deny"]);
  const normalizeCredentials = (entry: unknown, label: string) => {
    const values = organizationStringArray(entry, label);
    if (values.some((item) => item !== "environment" && item !== "literal" && item !== "provider_default")) {
      throw organizationPolicyError(`${label} contains an invalid credential source.`);
    }
    return values as ProviderCredentialSource[];
  };
  const credentials = {
    allow: normalizeCredentials(credentialRecord.allow, "organizationPolicy.providers.credentials.allow"),
    deny: normalizeCredentials(credentialRecord.deny, "organizationPolicy.providers.credentials.deny"),
  };
  return allow.length || deny.length || origins.allow.length || origins.deny.length || credentials.allow.length || credentials.deny.length
    ? { allow, deny, origins, credentials }
    : undefined;
}

function normalizeOrganizationLimits(value: unknown): RestrictiveTurnLimitPolicy | undefined {
  const record = organizationRecord(value, "organizationPolicy.limits");
  for (const field of ["maxBudgetUsd", "maxTaskBudgetUsd"]) {
    if (field in record) throw organizationPolicyError(`${field} is no longer supported. Use a PostModelInvocation hook.`, true);
  }
  assertOrganizationKeys(record, ["maxTurns", "maxSubagentDepth"]);
  const positiveInteger = (key: "maxTurns") => {
    const item = record[key];
    if (item !== undefined && (typeof item !== "number" || !Number.isSafeInteger(item) || item <= 0)) throw organizationPolicyError(`organizationPolicy.limits.${key} must be a positive safe integer.`);
    return item as number | undefined;
  };
  const maxTurns = positiveInteger("maxTurns");
  const maxSubagentDepth = record.maxSubagentDepth;
  if (maxSubagentDepth !== undefined && (typeof maxSubagentDepth !== "number" || !Number.isSafeInteger(maxSubagentDepth) || maxSubagentDepth < 0)) {
    throw organizationPolicyError("organizationPolicy.limits.maxSubagentDepth must be a non-negative safe integer.");
  }
  return maxTurns !== undefined || maxSubagentDepth !== undefined
    ? { maxTurns, maxSubagentDepth: maxSubagentDepth as number | undefined }
    : undefined;
}

function normalizeOrganizationSettings(value: unknown): RestrictiveSettingsPolicy | undefined {
  const record = organizationRecord(value, "organizationPolicy.settings");
  assertOrganizationKeys(record, ["canUpdateLocalSettings", "maxContextTokens", "maxOutputTokens", "maxThinkingTokens", "maxSubagentTimeoutMs", "sessionDefaults", "managedSessionSettings", "sessionDefaultSources", "enforcedSessionSettings"]);
  if (record.canUpdateLocalSettings !== undefined && record.canUpdateLocalSettings !== false) throw organizationPolicyError("organizationPolicy.settings.canUpdateLocalSettings may only disable SDK settings updates.", true);
  for (const key of ["maxContextTokens", "maxOutputTokens", "maxSubagentTimeoutMs"] as const) {
    const item = record[key];
    if (item !== undefined && (typeof item !== "number" || !Number.isSafeInteger(item) || item <= 0)) throw organizationPolicyError(`organizationPolicy.settings.${key} must be a positive safe integer.`);
  }
  if (record.maxThinkingTokens !== undefined && (typeof record.maxThinkingTokens !== "number" || !Number.isSafeInteger(record.maxThinkingTokens) || record.maxThinkingTokens < 0)) {
    throw organizationPolicyError("organizationPolicy.settings.maxThinkingTokens must be a non-negative safe integer.");
  }
  const sessionSetting = (key: "sessionDefaults" | "managedSessionSettings" | "enforcedSessionSettings") => {
    if (record[key] === undefined) return undefined;
    try { validatePilotSdkSessionSettings(record[key]); } catch (error) { logCaughtError("cli/createLocalGateway.normalizeOrganizationSettings.sessionSetting:1971", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}); throw mapPilotSdkSettingsError(error); }
    return structuredClone(record[key] as PilotSdkSessionSettings);
  };
  let sessionDefaultSources: RestrictiveSettingsPolicy["sessionDefaultSources"];
  if (record.sessionDefaultSources !== undefined) {
    try { validatePilotSdkSettingSources(record.sessionDefaultSources); } catch (error) { logCaughtError("cli/createLocalGateway.normalizeOrganizationSettings:1976", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}); throw mapPilotSdkSettingsError(error); }
    sessionDefaultSources = [...record.sessionDefaultSources as NonNullable<RestrictiveSettingsPolicy["sessionDefaultSources"]>];
  }
  const settings: RestrictiveSettingsPolicy = {
    ...(record.canUpdateLocalSettings === false ? { canUpdateLocalSettings: false } : {}),
    ...(record.maxContextTokens !== undefined ? { maxContextTokens: record.maxContextTokens as number } : {}),
    ...(record.maxOutputTokens !== undefined ? { maxOutputTokens: record.maxOutputTokens as number } : {}),
    ...(record.maxThinkingTokens !== undefined ? { maxThinkingTokens: record.maxThinkingTokens as number } : {}),
    ...(record.maxSubagentTimeoutMs !== undefined ? { maxSubagentTimeoutMs: record.maxSubagentTimeoutMs as number } : {}),
    ...(sessionSetting("sessionDefaults") ? { sessionDefaults: sessionSetting("sessionDefaults") } : {}),
    ...(sessionSetting("managedSessionSettings") ? { managedSessionSettings: sessionSetting("managedSessionSettings") } : {}),
    ...(sessionDefaultSources ? { sessionDefaultSources } : {}),
    ...(sessionSetting("enforcedSessionSettings") ? { enforcedSessionSettings: sessionSetting("enforcedSessionSettings") } : {}),
  };
  return Object.keys(settings).length > 0 ? settings : undefined;
}

function organizationRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw organizationPolicyError(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

function assertOrganizationKeys(record: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(record).some((key) => !allowed.includes(key))) throw organizationPolicyError("organizationPolicy contains an unsupported field.", true);
}

function organizationStringArray(value: unknown, label: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item.trim())) throw organizationPolicyError(`${label} must be an array of non-empty strings.`);
  const result = value.map((item) => item.trim());
  if (new Set(result).size !== result.length) throw organizationPolicyError(`${label} cannot contain duplicate entries.`);
  return result;
}

function organizationPolicyError(message: string, unsupported = false): DialogGatewayError {
  return new DialogGatewayError(unsupported ? "UNSUPPORTED_GATEWAY_ORGANIZATION_POLICY" : "INVALID_GATEWAY_ORGANIZATION_POLICY", message);
}

function mapPilotSdkSettingsError(error: unknown): unknown {
  return error instanceof PilotSdkSessionSettingsError
    ? new DialogGatewayError(error.code, error.message)
    : error;
}

function isOrganizationModelSelector(value: string): boolean {
  return value === "*" || /^[^/\s]+\/(?:[^/\s]+|\*)$/.test(value);
}

function isOrganizationToolSelector(value: string): boolean {
  return value === "*" || /^[A-Za-z0-9][A-Za-z0-9_.:-]*\*?$/.test(value);
}

function createDisabledSkillManagementPort(): SkillManagementPort {
  const unavailable = async (): Promise<never> => {
    throw Object.assign(new Error("Skill module is disabled for this profile."), {
      code: "SKILL_MODULE_DISABLED",
    });
  };
  return Object.freeze({
    list: unavailable,
    read: unavailable,
    write: unavailable,
    create: unavailable,
    delete: unavailable,
    import: unavailable,
    validate: unavailable,
    scan: unavailable,
  });
}

export function localGatewayAssemblyRecords(options: Pick<CreateLocalGatewayOptions, "runRegistry" | "pilotHome" | "projectRoot">): readonly ModuleAssemblyRecord[] {
  const methods = ["accept", "append", "get", "events", "markOrphansInterrupted"] as const;
  const selectedRegistry = options.runRegistry;
  if (selectedRegistry) {
    for (const method of methods) {
      if (typeof selectedRegistry[method] !== "function") throw new TypeError(`Selected RunRegistryPort is missing ${method}.`);
    }
  }
  const scope = { kind: "process" as const, id: JSON.stringify([options.pilotHome ?? "default-home", options.projectRoot ?? process.cwd()]) };
  const base = {
    contractVersion: "1", scope, instancePolicy: "parallel" as const,
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    owner: "createLocalGateway", observation: {
      tracking: "incomplete" as const, producer: "InProcessGateway", entities: ["gateway.run"],
      queryScope: "This local Gateway instance only.",
      gaps: "No complete entity scope/watermark or cross-process resource-drain certification.",
    },
  };
  return validateModuleAssembly([
    {
      ...base, moduleId: "M19", instanceId: "gateway:entity-store", contract: "host.runtime-entity-store",
      implementationId: "RuntimeEntityStore",
      provides: [{ port: "entity-observation", version: "1", methods: ["emit", "flush", "query"], capabilities: ["process-local-query"] }],
      requires: [], state: [{ entity: "runtime.entity", field: "records", kind: "projection", source: "RuntimeRecord copies",
        revision: "producerId/producerSequence", persistenceOwner: "none; bounded memory only" }],
      lifecycle: {
        activate: "Construct bounded memory store before tracking consumers.", ready: "Synchronous construction.",
        stopAccepting: "Gateway disposal stops its producers; store has no independent admission lifecycle.",
        drain: "Store emit/query are synchronous; no downstream sink selected here.",
        dispose: "No external resources; released with the Gateway instance.", rollback: "No external acquisition to roll back.",
      },
    },
    {
      ...base, moduleId: "M21.c:registry", instanceId: "gateway:run-registry", contract: "host.run-registry",
      implementationId: selectedRegistry ? "host-selected:RunRegistryPort" : "FileRunRegistry",
      provides: [{ port: "run-registry", version: "1", methods: [...methods], capabilities: [] }],
      requires: [], state: [{ entity: "gateway.run", field: "record/events", kind: "projection", source: "Original Gateway event stream",
        revision: "record.revision/lastSeq", persistenceOwner: selectedRegistry ? "Injected RunRegistryPort owner; durability not inferred" : "FileRunRegistry snapshot" }],
      lifecycle: {
        activate: selectedRegistry ? "Borrow selected RunRegistryPort without replacement." : "Construct FileRunRegistry at the original pilotHome path.",
        ready: "Registry methods await the selected owner's readiness.",
        stopAccepting: "Gateway stops new submissions before its original turn drains.",
        drain: "Gateway awaits accepted registry writes in its original producer pump.",
        dispose: "RunRegistryPort declares no disposer; injected lifetime remains with its owner.",
        rollback: "No registry operation is retried or undone by composition.",
      },
    },
    {
      ...base, moduleId: "M21.b", instanceId: "gateway:client", contract: "host.gateway",
      implementationId: "InProcessGateway",
      provides: [
        { port: "gateway-run-reader", version: "1", methods: ["runGet", "runEvents", "runReattach"], capabilities: ["scoped-run-events", "explicit-gap"] },
        { port: "CronAgentGatewayPort", version: "1", methods: ["submitTurn", "abortTurn", "closeSession"], capabilities: [] },
        { port: "AlwaysOnAgentGatewayPort", version: "1", methods: ["submitTurn", "abortTurn", "closeSession"], capabilities: [] },
      ],
      requires: [
        { providerId: "gateway:entity-store", port: "entity-observation", version: "1", methods: ["query"] },
        { providerId: "gateway:run-registry", port: "run-registry", version: "1", methods: [...methods] },
      ],
      state: [{ entity: "gateway.delivery", field: "queues/fences", kind: "ephemeral", source: "Original in-flight Gateway operations",
        revision: "runId/exact handle", persistenceOwner: "none; business facts remain with Host Transcript" }],
      lifecycle: {
        activate: "Construct the original Gateway after selected reader providers.", ready: "Synchronous construction; provider queries await readiness.",
        stopAccepting: "Original Gateway/router disposal seals new work.", drain: "Await original admissions, pumps and session handles.",
        dispose: "Original local lifecycle bundle releases owned resources.", rollback: "Original owner releases each acquired resource; declarations allocate none.",
      },
    },
  ]);
}

function normalizeMcpPermissionSegment(value: string): string {
  const normalized = value.replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return normalized || value;
}
