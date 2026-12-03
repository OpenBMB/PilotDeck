import { SessionExecutionManager, type SessionExecutionOptions } from "../sandbox/SessionExecutionManager.js";
import { FileSessionExecutionIdentityStore } from "../sandbox/SessionExecutionIdentityStore.js";
import { createSessionMcpRuntime, createSessionLspService } from "../sandbox/SessionExecutionServices.js";
import { createLspTool } from "../tool/builtin/lsp.js";
import { createRemoteCheckpointWorkspace } from "../sandbox/openshell/RemoteCheckpointWorkspace.js";
import type { CheckpointStore } from "../session/checkpoints/WorkspaceCheckpoints.js";
import { createSessionExecutionTools } from "../sandbox/SessionExecutionTools.js";
import type { SessionExecutionHandle } from "../sandbox/SessionExecutionProvider.js";
import { generateCronTaskDetails } from "../cron/runtime/CronTaskDetails.js";
import type { CreateCronRuntimeOptions } from "../cron/runtime/CronRuntime.js";
import { VideoStore } from "../tool/builtin/videos/VideoStore.js";
import { PythonRuntimeManager, withPythonMcpEnvironment, type PythonRuntimeSnapshot } from '../runtime/pythonRuntime.js';
import { getGitRuntimeStatus } from '../runtime/gitRuntime.js';
import { VideoJobManager } from "../tool/builtin/videos/VideoJobManager.js";
import { createSubagentVideoPreparation, createSubagentVideoInheritance } from "./subagentVideoInheritance.js";
import { ImageStore } from "../tool/builtin/images/ImageStore.js";
import { createSubagentImageInheritance, createSubagentImagePreparation } from "./subagentImageInheritance.js";
import { acquireWorkspaceOperation, operationContext } from "../session/checkpoints/WorkspaceCoordinator.js";
import { runWorkspaceFileOperation } from "../session/checkpoints/workspaceFileOperation.js";
import type { ExplicitModelSelection } from "../gateway/protocol/types.js";
import { isOptionalFeatureEnabled } from "../pilot/config/optionalFeature.js";
import { resolveWebSearchConfig } from "../pilot/config/webSearchConfig.js";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync as mkdirSyncFs, renameSync, readFileSync, watchFile, unwatchFile } from "node:fs";
import { dirname, resolve, join as joinPath } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { EdgeClawMemoryService } from "edgeclaw-memory-core";
import type { SessionConfigOverrides } from "../always-on/runtime/SessionConfigOverrides.js";
import {
  createAgentEventBuffer,
  createAgentSessionWithStorage,
  type AgentRuntimeConfig,
  type AgentRuntimeDependencies,
  type AgentSession,
  type CreateAgentSessionOptions,
} from "../agent/index.js";
import { resolveRoutedModelMaxContextTokens } from "../agent/runtime/modelContextWindow.js";
import {
  AutoCompactionPolicy,
  CompactionEngine,
  ContextOverflowRecovery,
  DefaultContextRuntime,
  DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
  InstructionDiscovery,
  MicroCompactionEngine,
  PluginRuntimeExtensionResolver,
  SnipEngine,
  TokenAccountingRuntime,
  TokenBudgetManager,
  ToolResultBudget,
  createEdgeClawMemoryProviderFromConfig,
} from "../context/index.js";
import { WorkspaceCheckpoints, getCheckpointStore, CheckpointError } from "../session/checkpoints/WorkspaceCheckpoints.js";
import { activeTranscriptEntries } from "../session/transcript/CompactSnapshot.js";
import { runRepositoryOperation, repositoryRoot, repositoryCommonDirectory } from "../session/checkpoints/repositoryOperation.js";
import type { AgentSubagentTranscriptHooks } from "../agent/runtime/AgentRuntimeDependencies.js";
import { createPlanTodoStateManager } from "../agent/runtime/PlanTodoState.js";
import { HookRuntime, PluginRuntime } from "../extension/index.js";
import { LifecycleRuntime } from "../lifecycle/index.js";
import {
  GatewayElicitationChannel,
  InProcessGateway,
  type InProcessGatewayOptions,
  SessionRouter,
  isGatewayMemoryDiagnosticsEnabled,
  logGatewayMemoryDiagnostic,
  summarizeCanonicalMessages,
  type Gateway,
  type GatewayCronController,
  type GatewayProjectStorageOptions,
  type GatewaySessionContext,
  type ListSessionsInput,
  type ListSessionsResult,
} from "../gateway/index.js";
import {
  GATEWAY_PERMISSION_CALLBACK_NAME,
  createGatewayPermissionHook,
} from "../gateway/permission/createGatewayPermissionHook.js";
import {
  McpRuntime,
  createMcpToolDefinitionsFromRuntime,
  loadMcpServerConfig,
  parsePluginMcpServers,
} from "../mcp/index.js";
import { createModelRuntime, type ModelRuntime } from "../model/index.js";
import { UsageCounter, withUsageCounter } from "../model/usage/UsageCounter.js";
import { createDefaultPermissionContext, type PermissionRule } from "../permission/index.js";
import {
  ensureWritableDirectory,
  loadPilotConfig,
  resolvePilotHome,
  resolveProjectStorageId,
  resolveRuntimeArtifactFallbackDir,
  type PilotProxyConfig,
} from "../pilot/index.js";
import { createPilotConfigStoreSync, type PilotConfigStore } from "../pilot/config/PilotConfigStore.js";
import type { PilotAgentModelSelection, PilotConfigSnapshot } from "../pilot/config/types.js";
import { DEFAULT_JUDGE_TIMEOUT_MS, DEFAULT_ALLOWED_TOOLS, DEFAULT_TRIGGER_TIERS, type RouterConfig } from "../router/config/schema.js";
import { createAgentProjectSessionStorage, listProjectSessions, readTranscript, replayTranscriptEntries, resumeAgentSession } from "../session/index.js";
import { sanitizeSessionIdForPath } from "../session/storage/ProjectSessionStorage.js";
import { createSessionTitleGenerator } from "../session/title/SessionTitleGenerator.js";
import { readWebSessionMessages, readSubagentWebMessages } from "../web/server/readSessionMessages.js";
import { forkWebSession } from "../web/server/forkSession.js";
import {
  finalizeLastWebSessionTurnReplacement,
  recoverPendingLastTurnReplacements,
  replaceLastWebSessionTurn,
} from "../web/server/replaceLastTurn.js";
import { createRegisteredWebProjectResolver, describeWebProject, listRegisteredWebProjects, listWebProjects } from "../web/server/listProjects.js";
import { BackgroundTaskRuntime, type BackgroundTaskCompletionEvent } from "../task/runtime/BackgroundTaskRuntime.js";
import { createBuiltinRegistry, createPlanFileManager, filterAvailableTools } from "../tool/index.js";
import type {
  PilotDeckElicitationChannel,
  PilotDeckToolDefinition,
  PilotDeckUnavailableToolDiagnostic,
  ToolRegistry,
} from "../tool/index.js";
import { createRouterRuntime, type RouterRuntime } from "../router/index.js";
import { SessionRouterStore } from "../router/session/SessionRouterStore.js";
import type { RouterEventBus, RouterEvent } from "../router/protocol/events.js";
import type { EdgeClawMemoryProvider } from "../context/index.js";
import { loadBuiltinPlugins } from "../extension/plugins/builtin/loadBuiltinPlugins.js";
import { SkillManager, migrateLegacyBundledSkillCopies } from "../extension/skills/index.js";
import { getPilotDeckInstallCommand, patchProjectScopedMcpSpec } from "../mcp/runtime/projectMcpSpec.js";
import { createMcpToolCatalogRefresher } from "../mcp/runtime/McpToolRegistryBinding.js";
import { ExtensionWatchManager, type ExtensionWatchEvent } from "./ExtensionWatchManager.js";
import { createTelemetryCollector, type TelemetryClient } from "../telemetry/index.js";
import { UploadStore } from "../gateway/dialog/UploadStore.js";
import { DialogGatewayError } from "../gateway/dialog/errors.js";
import { listModelCatalog, normalizeSessionModelSelection, restoreSessionModelSelection, validateExplicitModelSelection, validateModelSelection } from "../gateway/dialog/modelCatalog.js";
import { createDialogProjectRegistry } from "../gateway/dialog/projectRegistry.js";
import type { SessionModelSelection } from "../gateway/protocol/types.js";
import { listCommands } from "../gateway/dialog/commands.js";

export type CreateLocalGatewayOptions = {
  /** Trusted host composition, never turn input. */
  sessionExecution?: SessionExecutionOptions;
  projectRoot?: string;
  pilotHome?: string;
  /** Read-only skills shipped with this PilotDeck build. Auto-discovered when omitted. */
  builtinSkillsRoot?: string;
  env?: Record<string, string | undefined>;
  permissionMode?: AgentRuntimeConfig["permissionMode"];
  /** Tools merged into every per-project ToolRegistry. */
  extraTools?: PilotDeckToolDefinition[];
  /** Per-sessionKey config overrides (cwd / permissionMode). */
  sessionOverrides?: SessionConfigOverrides;
  /** Optional Cron runtime controller exposed through Gateway management methods. */
  cron?: GatewayCronController;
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
  /**
   * Fallback project root used as the agent cwd when no explicit
   * `projectKey` is provided (e.g. IM channels without a bound project).
   * Defaults to `projectRoot` when omitted; server mode should set this
   * to `pilotHome` so IM sessions land in the general workspace instead
   * of the gateway process's cwd.
   */
  fallbackProjectRoot?: string;
  /**
   * When true, `ask_user_question` tool calls are answered automatically
   * (first option selected) instead of waiting for a human. Intended for
   * benchmark / headless runs where no interactive user is present.
   */
  autoElicitation?: boolean;
  telemetry?: TelemetryClient;
};

export type SubsystemUpdate = {
  extraTools: PilotDeckToolDefinition[];
  sessionOverrides?: SessionConfigOverrides;
  cron?: GatewayCronController;
  alwaysOnApply?: InProcessGatewayOptions["alwaysOnApply"];
  alwaysOnRerunPlan?: InProcessGatewayOptions["alwaysOnRerunPlan"];
};

export type CreateLocalGatewayResult = {
  disposeExecution: () => Promise<void>;
  generateTaskDetails: NonNullable<CreateCronRuntimeOptions["generateTaskDetails"]>;
  gateway: Gateway;
  configStore: PilotConfigStore;
  registry: ProjectRuntimeRegistry;
  dispose: () => void;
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
    fallbackDir: resolveRuntimeArtifactFallbackDir({
      pilotHome: input.pilotHome,
      purpose: "browser_screenshots",
      key: `${projectId}-${sessionId}`,
    }),
    purpose: "browser_screenshots",
  }).dir;
}

export function createLocalGateway(options: CreateLocalGatewayOptions = {}): CreateLocalGatewayResult {
  const baseEnv = options.env ?? process.env;
  const projectRoot = resolve(options.projectRoot ?? process.cwd());
  const pilotHome = options.pilotHome ?? resolvePilotHome(baseEnv);
  const replacementTransactionOwner = { instanceId: randomUUID(), pid: process.pid };
  const replacementRecovery = recoverPendingLastTurnReplacements(pilotHome);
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
      `[pilotdeck] Could not recover replacement transaction for ${failure.transcriptPath}: ${failure.message}`,
    );
  }
  const env = options.pilotHome ? { ...baseEnv, PILOT_HOME: pilotHome } : baseEnv;
  const builtinSkillsRoot = resolveBuiltinSkillsRoot(options.builtinSkillsRoot, env);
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
  const now = () => new Date();
  const telemetry = options.telemetry ?? createTelemetryCollector({ env, pilotHome });
  const ownsTelemetry = !options.telemetry;
  let registry!: ProjectRuntimeRegistry;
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
  const fallbackProjectRoot = options.fallbackProjectRoot ?? projectRoot;
  registry = new ProjectRuntimeRegistry({
    sessionExecution: options.sessionExecution,
    fallbackProjectRoot,
    pilotHome,
    builtinSkillsRoot,
    env,
    permissionMode: options.permissionMode ?? "default",
    now,
    extraTools: options.extraTools,
    sessionOverrides: options.sessionOverrides,
    additionalWorkingDirectories: options.additionalWorkingDirectories,
    modelFactory: options.__testModelFactory,
    autoElicitation: options.autoElicitation,
    telemetry,
    onProjectActivated: (activeProjectRoot) => extensionWatchManager.watchProject(activeProjectRoot),
  });
  const defaultRuntime = registry.resolve();
  const memoryDiagnosticsEnabled = isGatewayMemoryDiagnosticsEnabled(
    env,
    defaultRuntime.snapshot.config.gateway?.memoryDiagnostics,
  );

  const configStore = createPilotConfigStoreSync({ projectRoot, env });
  const stopConfigWatching = configStore.startWatching();
  const stopExtensionWatching = extensionWatchManager.start();

  let boundServer: { broadcastNotification(name: string, payload?: unknown): void } | undefined;
  const managedMcpPath = process.env.PILOTDECK_COMPUTER_USE_MCP_CONFIG;
  const readManagedRevision = () => {
    if (!managedMcpPath) return '';
    try { return createHash('sha256').update(readFileSync(managedMcpPath)).digest('hex'); } catch { return ''; }
  };
  let managedMcpRevision = readManagedRevision();
  const refreshManagedMcp = () => {
    const revision = readManagedRevision();
    if (revision === managedMcpRevision) return;
    managedMcpRevision = revision;
    registry.invalidate();
    router?.markAllDirty('extension_changed');
    boundServer?.broadcastNotification('config_changed', { changedPaths: ['computerUse'], changeClasses: ['extension-changed'] });
  };
  if (managedMcpPath) watchFile(managedMcpPath, { interval: 250, persistent: false }, refreshManagedMcp);
  const configChangeLifecycle = new LifecycleRuntime(new HookRuntime({}));

  configStore.subscribe((event) => {
    const { changeClasses, changedPaths } = event;
    if (changeClasses.length === 0) {
      return;
    }
    if (changeClasses.every((c) => c === "restart-required")) {
      // eslint-disable-next-line no-console
      console.warn("[pilotdeck] Config change requires process restart:", changedPaths.join(", "));
      return;
    }
    // eslint-disable-next-line no-console
    console.log("[pilotdeck] Config reloaded, invalidating runtimes:", changedPaths.join(", "));
    registry.invalidate();
    if (memoryDiagnosticsEnabled) {
      logGatewayMemoryDiagnostic({
        event: "runtime_invalidated",
        sessionCount: router?.cachedSessionCount(),
        projectKey: projectRoot,
        reason: "config_changed",
      });
    }
    router?.markAllDirty("config_changed");
    configChangeLifecycle.dispatch({
      event: "ConfigChange",
      baseInput: { sessionId: "", transcriptPath: "", cwd: projectRoot },
      payload: { changedPaths, changeClasses },
      matchQuery: "ConfigChange",
    }).catch(() => {});
    boundServer?.broadcastNotification("config_changed", { changedPaths, changeClasses });
  });

  router = new SessionRouter({
    createSession: (ctx) => registry.createSession(ctx),
    recreateSession: (ctx, session) => registry.recreateSession(ctx, session),
    listSessions: (input) => registry.listSessions(input),
    idleSessionTimeoutMs:
      (defaultRuntime.snapshot.config.gateway?.idleSessionTimeoutMinutes ?? 30) * 60_000,
    idleSweepIntervalMs:
      Math.max(0, defaultRuntime.snapshot.config.gateway?.idleSweepIntervalSeconds ?? 60) * 1_000,
    now,
    onSessionEvict: (sessionKey) => registry.evictSessionMcp(sessionKey),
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
  });
  const skillManager = new SkillManager({ pilotHome, builtinSkillsRoot, env });
  const dialogProjects = createDialogProjectRegistry({
    pilotHome,
    listProjects: () => listRegisteredWebProjects({ pilotHome }),
    resolveProject: createRegisteredWebProjectResolver({ pilotHome }),
  });
  const uploadStore = new UploadStore({
    listProjects: dialogProjects.listProjectKeys,
    resolveProject: dialogProjects.resolveProjectKey,
  });
  const readSavedModel = async (projectKey: string, sessionKey: string): Promise<SessionModelSelection | undefined> => {
    if (!sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
    const storage = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome, sessionId: sessionKey, now });
    const replay = replayTranscriptEntries((await readTranscript(storage.transcriptPath)).entries);
    return replay.metadata.modelSelection ? restoreSessionModelSelection(projectKey, replay.metadata.modelSelection, env) : undefined;
  };
  const modelResult = async (projectKey: string, sessionKey: string, saved?: SessionModelSelection) => {
    const snapshot = loadPilotConfig({ projectRoot: projectKey, env }).config;
    const explicit = saved?.mode === "model" ? saved : undefined;
    return {
      projectKey,
      sessionKey,
      ...(saved ? { saved } : {}),
      effective: explicit ? {
        provider: explicit.provider,
        model: explicit.model,
        source: "session" as const,
        reasoning: explicit.reasoning,
        speed: explicit.speed,
      } : {
        provider: snapshot.agent.model.provider,
        model: snapshot.agent.model.model,
        source: snapshot.router?.enabled ? "router" as const : "default" as const,
      },
    };
  };
  const gateway = new InProcessGateway(router, {
    activeBackgroundTaskCount: () => registry.activeBackgroundTaskCount(),
    funasrInstallCommand: getPilotDeckInstallCommand(),
    now,
    serverInfo: { mode: "in_process", projectKey: projectRoot },
    telemetry,
    toolResultsDir: resolve(tmpdir(), "pilotdeck-tool-output", process.pid.toString()),
    cron: options.cron,
    skillManager,
    async manageCheckpoints(input) {
      if (!input.sessionKey?.trim() || !["list", "diff", "preview", "restore", "undo", "git", "filesystem"].includes(input.action)) throw new CheckpointError("INVALID_ACTION", "A conversation and valid checkpoint action are required.");
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey);
      if (options.sessionExecution && (input.action === "git" || input.action === "filesystem")) {
        throw new CheckpointError("UNSUPPORTED", "Sandbox repository and filesystem management are unsupported.");
      }
      return registry.withCheckpointStore(projectKey, input.sessionKey, async store => {
        if (input.action === "filesystem") return runWorkspaceFileOperation(projectKey, pilotHome, input.fileOperation);
        if (input.action === "list" || input.action === "diff") {
          if (!store.busy && !router.hasActiveTurn(input.sessionKey)) {
            const release = await store.acquire();
            try { await store.recoverInterrupted(input.sessionKey); } finally { release(); }
          }
          const storage = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome, sessionId: input.sessionKey, now });
          const { entries } = await readTranscript(storage.transcriptPath);
          const activeTurns = new Set(activeTranscriptEntries(entries).filter(entry => entry.type === "accepted_input").map(entry => entry.turnId));
          if (input.action === "diff") return store.diff(input.sessionKey, input.checkpointId ?? "", input.filePath ?? "", input.scope, activeTurns);
          const checkpoints = await store.list(input.sessionKey);
          const latest = checkpoints.filter(item => item.phase === "after").at(-1);
          const sessionChanges = latest ? await store.selectChanges(latest, "session", activeTurns) : [];
          return {
            checkpoints: checkpoints.map(checkpoint => ({ ...store.summary(checkpoint), activeBranch: activeTurns.has(checkpoint.turnId) })),
            sessionChanges: latest ? store.summary({ ...latest, changes: sessionChanges }).changes : [],
            sessionRevision: createHash("sha256").update(JSON.stringify(sessionChanges)).digest("hex"),
            operations: (await store.operations(input.sessionKey)).map(({ id, status, applied, skipped, createdAt, mode, checkpointId, undoOf }) => ({ id, status, applied, skipped, createdAt, mode, checkpointId, undoOf })),
            busy: store.busy, busyReason: store.busyReason,
          };
        }
        const requestedMode = input.mode ?? (input.action === "restore" && input.planId ? (await store.readPlan(input.sessionKey, input.planId)).mode
          : input.action === "undo" ? (await store.operations(input.sessionKey)).find(item => item.id === input.operationId)?.mode : undefined);
        const conversationOnly = requestedMode === "conversation";
        if ((!conversationOnly && store.busy) || (input.action !== "git" && router.hasActiveTurn(input.sessionKey))) throw new CheckpointError("WORKSPACE_BUSY", store.busyReason ?? "The conversation is running. Stop this turn before restoring its history.");
        if (input.action === "git") {
          const root = input.repositoryOperation?.operation === "init" ? projectKey : await repositoryRoot(projectKey);
          const repositoryStore = await getCheckpointStore(root, pilotHome);
          if (repositoryStore.busy) throw new CheckpointError("WORKSPACE_BUSY", "The repository is being modified. Stop active turns and background tasks before operating Git.");
          return repositoryStore.withExclusive(async () => {
            const common = input.repositoryOperation?.operation === "init" ? undefined : await repositoryCommonDirectory(root);
            const release = common ? await acquireWorkspaceOperation(common, { owner: operationContext.getStore()?.owner }) : () => {};
            const action = input.repositoryOperation;
            const invalidates = action?.operation === "checkout" || (action?.operation === "legacy" && ["checkout", "create-branch", "pull", "discard", "delete-untracked"].includes(action.legacyAction ?? ""));
            try { return await runRepositoryOperation(projectKey, action!); }
            finally { try { if (invalidates) await repositoryStore.invalidateWorkspace(); } finally { release(); } }
          });
        }
        const runId = `checkpoint:${randomUUID()}`;
        if (!router.beginTurn(input.sessionKey, runId)) throw new CheckpointError("WORKSPACE_BUSY", "The conversation is busy.");
        const perform = async () => {
          await router.close(input.sessionKey);
          const storage = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome, sessionId: input.sessionKey, now });
          const { entries, diagnostics } = await readTranscript(storage.transcriptPath);
          if (diagnostics.some(item => item.severity === "error")) throw new CheckpointError("TRANSCRIPT_UNAVAILABLE", "Conversation history cannot be read safely.");
          const activeEntries = activeTranscriptEntries(entries);
          const activeTurns = new Set(activeEntries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId));
          const messages = replayTranscriptEntries(entries).messages;
          if (input.action === "preview") {
            const checkpoint = await store.readCheckpoint(input.checkpointId ?? "", input.sessionKey);
            if (input.scope === "since" && !activeTurns.has(checkpoint.turnId)) throw new CheckpointError("CONTEXT_UNAVAILABLE", "This turn is on a previous conversation branch. Review and restore this turn individually.");
            const first = input.scope === "session" ? (await store.list(input.sessionKey)).find(item => item.phase === "before" && activeTurns.has(item.turnId)) : checkpoint;
            const cutoff = activeEntries.findIndex(entry => entry.type === "accepted_input" && entry.turnId === first?.turnId);
            if (input.mode !== "files" && input.mode !== undefined && cutoff < 0) throw new CheckpointError("CONTEXT_UNAVAILABLE", "This turn is not on the active conversation branch.");
            return store.preview(input.sessionKey, checkpoint.id, input.scope, input.mode, {
              contextBeforeHash: await store.putObject(Buffer.from(JSON.stringify(messages))),
              visibleBeforeSequences: activeEntries.map(entry => entry.sequence),
              visibleSequences: (cutoff < 0 ? activeEntries : activeEntries.slice(0, cutoff)).map(entry => entry.sequence),
            }, activeTurns);
          }
          if (input.action === "undo") {
            const boundaryIndex = activeEntries.findIndex(entry => entry.type === "control_boundary" && entry.boundary.kind === "restore" && entry.boundary.operationId === input.operationId);
            const laterTurn = boundaryIndex < 0 || activeEntries.slice(boundaryIndex + 1).some(entry => entry.type === "accepted_input");
            return store.undoPreview(input.sessionKey, input.operationId ?? "", {
              contextBeforeHash: await store.putObject(Buffer.from(JSON.stringify(messages))), visibleBeforeSequences: activeEntries.map(entry => entry.sequence),
              ...(laterTurn ? { mode: "files" } : {}),
            });
          }
          const plan = await store.readPlan(input.sessionKey, input.planId ?? "");
          if (plan.mode !== "files" && plan.contextBeforeHash !== await store.putObject(Buffer.from(JSON.stringify(messages)))) throw new CheckpointError("STALE_PLAN", "The conversation changed after the preview. Review the restore again.");
          const operation = await store.restore(input.sessionKey, input.planId ?? "", input.paths);
          if (!entries.some(entry => entry.type === "control_boundary" && entry.boundary.kind === "restore" && entry.boundary.operationId === operation.id)) {
            const last = entries.at(-1);
            storage.transcript.restoreState(last?.sequence ?? 0, last?.entryId ?? null);
            const restored = operation.mode === "files" ? messages : JSON.parse((await store.readObject(operation.contextHash!)).toString("utf8")) as import("../model/index.js").CanonicalMessage[];
            restored.push({ role: "user", content: [{ type: "text", text: `The user restored local files. Restored paths: ${operation.applied.join(", ") || "none"}. Preserved or conflicting paths: ${operation.skipped.join(", ") || "none"}. Re-read affected files before continuing; the current filesystem is authoritative.` }], metadata: { synthetic: true, purpose: "file-restoration" } });
            await storage.transcript.recordControlBoundary(input.sessionKey, runId, { kind: "restore", operationId: operation.id, snapshot: { version: 1, messages: restored }, visibleSequences: operation.mode === "files" ? activeEntries.map(entry => entry.sequence) : operation.visibleSequences ?? [] });
            await storage.transcript.recordAgentStatusMessage(input.sessionKey, runId, { event: "files_restored", kind: "status", text: operation.mode === "conversation" ? "对话已回退，文件保持不变" : `已恢复 ${operation.applied.length} 个文件，保留 ${operation.skipped.length} 个文件`, detail: { operationId: operation.id, files: operation.applied, skipped: operation.skipped } });
          }
          return operation;
        };
        try {
          if (!conversationOnly) return await store.withExclusive(perform);
          const unpin = await store.pin();
          try { return await perform(); } finally { unpin(); }
        } finally { router.endTurn(input.sessionKey, runId); }
      });
    },
    async commandsList(input) {
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey);
      return listCommands({ ...input, projectKey }, pilotHome);
    },
    async modelCatalogList(input) {
      return listModelCatalog(input, env);
    },
    async sessionModelGet(input) {
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey);
      return modelResult(projectKey, input.sessionKey, await readSavedModel(projectKey, input.sessionKey));
    },
    async sessionModelSet(input) {
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey);
      if (router.hasActiveTurn(input.sessionKey)) throw new DialogGatewayError("SESSION_BUSY", "Cannot change the model during an active turn.");
      if (!input.selection || typeof input.selection !== "object") throw new DialogGatewayError("INVALID_MODEL_OVERRIDE", "selection is required.");
      validateModelSelection(projectKey, input.selection, env);
      input = { ...input, selection: normalizeSessionModelSelection(input.selection) };
      const storage = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome, sessionId: input.sessionKey, now });
      await storage.transcript.recordSessionMetadata(input.sessionKey, "model-selection", {
        modelSelection: input.selection,
        updatedAt: now().toISOString(),
      });
      await router.close(input.sessionKey);
      return modelResult(projectKey, input.sessionKey, input.selection);
    },
    async sessionModelClear(input) {
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey);
      if (!input.sessionKey?.trim()) throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
      if (router.hasActiveTurn(input.sessionKey)) throw new DialogGatewayError("SESSION_BUSY", "Cannot clear the model during an active turn.");
      const storage = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome, sessionId: input.sessionKey, now });
      await storage.transcript.recordSessionMetadata(input.sessionKey, "model-selection-clear", {
        modelSelection: null,
        updatedAt: now().toISOString(),
      });
      await router.close(input.sessionKey);
    },
    async resolveTurnModelSelection(input) {
      const projectKey = await dialogProjects.resolveProjectKey(input.projectKey ?? fallbackProjectRoot);
      if (input.modelSelection !== undefined && input.modelOverride !== undefined) {
        throw new DialogGatewayError("INVALID_MODEL_OVERRIDE", "Specify modelSelection or modelOverride, not both.");
      }
      if (input.modelSelection !== undefined) {
        validateModelSelection(projectKey, input.modelSelection, env);
        return input.modelSelection.mode === "model"
          ? { selection: normalizeSessionModelSelection(input.modelSelection) as ExplicitModelSelection, source: "turn" as const }
          : { source: "router" as const };
      }
      if (input.modelOverride) {
        validateExplicitModelSelection(projectKey, input.modelOverride, env);
        return { selection: normalizeSessionModelSelection(input.modelOverride) as ExplicitModelSelection, source: "turn" as const };
      }
      const saved = await readSavedModel(projectKey, input.sessionKey);
      if (saved) validateModelSelection(projectKey, saved, env);
      if (saved?.mode === "model") {
        return { selection: saved, source: "session" as const };
      }
      const config = loadPilotConfig({ projectRoot: projectKey, env }).config;
      return { source: config.router?.enabled ? "router" as const : "default" as const };
    },
    async resolveUploadedAttachments(input) {
      const resolved = await Promise.all(input.uploads.map(async (upload) => ({
        uploadId: upload.uploadId,
        attachments: await uploadStore.verifyAttachment(upload.uploadId, input.projectKey, upload.attachmentIds),
      })));
      return resolved.flatMap(({ uploadId, attachments }) => attachments.map((attachment) => ({
          type: attachment.mimeType?.startsWith("image/") ? "image" as const : "file" as const,
          name: attachment.name,
          path: attachment.path,
          mimeType: attachment.mimeType,
          bytes: attachment.bytes,
          metadata: {
            channelKey: "web",
            uploadId,
            attachmentId: attachment.attachmentId,
            relativePath: attachment.relativePath,
            sha256: attachment.sha256,
          },
        })));
    },
    setSessionCwd: (sessionKey, cwd) => registry.setSessionCwd(sessionKey, cwd),
    readSessionMessages: (input) =>
      readWebSessionMessages(input, {
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        maxContextTokens: defaultRuntime.snapshot.config.agent.maxContextTokens,
        maxOutputTokens: defaultRuntime.snapshot.config.agent.maxOutputTokens,
        now,
      }),
    readSubagentMessages: (input) =>
      readSubagentWebMessages(input, {
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        now,
      }),
    forkSession: (input) =>
      forkWebSession(input, {
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        now,
      }),
    replaceLastTurn: (input) =>
      replaceLastWebSessionTurn(input, {
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        now,
        transactionOwner: replacementTransactionOwner,
      }),
    finalizeLastTurnReplacement: (input) =>
      finalizeLastWebSessionTurnReplacement(input, {
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        now,
      }),
    async recordAgentStatusMessage(input) {
      const storage = createAgentProjectSessionStorage({
        projectRoot: input.projectKey ? input.projectKey : fallbackProjectRoot,
        pilotHome,
        sessionId: input.sessionKey,
        now,
      });
      await storage.transcript.recordAgentStatusMessage(input.sessionKey, input.turnId, input.status);
      return { recorded: true };
    },
    listProjects: () =>
      listWebProjects({ pilotHome }),
    describeProject: (input) =>
      describeWebProject(input.projectKey, { pilotHome }),
    async reloadConfig() {
      let changedPaths: string[] = [];
      const unsubscribe = configStore.subscribe((event) => {
        changedPaths = event.changedPaths;
      });
      try {
        await configStore.reload("rpc");
      } finally {
        unsubscribe();
      }
      return { reloaded: true, changedPaths };
    },
    getGitRuntimeStatus: () => getGitRuntimeStatus({ env }),
    async getPythonRuntimeStatus(input) {
      if (input?.initialize === false) return registry.inspectPython(configStore.getSnapshot().config.runtime?.python.enabled ?? true);
      await configStore.reload('python-status');
      const enabled = configStore.getSnapshot().config.runtime?.python.enabled ?? true;
      const result = await registry.refreshPython(enabled);
      if (result.changed) router?.markAllDirty('python_environment_changed');
      return result.snapshot.status;
    },
    async reloadExtensions(input) {
      const changedPaths = input?.changedPaths ?? [];
      if (input?.projectKey) {
        // eslint-disable-next-line no-console
        console.log(
          `[pilotdeck] Extensions reload requested for project ${input.projectKey}:`,
          changedPaths.join(", ") || "(manual)",
        );
        registry.invalidate(input.projectKey);
        router?.markProjectDirty(input.projectKey, "extension_changed");
      } else {
        // eslint-disable-next-line no-console
        console.log("[pilotdeck] Extensions reload requested for all runtimes:", changedPaths.join(", ") || "(manual)");
        registry.invalidate();
        router?.markAllDirty("extension_changed");
      }
      boundServer?.broadcastNotification("config_changed", {
        changedPaths,
        changeClasses: ["extension-changed"],
      });
      return { reloaded: true, changedPaths };
    },
    // Defensive: re-check the on-disk config at the start of every
    // turn so an apiKey/url edit applied between two messages takes
    // effect on the next one, even if the fs watcher missed it.
    // Singleton-deduped inside PilotConfigStore.reload — concurrent
    // turns share a single in-flight read, and unchanged config is a
    // no-op (no invalidation, no session recreation).
    async refreshConfigBeforeTurn() {
      await configStore.reload("turn-start");
      refreshManagedMcp();
      const result = await registry.refreshPython(configStore.getSnapshot().config.runtime?.python.enabled ?? true);
      if (result.changed) router?.markAllDirty('python_environment_changed');
    },
    afterTurnCompleted: ({ sessionKey, projectKey, runId }) => {
      if (memoryDiagnosticsEnabled) {
        const snapshot = router?.snapshotSession(sessionKey);
        logGatewayMemoryDiagnostic({
          event: "turn_completed",
          sessionCount: router?.cachedSessionCount(),
          session: {
            sessionKey,
            projectKey,
            runId,
            ...(snapshot ? summarizeCanonicalMessages(snapshot.messages) : {}),
          },
        });
      }
      registry.scheduleMemoryMaintenance(projectKey ?? projectRoot);
    },
  });
  // Hand the gateway back to the registry so per-session creation can
  // build a `GatewayElicitationChannel` against this gateway's bus +
  // emit-sink (B1).
  registry.setGateway(gateway);
  return {
    disposeExecution: () => registry.disposeExecution(),
    gateway,
    configStore,
    registry,
    generateTaskDetails: async (task, signal, mode) => {
      const runtime = registry.resolve(task.projectKey);
      return generateCronTaskDetails({ text: task.message, sessionId: task.sessionKey, taskId: task.taskId,
        signal, mode, modelRuntime: runtime.model, model: task.modelSelection ?? runtime.snapshot.config.agent.model,
        onFallback: mode === "title-and-instructions" ? reason => {
          console.warn("[cron] Task instruction generation used the original input", { taskId: task.taskId, reason });
        } : undefined });
    },
    dispose: () => {
      registry.shutdown();
      router?.shutdown();
      stopConfigWatching();
      stopExtensionWatching();
      if (managedMcpPath) unwatchFile(managedMcpPath, refreshManagedMcp);
      if (ownsTelemetry) {
        void telemetry.shutdown();
      }
    },
    bindServer: (server) => { boundServer = server; },
    isProjectBusy: (projectKey: string) => router!.hasActiveUserTurn(projectKey),
    updateSubsystems: (update: SubsystemUpdate) => {
      registry.updateSubsystems({
        extraTools: update.extraTools,
        sessionOverrides: update.sessionOverrides,
      });
      gateway.setCronController(update.cron);
      gateway.setAlwaysOnApply(update.alwaysOnApply);
      gateway.setAlwaysOnRerunPlan(update.alwaysOnRerunPlan);
    },
  };
}

function resolveBuiltinSkillsRoot(
  configuredRoot: string | undefined,
  env: Record<string, string | undefined>,
): string {
  const explicit = configuredRoot ?? env.PILOTDECK_BUNDLED_SKILLS_DIR;
  if (explicit) return resolve(explicit);

  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    joinPath(moduleDir, "..", "..", "skills"),
    joinPath(moduleDir, "..", "..", "..", "skills"),
    joinPath(process.cwd(), "skills"),
  ];
  return resolve(candidates.find((candidate) => existsSync(candidate)) ?? candidates[2]);
}

type ProjectRuntimeRegistryOptions = {
  sessionExecution?: SessionExecutionOptions;
  fallbackProjectRoot: string;
  pilotHome: string;
  builtinSkillsRoot?: string;
  env: Record<string, string | undefined>;
  permissionMode: AgentRuntimeConfig["permissionMode"];
  now: () => Date;
  extraTools?: PilotDeckToolDefinition[];
  sessionOverrides?: SessionConfigOverrides;
  additionalWorkingDirectories?: string[];
  /** @internal Test hook from `CreateLocalGatewayOptions.__testModelFactory`. */
  modelFactory?: (snapshot: PilotConfigSnapshot) => ModelRuntime;
  autoElicitation?: boolean;
  telemetry: TelemetryClient;
  onProjectActivated?: (projectRoot: string) => void;
};

type ProjectRuntime = {
  users: number;
  python?: PythonRuntimeSnapshot;
  projectRoot: string;
  snapshot: ReturnType<typeof loadPilotConfig>;
  model: ModelRuntime;
  tokenAccounting: TokenAccountingRuntime;
  router: RouterRuntime;
  pluginRuntime: PluginRuntime;
  tools: ToolRegistry;
  unavailableTools?: PilotDeckUnavailableToolDiagnostic[];
  projectStorage: GatewayProjectStorageOptions;
  /** Per-project background task runtime (shared across sessions). C5. */
  backgroundTasks: BackgroundTaskRuntime;
  /** Memory provider, undefined when memory is disabled in PilotConfig. */
  memory?: EdgeClawMemoryProvider;
  /** Backing memory service for maintenance / introspection. */
  memoryService?: EdgeClawMemoryService;
  /** Coalesced project-level memory maintenance loop. */
  memoryMaintenanceInFlight?: Promise<void>;
  memoryMaintenanceRequested?: boolean;
  /**
   * Lazily-started MCP runtime (C1). Built on first session creation by
   * `ensureMcpReady()` because plugin refresh + connect is async.
   * Only contains non-`perSession` servers (shared across sessions).
   */
  mcpRuntime?: McpRuntime;
  /** Tracks the in-flight `ensureMcpReady` promise so concurrent sessions share it. */
  mcpReady?: Promise<void>;
  /**
   * Server specs marked `perSession: true`. These are NOT started at the
   * project level — each agent session creates its own `McpRuntime` from
   * these specs so that e.g. browser-use gets an isolated process per
   * session.  Populated during `ensureMcpReady()`.
   */
  perSessionServerSpecs?: import("../mcp/protocol/types.js").PilotDeckMcpServerSpec[];
};

const DEFAULT_BROWSER_ACTION_TIMEOUT_MS = 30_000;
const DEFAULT_BROWSER_NAVIGATION_TIMEOUT_MS = 90_000;

class ProjectRuntimeRegistry {
  private readonly sessionExecution: SessionExecutionManager | undefined;
  private readonly executionHandles = new Map<string, SessionExecutionHandle>();
  disposeExecution(): Promise<void> { return this.sessionExecution?.dispose() ?? Promise.resolve(); }

  private async prepareSubagentExecution(
    runtime: ProjectRuntime,
    input: Parameters<NonNullable<AgentRuntimeDependencies["prepareSubagentExecution"]>>[0],
  ) {
    input.abortSignal?.throwIfAborted();
    const sessionKey = input.subagentSessionId;
    const handle = await this.sessionExecution!.acquire({
      projectRoot: runtime.projectRoot, sessionKey,
      subagent: { parentSessionKey: input.parentSessionId, subagentId: input.subagentId, subagentType: input.subagentType },
    });
    let mcp: McpRuntime | undefined;
    let lsp: ReturnType<typeof createSessionLspService> | undefined;
    let catalog: ReturnType<typeof createMcpToolCatalogRefresher> | undefined;
    const stop = handle.dispose.bind(handle);
    handle.dispose = async () => {
      try { await Promise.allSettled([mcp?.stop(), lsp?.dispose()]); }
      finally { await stop(); }
    };
    try {
      input.abortSignal?.throwIfAborted();
      const tools = runtime.tools.clone();
      const names: string[] = [];
      const raw = { ...runtime.pluginRuntime.mcpServers(),
        ...loadMcpServerConfig(runtime.projectRoot, this.options.pilotHome).servers };
      const specs = parsePluginMcpServers(raw).servers.filter(spec => spec.transport === "stdio")
        .map(spec => ({ ...spec, cwd: handle.hostWorkspaceRoot, perSession: false }));
      if (specs.length) {
        mcp = createSessionMcpRuntime(handle, specs);
        const statuses = await mcp.start();
        for (const status of statuses) if (status.status === "error") console.warn(`[pilotdeck] Subagent MCP ${status.serverId}: ${status.error}`);
        for (const tool of await createMcpToolDefinitionsFromRuntime(mcp)) {
          if (tools.has(tool.name)) tools.replace(tool); else tools.register(tool);
          names.push(tool.name);
        }
      }
      const configs = runtime.pluginRuntime.lspServers();
      if (Object.keys(configs).length) {
        lsp = createSessionLspService(handle, configs);
        const tool = createLspTool(lsp);
        if (tools.has(tool.name)) tools.replace(tool); else tools.register(tool);
        names.push(tool.name);
      }
      input.abortSignal?.throwIfAborted();
      const registry = createSessionExecutionTools(tools, handle, this.options.sessionExecution?.hostTools, names);
      catalog = createMcpToolCatalogRefresher(mcp ? [mcp] : [], tool => {
        const aliases = [tool.name, ...tool.aliases ?? []];
        return !aliases.some(name => handle.toolPolicy?.deny?.includes(name))
          && (!handle.toolPolicy?.allow || aliases.some(name => handle.toolPolicy!.allow!.includes(name)));
      });
      const permission = this.sessionExecution!.configuration(sessionKey)?.permissions;
      const cwd = handle.hostWorkspaceRoot!;
      const fileHistory = new WorkspaceCheckpoints(cwd, this.options.pilotHome,
        createRemoteCheckpointWorkspace(cwd, async () => handle));
      return {
        registry, refreshToolCatalog: catalog.refresh, fileHistory,
        config: {
          cwd, env: {}, permissionMode: permission?.mode ?? "default",
          permissionContext: createDefaultPermissionContext({
            cwd, mode: permission?.mode ?? "default", rules: permission?.rules,
            additionalWorkingDirectories: [...handle.additionalWorkingDirectories ?? []],
          }),
        },
        dispose: async () => { catalog?.dispose(); await this.sessionExecution!.release(sessionKey); },
      };
    } catch (error) {
      catalog?.dispose();
      await this.sessionExecution!.release(sessionKey);
      throw error;
    }
  }

  async withCheckpointStore<T>(projectRoot: string, sessionKey: string, task: (store: CheckpointStore) => Promise<T>): Promise<T> {
    if (!this.sessionExecution) return task(await getCheckpointStore(projectRoot, this.options.pilotHome));
    const existing = this.executionHandles.get(sessionKey);
    let temporary: SessionExecutionHandle | undefined;
    const acquire = async () => this.executionHandles.get(sessionKey)
      ?? (temporary ??= await this.sessionExecution!.acquire({ projectRoot, sessionKey }));
    const identity = existing ? undefined : await this.sessionExecution.readIdentity(sessionKey);
    if (!existing && !identity) throw new CheckpointError("CHECKPOINT_MISMATCH", "No sandbox identity exists for this session.");
    if (identity && identity.projectRoot !== projectRoot) throw new CheckpointError("CHECKPOINT_MISMATCH", "Sandbox belongs to another project.");
    const root = existing?.hostWorkspaceRoot ?? resolve(this.options.sessionExecution!.storageRoot, identity!.sandboxKey, "workspace");
    const remote = createRemoteCheckpointWorkspace(root!, acquire);
    try { return await task(await getCheckpointStore(root!, this.options.pilotHome, remote)); }
    finally { if (temporary) await this.sessionExecution.release(sessionKey); }
  }

  private readonly retired = new Set<ProjectRuntime>();
  private readonly python: PythonRuntimeManager;
  private readonly runtimes = new Map<string, ProjectRuntime>();
  private readonly taskRuntimes = new Set<BackgroundTaskRuntime>();
  private readonly taskRuntimeUsers = new Map<BackgroundTaskRuntime, number>();
  private usageCounter?: UsageCounter;
  private gateway?: InProcessGateway;
  /**
   * Per-session live permission rules used when no `sessionOverrides`
   * entry exists. Same array reference is handed to:
   *   - `createDefaultPermissionContext({ rules })` so `PermissionRuntime.decide`
   *     sees current allow/deny entries.
   *   - `createGatewayPermissionHook({ permissionRules })` so the hook can
   *     push session-scoped allow rules on `remember=true` and have the
   *     very next `decide()` call inside this turn see them.
   * Without this fallback, remote-gateway clients (Web UI talking to
   * `pilotdeck server`) wouldn't be able to round-trip permission
   * prompts because they can't reach into the server's `sessionOverrides`
   * map from outside the process.
   */
  private readonly fallbackRuleSets = new Map<
    string,
    { allow: PermissionRule[]; deny: PermissionRule[]; ask: PermissionRule[] }
  >();

  /**
   * Per-session MCP runtimes for `perSession: true` servers (e.g.
   * browser-use).  Each entry owns one or more child processes and a temp
   * directory.  Cleaned up by `evictSessionMcp()` when the SessionRouter
   * evicts the session (idle sweep, explicit close, or dirty-recreate).
   */
  private readonly sessionMcpRuntimes = new Map<string, McpRuntime>();

  private _extraTools: PilotDeckToolDefinition[];
  private _sessionOverrides: SessionConfigOverrides | undefined;
  private readonly sharedSessionStore = new SessionRouterStore({
    now: () => this.options.now().getTime(),
  });

  constructor(private readonly options: ProjectRuntimeRegistryOptions) {
    this.sessionExecution = options.sessionExecution ? new SessionExecutionManager({
      ...options.sessionExecution,
      identityStore: options.sessionExecution.identityStore
        ?? new FileSessionExecutionIdentityStore(resolve(options.pilotHome, "execution-sessions")),
    }) : undefined;
    this.python = new PythonRuntimeManager({ pilotHome: options.pilotHome, env: options.env,
      onError: error => console.warn('[pilotdeck] Bundled Python initialization failed:', error instanceof Error ? error.message : String(error)),
    });
    this._extraTools = options.extraTools ? [...options.extraTools] : [];
    this._sessionOverrides = options.sessionOverrides;
  }

  /**
   * Stop and discard the per-session MCP runtime for `sessionKey`.
   * Called by the `SessionRouter.onSessionEvict` callback.
   */
  evictSessionMcp(sessionKey: string): void {
    const mcp = this.sessionMcpRuntimes.get(sessionKey);
    if (mcp) {
      this.sessionMcpRuntimes.delete(sessionKey);
      mcp.stop().catch(() => {});
    }
  }

  setGateway(gateway: InProcessGateway): void {
    this.gateway = gateway;
  }

  activeBackgroundTaskCount(): number {
    const current = new Set([...this.runtimes.values()].map(runtime => runtime.backgroundTasks));
    let count = 0;
    for (const runtime of this.taskRuntimes) {
      const active = runtime.list({ status: ['pending', 'running'] }).length;
      count += active;
      // A retired runtime can still create tasks from an in-flight turn, even
      // while its task list is temporarily empty (including after completion).
      if (active === 0 && !current.has(runtime) && !this.taskRuntimeUsers.has(runtime)) this.taskRuntimes.delete(runtime);
    }
    this.collectRetired();
    return count;
  }

  /** Retire cached runtimes while their sessions, turns and tasks retain ownership. */
  private retire(projectRoot?: string): void {
    const selected = projectRoot === undefined ? undefined : resolve(projectRoot);
    for (const [root, runtime] of this.runtimes) {
      if (selected !== undefined && root !== selected) continue;
      this.retired.add(runtime);
      this.runtimes.delete(root);
    }
    this.collectRetired();
  }

  async refreshPython(enabled: boolean): Promise<{ snapshot: PythonRuntimeSnapshot; changed: boolean }> {
    const snapshot = await this.python.resolve(enabled);
    const changed = [...this.runtimes.values()].some(runtime => runtime.python
      && (runtime.python.status.state !== snapshot.status.state || runtime.python.status.executable !== snapshot.status.executable));
    if (changed) this.retire();
    return { snapshot, changed };
  }

  inspectPython(enabled: boolean) { return this.python.inspect(enabled); }

  private collectRetired(): void {
    for (const runtime of this.retired) {
      if (runtime.users || this.taskRuntimeUsers.has(runtime.backgroundTasks)
        || runtime.backgroundTasks.list({ status: ['pending', 'running'] }).length || runtime.memoryMaintenanceInFlight) continue;
      this.retired.delete(runtime);
      runtime.mcpRuntime?.stop().catch(() => {});
      runtime.memoryService?.close();
      runtime.router.shutdown().catch(() => {});
    }
  }

  private emitBackgroundTaskCompletion(event: BackgroundTaskCompletionEvent): void {
    if (!event.sessionId || !this.gateway) {
      return;
    }
    const outputPreview = event.outputPreview.trimEnd();
    this.gateway.emitForSession(event.sessionId, {
      type: "agent_status",
      event: "background_task_completed",
      detail: {
        taskId: event.taskId,
        status: event.status,
        exitCode: event.exitCode ?? null,
        totalBytes: event.totalBytes,
        startedAt: event.startedAt,
        endedAt: event.endedAt,
        ...(outputPreview ? { outputPreview } : {}),
      },
    });
  }

  private buildRouterEventBus(): RouterEventBus {
    const pilotHome = this.options.pilotHome;
    const routerDir = joinPath(pilotHome, "router");
    try { mkdirSyncFs(routerDir, { recursive: true }); } catch { /* exists */ }
    const eventsPath = joinPath(routerDir, "events.jsonl");
    try {
      const oldPath = joinPath(pilotHome, "router-events.jsonl");
      if (!existsSync(eventsPath) && existsSync(oldPath)) {
        renameSync(oldPath, eventsPath);
      }
    } catch { /* best-effort migration */ }
    const self = this;
    return {
      emit(event: RouterEvent) {
        try {
          appendFileSync(eventsPath, JSON.stringify(event) + "\n");
        } catch { /* best-effort, never crash the agent loop */ }
        if (event.type === "pilotdeck_router_retry_progress") {
          try {
            self.gateway?.broadcastRetryProgress(event);
          } catch { /* best-effort */ }
        }
      },
    };
  }

  /**
   * Resolve the live permission-rule set for a session. Prefers any
   * explicit `sessionOverrides` entry (used by `always-on` to inject a
   * pre-populated allow list); otherwise lazily mints a per-session
   * fallback so the gateway permission hook always has a live array to
   * push `remember=true` grants into.
   */
  private getLiveRuleSet(sessionKey: string): {
    allow: PermissionRule[];
    deny: PermissionRule[];
    ask: PermissionRule[];
  } {
    const explicit = this._sessionOverrides?.get(sessionKey)?.permissionRules;
    if (explicit) {
      return {
        allow: explicit.allow ?? [],
        deny: explicit.deny ?? [],
        ask: explicit.ask ?? [],
      };
    }
    let auto = this.fallbackRuleSets.get(sessionKey);
    if (!auto) {
      auto = { allow: [], deny: [], ask: [] };
      this.fallbackRuleSets.set(sessionKey, auto);
    }
    return auto;
  }

  /** Rebuild on the next session without disconnecting an existing owner. */
  invalidate(projectRoot?: string): void {
    this.retire(projectRoot);
    // Per-session MCP connections belong to the session eviction callback.
    // A project reload must neither stop another project's browser nor sever
    // a connection that an in-flight turn is still using.
    this.activeBackgroundTaskCount();
  }

  /** Force resource cleanup only when the owning Gateway is shutting down. */
  shutdown(): void {
    void this.disposeExecution().catch(error => console.warn("[pilotdeck] Execution cleanup failed:", error));
    for (const runtime of this.retired) {
      runtime.mcpRuntime?.stop().catch(() => {});
      runtime.memoryService?.close();
      runtime.router.shutdown().catch(() => {});
    }
    this.retired.clear();
    for (const [, mcp] of this.sessionMcpRuntimes) {
      mcp.stop().catch(() => {});
    }
    this.sessionMcpRuntimes.clear();
    for (const runtime of this.runtimes.values()) {
      runtime.mcpRuntime?.stop().catch(() => {});
      runtime.memoryService?.close();
      runtime.router.shutdown().catch(() => {});
    }
    this.runtimes.clear();
    this.activeBackgroundTaskCount();
  }

  /**
   * Replace subsystem-owned tools and session overrides (Always-On / Cron).
   * Called after the subsystem lifecycle is torn down and rebuilt so that
   * future session creations pick up the new tool definitions and override
   * map. Also invalidates cached runtimes.
   */
  updateSubsystems(config: {
    extraTools: PilotDeckToolDefinition[];
    sessionOverrides?: SessionConfigOverrides;
  }): void {
    this._extraTools = config.extraTools;
    this._sessionOverrides = config.sessionOverrides;
    this.invalidate();
  }

  /**
   * Set the working directory override for a specific session.
   * Used by the Web UI execution path to point an agent session at
   * an isolated workspace (git-worktree / snapshot-copy) without
   * going through DiscoveryFire.
   */
  setSessionCwd(sessionKey: string, cwd: string): void {
    if (!this._sessionOverrides) return;
    const existing = this._sessionOverrides.get(sessionKey);
    this._sessionOverrides.set(sessionKey, { ...existing, cwd });
  }

  resolve(projectKey?: string): ProjectRuntime {
    const projectRoot = resolve(projectKey ?? this.options.fallbackProjectRoot);
    this.options.onProjectActivated?.(projectRoot);
    const cached = this.runtimes.get(projectRoot);
    if (cached) {
      return cached;
    }

    const snapshot = loadPilotConfig({ projectRoot, env: this.options.env });
    const baseModel = this.options.modelFactory
      ? this.options.modelFactory(snapshot)
      : createModelRuntime(snapshot.config.model, { requestContext: { projectPath: projectRoot } });
    this.usageCounter ??= new UsageCounter(this.options.pilotHome, this.options.now);
    const model = withUsageCounter(baseModel, this.usageCounter);
    const tokenAccounting = new TokenAccountingRuntime({
      modelConfig: snapshot.config.model,
    });
    const pluginRuntime = new PluginRuntime({
      projectRoot,
      pilotHome: this.options.pilotHome,
      builtinSkillsRoot: this.options.builtinSkillsRoot,
      builtinPlugins: loadBuiltinPlugins(),
      builtinPluginsEnabled: snapshot.config.extension.builtinPluginsEnabled,
    });
    const routerConfig = ensureRouterConfig(snapshot.config.router, snapshot.config.agent.model);
    const router = createRouterRuntime(routerConfig, {
      modelRuntime: model,
      modelPool: Object.entries(snapshot.config.model.providers)
        .filter(([, provider]) => provider.apiKey)
        .flatMap(([provider, config]) => Object.keys(config.models).map(model => ({
          id: `${provider}/${model}`, provider, model,
        }))),
      now: this.options.now,
      customRouterRegistry: pluginRuntime,
      loadSkillPrompt: (extensionId) => pluginRuntime.loadSkillPrompt(extensionId),
      events: this.buildRouterEventBus(),
      telemetry: this.options.telemetry,
    });
    const backgroundTasks = new BackgroundTaskRuntime({
      now: this.options.now,
      onCompletion: (event) => {
        this.activeBackgroundTaskCount();
        this.emitBackgroundTaskCompletion(event);
      },
    });
    this.taskRuntimes.add(backgroundTasks);
    const webSearchConfig = snapshot.config.tools?.webSearch
      ? resolveWebSearchConfig(snapshot.config.tools.webSearch)
      : undefined;
    const tools = createBuiltinRegistry({
      videoGeneration: {
        store: new VideoStore(resolve(this.options.pilotHome, "generated-videos")),
        getConfig: () => loadPilotConfig({ projectRoot, env: this.options.env }).config.tools?.videoGeneration,
      },
      imageGeneration: {
        store: new ImageStore(resolve(this.options.pilotHome, "generated-images")),
        getConfig: () => loadPilotConfig({ projectRoot, env: this.options.env }).config.tools?.imageGeneration,
      },
      backgroundTasks: { runtime: backgroundTasks },
      readSkill: {
        loader: (name) => pluginRuntime.loadSkillPrompt(name),
        lister: () => pluginRuntime.getAllSkills(),
      },
      // Pass the YAML-configured web-search provider through to the built-in
      // `web_search` tool. An absent section keeps search out of the registry,
      // even when provider credentials are available in the environment.
      ...(!isOptionalFeatureEnabled(webSearchConfig)
        ? { webSearch: false as const }
        : webSearchConfig
          ? {
              webSearch: {
                ...(webSearchConfig.provider ? { provider: webSearchConfig.provider } : {}),
                ...(webSearchConfig.searchEngine ? { searchEngine: webSearchConfig.searchEngine } : {}),
                ...(webSearchConfig.apiKey ? { apiKey: webSearchConfig.apiKey } : {}),
                ...(webSearchConfig.endpoint ? { endpoint: webSearchConfig.endpoint } : {}),
                ...(webSearchConfig.customProvider ? { customProvider: webSearchConfig.customProvider } : {}),
              },
            }
          : {}),
    });
    for (const tool of this._extraTools) {
      tools.register(tool);
    }

    const memory = createEdgeClawMemoryProviderFromConfig({
      config: snapshot.config.memory,
      modelConfig: snapshot.config.model,
      agentModel: snapshot.config.agent.model.id,
      projectRoot,
      now: this.options.now,
      telemetry: this.options.telemetry,
    });

    const runtime: ProjectRuntime = {
      users: 0,
      projectRoot,
      snapshot,
      model,
      tokenAccounting,
      router,
      pluginRuntime,
      tools,
      backgroundTasks,
      memory: memory?.provider,
      memoryService: memory?.service,
      projectStorage: {
        projectRoot,
        pilotHome: this.options.pilotHome,
      },
    };
    this.runtimes.set(projectRoot, runtime);
    return runtime;
  }

  scheduleMemoryMaintenance(projectKey?: string): void {
    const runtime = this.resolve(projectKey);
    const service = runtime.memoryService;
    if (!service) return;
    runtime.memoryMaintenanceRequested = true;
    if (runtime.memoryMaintenanceInFlight) return;
    runtime.memoryMaintenanceInFlight = (async () => {
      while (runtime.memoryMaintenanceRequested) {
        runtime.memoryMaintenanceRequested = false;
        try {
          await service.runDueScheduledMaintenance("scheduled");
          this.options.telemetry.trackFeatureLoopStage({
            module: "memory",
            ownerModule: "memory",
            executionKind: "memory",
            phase: "maintenance",
            loopStage: "module_event",
            outcome: "success",
            metadata: {
              phase: "maintenance_completed",
            },
          });
        } catch (error) {
          this.options.telemetry.trackError(error, {
            module: "memory",
            ownerModule: "memory",
            executionKind: "memory",
            phase: "maintenance",
            loopStage: "loop_end",
            errorCategory: "loop_error",
            code: error instanceof Error ? error.name : "UnknownError",
          });
          // eslint-disable-next-line no-console
          console.warn(
            `[pilotdeck] memory maintenance failed for project ${runtime.projectRoot}:`,
            error instanceof Error ? error.message : String(error),
          );
        }
      }
    })().finally(() => {
      runtime.memoryMaintenanceInFlight = undefined;
      this.collectRetired();
      if (runtime.memoryMaintenanceRequested) {
        this.scheduleMemoryMaintenance(projectKey);
      }
    });
  }

  /**
   * Lazily start the MCP runtime for this project. Idempotent — concurrent
   * callers share a single in-flight promise. Errors are swallowed (logged
   * to stderr) so a misbehaving MCP server can't take the gateway down.
   */
  private ensureMcpReady(runtime: ProjectRuntime): Promise<void> {
    if (runtime.mcpReady) return runtime.mcpReady;
    runtime.mcpReady = (async () => {
      try {
        const configServers = loadMcpServerConfig(runtime.projectRoot, this.options.pilotHome);
        for (const diagnostic of configServers.diagnostics) {
          // eslint-disable-next-line no-console
          console.warn(`[pilotdeck] Ignoring invalid MCP config ${diagnostic.path}: ${diagnostic.message}`);
        }
        const rawServers = {
          ...runtime.pluginRuntime.mcpServers(),
          ...configServers.servers,
        };
        if (process.env.PILOTDECK_COMPUTER_USE_MCP_CONFIG) {
          delete rawServers['pilotdeck-computer-use'];
          const managed = configServers.servers['pilotdeck-computer-use'];
          if (managed) rawServers['pilotdeck-computer-use'] = managed;
        }
        const { servers: parsedServers } = parsePluginMcpServers(rawServers);
        const servers = parsedServers.map((server) => withPythonMcpEnvironment(patchProjectScopedMcpSpec(
          server,
          runtime.projectRoot,
          this.options.pilotHome,
        ), runtime.python!));
        if (servers.length === 0) return;

        const sharedServers = servers.filter((s) => s.transport !== "stdio" || !s.perSession);
        const perSessionServers = servers.filter((s) => s.transport === "stdio" && s.perSession);

        runtime.perSessionServerSpecs = perSessionServers.length > 0 ? perSessionServers : undefined;

        if (sharedServers.length > 0) {
          const mcp = new McpRuntime(sharedServers);
          runtime.mcpRuntime = mcp;
          const statuses = await mcp.start();
          for (const status of statuses) {
            if (status.status === "error") {
              // eslint-disable-next-line no-console
              console.warn(
                `[pilotdeck] ${status.serverId === "funasr" ? "ASR unavailable" : "MCP server unavailable"} ` +
                `(server=${status.serverId}): ${status.error ?? "unknown error"}`,
              );
            }
          }
          const defs = await createMcpToolDefinitionsFromRuntime(mcp);
          for (const def of defs) {
            // Bundled component updates and global Driver configuration belong
            // to the application release, never to model-selected MCP tools.
            if (/^mcp__pilotdeck-computer-use__(check_for_update|install_extension|install_ffmpeg|set_config|get_config|replay_trajectory)$/.test(def.name)) continue;
            if (!runtime.tools.has(def.name)) runtime.tools.register(def);
          }
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(
          `[pilotdeck] MCP runtime startup partial-failed for project ${runtime.projectRoot}:`,
          (err as Error).message,
        );
      }
    })();
    return runtime.mcpReady;
  }

  async createSession(context: GatewaySessionContext) {
    const prepared = await this.prepareSessionRuntime(context);
    try {
      const resumed = await resumeAgentSession({
        sessionId: context.sessionKey,
        config: this.createAgentConfig(prepared.runtime, context.sessionKey, prepared.executionHandle),
        dependencies: prepared.baseDependencies,
        projectStorage: prepared.runtime.projectStorage,
        extendDependencies: prepared.extendDependencies,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        collectFileArtifacts: !prepared.executionHandle && this.shouldCollectFileArtifacts(prepared.runtime),
      });
      return resumed.session;
    } catch (error) {
      prepared.baseDependencies.releaseSessionResources?.();
      throw error;
    }
  }

  async recreateSession(context: GatewaySessionContext, previousSession: AgentSession) {
    const prepared = await this.prepareSessionRuntime(context);
    try {
      const previous = previousSession.snapshotForRuntimeReload();
      const storage = createAgentProjectSessionStorage({
        ...prepared.runtime.projectStorage,
        sessionId: context.sessionKey,
        now: prepared.baseDependencies.now,
      });
      if (previous.transcriptWriterState) {
        storage.transcript.restoreState(
          previous.transcriptWriterState.sequence,
          previous.transcriptWriterState.lastEntryId,
        );
      }
      const extensionDependencies = prepared.extendDependencies(storage);
      const { session } = createAgentSessionWithStorage({
        sessionId: context.sessionKey,
        config: this.createAgentConfig(prepared.runtime, context.sessionKey, prepared.executionHandle),
        dependencies: mergeSessionDependencies(prepared.baseDependencies, extensionDependencies),
        storage,
        transcript: storage.transcript,
        initialState: previous.state,
        seedState: previous.fileState,
        initialMetadata: previous.metadata,
        sessionTitleGenerator: prepared.sessionTitleGenerator,
        collectFileArtifacts: !prepared.executionHandle && this.shouldCollectFileArtifacts(prepared.runtime),
      });
      return session;
    } catch (error) {
      prepared.baseDependencies.releaseSessionResources?.();
      throw error;
    }
  }

  private shouldCollectFileArtifacts(runtime: ProjectRuntime): boolean {
    return resolve(runtime.projectRoot) !== resolve(this.options.pilotHome);
  }

  private async prepareSessionRuntime(context: GatewaySessionContext) {
    const runtime = this.resolve(context.projectKey);
    runtime.users++;
    let released = false;
    const disposers: (() => void)[] = [];
    const releaseSessionResources = () => {
      if (released) return;
      released = true;
      for (const dispose of disposers) dispose();
      runtime.users--;
      this.collectRetired();
    };
    try {
      return await this.prepareLeasedSessionRuntime(context, runtime, releaseSessionResources, dispose => disposers.push(dispose));
    } catch (error) {
      releaseSessionResources();
      throw error;
    }
  }

  private async prepareLeasedSessionRuntime(context: GatewaySessionContext, runtime: ProjectRuntime, releaseSessionResources: () => void,
    ownResource: (dispose: () => void) => void) {
    const executionHandle = await this.sessionExecution?.acquire({ projectRoot: runtime.projectRoot, sessionKey: context.sessionKey });
    if (executionHandle) {
      this.executionHandles.set(context.sessionKey, executionHandle);
      ownResource(() => {
        if (this.executionHandles.get(context.sessionKey) === executionHandle) this.executionHandles.delete(context.sessionKey);
        void this.sessionExecution!.release(context.sessionKey).catch(error => console.warn("[pilotdeck] Session execution cleanup failed:", error));
      });
    }
    runtime.python ??= await this.python.resolve(runtime.snapshot.config.runtime?.python.enabled ?? true);
    await runtime.pluginRuntime.refresh();
    if (!executionHandle) await this.ensureMcpReady(runtime);
    const contributions = runtime.pluginRuntime.snapshotContributions();

    // -- per-session MCP runtime (e.g. browser-use) --------------------
    let sessionTools: ToolRegistry = runtime.tools;
    let sessionMcp: McpRuntime | undefined;
    const remoteToolNames: string[] = [];
    if (executionHandle) {
      sessionTools = runtime.tools.clone();
      // Every sandbox owns all its stdio servers, including project-level servers.
      const raw = { ...runtime.pluginRuntime.mcpServers(),
        ...loadMcpServerConfig(runtime.projectRoot, this.options.pilotHome).servers };
      const parsed = parsePluginMcpServers(raw).servers;
      const specs = parsed.filter(spec => spec.transport === "stdio").map(spec => spec.transport === "stdio"
        ? { ...spec, cwd: executionHandle.hostWorkspaceRoot, perSession: false } : spec);
      if (parsed.some(spec => spec.transport !== "stdio")) console.warn("[pilotdeck] Sandbox HTTP MCP is unsupported");
      if (specs.length) {
        sessionMcp = createSessionMcpRuntime(executionHandle, specs);
        const owned = sessionMcp;
        const stop = owned.stop.bind(owned);
        const previousDispose = executionHandle.dispose.bind(executionHandle);
        executionHandle.dispose = async () => { try { await stop(); } finally { await previousDispose(); } };
        const statuses = await owned.start();
        for (const status of statuses) if (status.status === "error") console.warn(`[pilotdeck] Sandbox MCP ${status.serverId}: ${status.error}`);
        for (const tool of await createMcpToolDefinitionsFromRuntime(owned)) {
          if (sessionTools.has(tool.name)) sessionTools.replace(tool); else sessionTools.register(tool);
          remoteToolNames.push(tool.name);
        }
      }
      const lspConfigs = runtime.pluginRuntime.lspServers();
      if (Object.keys(lspConfigs).length) {
        const lsp = createSessionLspService(executionHandle, lspConfigs);
        const previousDispose = executionHandle.dispose.bind(executionHandle);
        executionHandle.dispose = async () => { try { await lsp.dispose(); } finally { await previousDispose(); } };
        const tool = createLspTool(lsp);
        if (sessionTools.has(tool.name)) sessionTools.replace(tool); else sessionTools.register(tool);
        remoteToolNames.push(tool.name);
      }
    }
    const perSpecs = runtime.perSessionServerSpecs;
    const maxInstances = runtime.snapshot.config.gateway?.maxPerSessionMcpInstances ?? 5;
    if (!executionHandle && perSpecs && perSpecs.length > 0 && (this.sessionMcpRuntimes.has(context.sessionKey) || this.sessionMcpRuntimes.size < maxInstances)) {
      this.evictSessionMcp(context.sessionKey);
      const patchedPerSpecs = perSpecs.map((spec) => {
        if (spec.transport === "stdio" && spec.id === "browser-use") {
          const outDir = resolveBrowserUseOutputDir({
            pilotHome: this.options.pilotHome,
            projectRoot: runtime.projectRoot,
            sessionKey: context.sessionKey,
          });
          mkdirSyncFs(outDir, { recursive: true });
          return {
            ...spec,
            cwd: outDir,
            args: buildBrowserUseArgs(spec.args ?? [], outDir, this.options.env, runtime.snapshot.config.proxy),
          };
        }
        return spec;
      });
      sessionMcp = new McpRuntime(patchedPerSpecs);
      this.sessionMcpRuntimes.set(context.sessionKey, sessionMcp);
      const ownedMcp = sessionMcp;
      ownResource(() => {
        if (this.sessionMcpRuntimes.get(context.sessionKey) === ownedMcp) this.sessionMcpRuntimes.delete(context.sessionKey);
        ownedMcp.stop().catch(() => {});
      });
      try {
        const statuses = await sessionMcp.start();
        for (const status of statuses) {
          if (status.status === "error") {
            // eslint-disable-next-line no-console
            console.warn(
              `[pilotdeck] ${status.serverId === "funasr" ? "ASR unavailable" : "Per-session MCP unavailable"} ` +
              `(server=${status.serverId}, session=${context.sessionKey}): ${status.error ?? "unknown error"}`,
            );
          }
        }
        const defs = await createMcpToolDefinitionsFromRuntime(sessionMcp);
        if (defs.length > 0) {
          sessionTools = runtime.tools.clone();
          for (const def of defs) {
            if (sessionTools.has(def.name)) {
              sessionTools.replace(def);
            } else {
              sessionTools.register(def);
            }
          }
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(
          `[pilotdeck] Per-session MCP startup failed for ${context.sessionKey}:`,
          (err as Error).message,
        );
      }
    } else if (!executionHandle && perSpecs && perSpecs.length > 0) {
      // eslint-disable-next-line no-console
      console.warn(
        `[pilotdeck] Per-session MCP limit reached (${maxInstances}). ` +
        `Session ${context.sessionKey} will not start: ${perSpecs.map((spec) => spec.id).join(", ")}.`,
      );
    }

    // -- excludeTools filtering (unattended sessions) -------------------
    const override = this._sessionOverrides?.get(context.sessionKey);
    if (override?.excludeTools && override.excludeTools.length > 0) {
      if (sessionTools === runtime.tools) {
        sessionTools = runtime.tools.clone();
      }
      for (const name of override.excludeTools) {
        sessionTools.unregister(name);
      }
    }

    // -- Strip always_on_* tools from non-Always-On sessions -------------
    // These tools require an AlwaysOnRunContext to execute; surfacing them
    // in regular user sessions just pollutes the model's tool list.
    const isAlwaysOnSession = context.sessionKey.startsWith("always-on/");
    if (!isAlwaysOnSession) {
      const alwaysOnNames = this._extraTools
        .filter((t) => t.name.startsWith("always_on_"))
        .map((t) => t.name);
      if (alwaysOnNames.length > 0) {
        if (sessionTools === runtime.tools) {
          sessionTools = runtime.tools.clone();
        }
        for (const name of alwaysOnNames) {
          sessionTools.unregister(name);
        }
      }
    }

    if (executionHandle) sessionTools = createSessionExecutionTools(sessionTools, executionHandle,
      [...this.options.sessionExecution?.hostTools ?? [], ...(this.options.sessionExecution?.subagents ? ["agent"] : [])], remoteToolNames);
    const availability = executionHandle ? { registry: sessionTools, unavailable: [] } : await filterAvailableTools(sessionTools, {
      cwd: runtime.projectRoot,
      env: runtime.python.env,
    });
    sessionTools = availability.registry;
    runtime.unavailableTools = availability.unavailable;
    const excludedTools = new Set(override?.excludeTools ?? []);
    const catalog = createMcpToolCatalogRefresher([executionHandle ? undefined : runtime.mcpRuntime, sessionMcp].filter((mcp): mcp is McpRuntime => mcp !== undefined),
      tool => (!executionHandle || [tool.name, ...tool.aliases ?? []].some(name =>
        !executionHandle.toolPolicy?.allow || executionHandle.toolPolicy.allow.includes(name)))
        && (!executionHandle || ![tool.name, ...tool.aliases ?? []].some(name => executionHandle.toolPolicy?.deny?.includes(name)))
        && !excludedTools.has(tool.name) && !(tool.aliases ?? []).some(alias => excludedTools.has(alias))
        && !/^mcp__pilotdeck-computer-use__(check_for_update|install_extension|install_ffmpeg|set_config|get_config|replay_trajectory)$/.test(tool.name));
    ownResource(() => catalog.dispose());

    // Inject the gateway's interactive permission hook so the agent's
    // PermissionRequest lifecycle is round-tripped through whichever
    // client is streaming this session (Web UI, TUI, etc.) instead of
    // returning `permission_required` errors. The hook mutates the
    // session's live `permissionRules.allow` array on `remember=true`,
    // so a subsequent tool call inside the same turn bypasses the ask
    // path without waiting for the next turn.
    //
    // We register unconditionally whenever a gateway is wired up. If no
    // client is actively streaming, `gw.emitForSession()` returns false
    // and the hook auto-denies — better than silently hanging.
    const gw = this.gateway;
    const liveRuleSet = this.getLiveRuleSet(context.sessionKey);
    const hookSettings: typeof contributions.hooks = gw
      ? {
          ...contributions.hooks,
          PermissionRequest: [
            ...(contributions.hooks.PermissionRequest ?? []),
            {
              hooks: [
                { type: "callback", name: GATEWAY_PERMISSION_CALLBACK_NAME },
              ],
            },
          ],
        }
      : contributions.hooks;
    const hookRuntime = new HookRuntime(hookSettings);
    if (gw) {
      hookRuntime.getCallbackExecutor().register(
        GATEWAY_PERMISSION_CALLBACK_NAME,
        createGatewayPermissionHook({
          sessionKey: context.sessionKey,
          bus: gw.getPermissionBus(),
          emit: (event) => gw.emitForSession(context.sessionKey, event),
          permissionRules: liveRuleSet.allow,
        }),
      );
    }
    const lifecycle = new LifecycleRuntime(hookRuntime);
    const sessionMcpInstructions = sessionMcp;
    const extension = new PluginRuntimeExtensionResolver(runtime.pluginRuntime, () => [
      ...(runtime.mcpRuntime?.getInstructions() ?? []),
      ...(sessionMcpInstructions?.getInstructions() ?? []),
    ].map(({ serverId, instructions }) => ({ serverName: serverId, instructions })));
    const projectRoot = runtime.projectRoot;
    const memoryResolver = runtime.memory;
    const now = this.options.now;
    const eventBuf = createAgentEventBuffer();
    const videoStore = new VideoStore(resolve(this.options.pilotHome, "generated-videos"));
    const imageStore = new ImageStore(resolve(this.options.pilotHome, "generated-images"));

    const baseDependencies: CreateAgentSessionOptions["dependencies"] = {
      ...(this.options.sessionExecution?.subagents
        ? { prepareSubagentExecution: (input: Parameters<NonNullable<AgentRuntimeDependencies["prepareSubagentExecution"]>>[0]) =>
          this.prepareSubagentExecution(runtime, input) } : {}),
      releaseSessionResources,
      refreshToolCatalog: catalog.refresh,
      acquireTurnResources: () => {
        const tasks = runtime.backgroundTasks;
        this.taskRuntimes.add(tasks);
        this.taskRuntimeUsers.set(tasks, (this.taskRuntimeUsers.get(tasks) ?? 0) + 1);
        return () => {
          const remaining = (this.taskRuntimeUsers.get(tasks) ?? 1) - 1;
          if (remaining > 0) this.taskRuntimeUsers.set(tasks, remaining);
          else this.taskRuntimeUsers.delete(tasks);
          this.activeBackgroundTaskCount();
        };
      },
      router: runtime.router,
      tools: { registry: sessionTools },
      lifecycle,
      now: this.options.now,
      eventEmitter: eventBuf.emitter,
      drainEvents: eventBuf.drain,
      inheritSubagentToolResult: async input => await createSubagentVideoInheritance(videoStore)(input) ?? await createSubagentImageInheritance(imageStore)(input),
      prepareSubagentArtifacts: async input => [
        ...await createSubagentImagePreparation(imageStore, () => loadPilotConfig({ projectRoot, env: this.options.env }).config.tools?.imageGeneration?.enabled === true)(input),
        ...await createSubagentVideoPreparation(videoStore, () => loadPilotConfig({ projectRoot, env: this.options.env }).config.tools?.videoGeneration?.enabled === true)(input),
      ],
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
        } catch {
          return undefined;
        }
      },
      getModelTokenLimits: (provider, model) => {
        try {
          const caps = runtime.model.getCapabilities(provider, model);
          return { maxContextTokens: caps.maxContextTokens, maxOutputTokens: caps.maxOutputTokens };
        } catch {
          return undefined;
        }
      },
      getModelProtocol: (provider) => runtime.model.getProviderProtocol(provider),
      getModelSupportsPromptCache: (provider, model) => {
        try {
          return runtime.model.getCapabilities(provider, model).supportsPromptCache;
        } catch {
          return undefined;
        }
      },
    };
    const sessionTitleGenerator = createSessionTitleGenerator({
      modelRuntime: runtime.model,
      agentModel: runtime.snapshot.config.agent.model,
    });
    const extendDependencies = (storage: ReturnType<typeof createAgentProjectSessionStorage>) => {
      const toolResultBudget = new ToolResultBudget({ toolResultsDir: storage.toolResultsDir });
      const tokenBudget = new TokenBudgetManager();
      const compactionEngine = new CompactionEngine({
        model: {
          stream: (request, signal) =>
            runtime.router.stream(request, {
              sessionId: context.sessionKey,
              turnId: "compact",
              projectPath: context.projectKey,
              abortSignal: signal,
              isMainAgent: false,
            }),
        },
        tokenBudget,
        tokenAccounting: runtime.tokenAccounting,
        lifecycle: {
          async dispatch(input) {
            await lifecycle.dispatch({
              event: input.event,
              baseInput: {
                sessionId: context.sessionKey,
                transcriptPath: "",
                cwd: projectRoot,
                permissionMode: "default",
              },
              payload: input.payload,
              matchQuery: input.event,
            });
          },
        },
        provider: runtime.snapshot.config.agent.model.provider,
        model_: runtime.snapshot.config.agent.model.model,
        protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
        now,
        eventEmitter: eventBuf.emitter,
      });
      const autoCompactionPolicy = new AutoCompactionPolicy({ tokenBudget });
      const microCompaction = new MicroCompactionEngine({
        protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
      });
      const snipEngine = new SnipEngine({
        protectedToolNames: DEFAULT_PROTECTED_TOOL_RESULT_NAMES,
      });
      const overflowRecovery = new ContextOverflowRecovery();
      const caps = runtime.model.getCapabilities(
        runtime.snapshot.config.agent.model.provider,
        runtime.snapshot.config.agent.model.model,
      );
      const instructionDiscovery = new InstructionDiscovery(
        projectRoot,
        projectRoot,
        this.options.pilotHome,
      );
      const contextRuntime = new DefaultContextRuntime({
        sessionArtifactContext: async sessionId => {
          if (loadPilotConfig({ projectRoot, env: this.options.env }).config.tools?.videoGeneration?.enabled !== true) return;
          return new VideoJobManager({ store: videoStore, getConfig: () => undefined }).contextForSession(sessionId);
        },
        extension,
        projectRoot,
        memoryResolver,
        memoryRetrievalTimeoutMs: runtime.snapshot.config.memory?.retrievalTimeoutMs,
        instructionDiscovery,
        toolResultBudget,
        tokenBudget,
        compactionEngine,
        autoCompactionPolicy,
        microCompaction,
        snipEngine,
        overflowRecovery,
        maxContextTokens: runtime.snapshot.config.agent.maxContextTokens ?? caps.maxContextTokens,
        now,
      });
      const fileHistory = executionHandle
        ? new WorkspaceCheckpoints(executionHandle.hostWorkspaceRoot!, this.options.pilotHome,
          createRemoteCheckpointWorkspace(executionHandle.hostWorkspaceRoot!, async () => executionHandle))
        : this.shouldCollectFileArtifacts(runtime)
        ? new WorkspaceCheckpoints(this.createAgentConfig(runtime, context.sessionKey).cwd, this.options.pilotHome)
        : undefined;
      const gw = this.gateway;
      const elicitation = this.options.autoElicitation
        ? createAutoElicitationChannel()
        : gw
          ? new GatewayElicitationChannel({
              sessionKey: context.sessionKey,
              bus: gw.getElicitationBus(),
              emit: (event) => gw.emitForSession(context.sessionKey, event),
              dispatchHook: (hookEvent, payload) => {
                lifecycle.dispatch({
                  event: hookEvent as import("../extension/hooks/protocol/events.js").PilotDeckHookEvent,
                  baseInput: { sessionId: context.sessionKey, transcriptPath: "", cwd: projectRoot },
                  payload,
                  matchQuery: hookEvent,
                }).catch(() => {});
              },
              emitAgentEvent: (_type, payload) => {
                eventBuf.emitter({
                  type: "elicitation_requested",
                  sessionId: context.sessionKey,
                  turnId: "",
                  requestId: payload.requestId,
                  toolName: payload.toolName,
                });
              },
            })
          : undefined;
      const subagentTranscript: AgentSubagentTranscriptHooks = {
        recordSubagentStarted: (args) =>
          storage.transcript.recordSubagentStarted(args.sessionId, args.turnId, {
            subagentId: args.subagentId,
            subagentType: args.subagentType,
            prompt: args.prompt,
            transcriptRelativePath: args.transcriptRelativePath,
            subagentSessionId: args.subagentSessionId,
          }),
        recordSubagentCompleted: (args) =>
          storage.transcript.recordSubagentCompleted(args.sessionId, args.turnId, {
            subagentId: args.subagentId,
            subagentType: args.subagentType,
            summary: args.summary,
            usage: args.usage,
            turns: args.turns,
            durationMs: args.durationMs,
            errored: args.errored,
          }),
        subagentTranscriptResolver: (subagentId) => {
          const handle = storage.transcript.forSubagent(subagentId, this.options.now);
          return {
            recordAcceptedInput: (sessionId, turnId, messages) =>
              handle.writer.recordAcceptedInput(sessionId, turnId, messages),
            recordDurableMessage: (sessionId, turnId, message) =>
              handle.writer.recordDurableMessage(sessionId, turnId, message),
            transcriptRelativePath: storage.transcript.relativeSubagentPath(subagentId),
          };
        },
      };
      const planFileManager = createPlanFileManager({
        projectRoot,
        pilotHome: this.options.pilotHome,
        env: this.options.env,
      });
      const planTodoManager = createPlanTodoStateManager();
      return {
        context: contextRuntime,
        fileHistory,
        subagentTranscript,
        elicitation,
        planFileManager,
        planTodoManager,
      };
    };
    return {
      runtime,
      executionHandle,
      baseDependencies,
      sessionTitleGenerator,
      extendDependencies,
    };
  }

  async listSessions(input: ListSessionsInput): Promise<ListSessionsResult> {
    // Browsing history must not activate every project's model/plugins/tools.
    // Build the agent runtime only when a session is actually used.
    const projectRoot = resolve(input.projectKey ?? this.options.fallbackProjectRoot);
    const offset = input.cursor ? Number.parseInt(input.cursor, 10) : 0;
    const safeOffset = Number.isFinite(offset) ? offset : 0;
    const sessions = await listProjectSessions({
      projectRoot,
      pilotHome: this.options.pilotHome,
      limit: input.limit,
      offset: safeOffset,
    });
    const nextOffset = safeOffset + sessions.length;
    return {
      sessions,
      nextCursor: input.limit && sessions.length === input.limit ? String(nextOffset) : undefined,
    };
  }

  private createAgentConfig(
    runtime: ProjectRuntime,
    sessionKey: string,
    executionHandle = this.executionHandles.get(sessionKey),
  ): CreateAgentSessionOptions["config"] {
    const agent = runtime.snapshot.config.agent;
    const override = this._sessionOverrides?.get(sessionKey);
    const permissionMode = override?.permissionMode ?? this.options.permissionMode;
    const cwd = executionHandle?.hostWorkspaceRoot ?? override?.cwd ?? runtime.projectRoot;
    // Hand `PermissionContext` the same live rule-set reference the
    // gateway permission hook owns (see `getLiveRuleSet`). With this
    // shared reference, an "allow + remember" decision pushed by the
    // hook is visible to `PermissionRuntime.decide` on the very next
    // tool call inside the same turn — no roundtrip back to the client
    // needed, even when the client lives in a different process.
    const liveRuleSet = this.getLiveRuleSet(sessionKey);
    let modelMultimodal: import("../model/index.js").MultimodalConstraints | undefined;
    try {
      modelMultimodal = runtime.model.getMultimodal(agent.model.provider, agent.model.model);
    } catch {
      // Model or provider not found — fall back to text-only.
    }
    let maxContextTokens: number | undefined;
    let maxOutputTokens: number | undefined;
    try {
      const caps = runtime.model.getCapabilities(agent.model.provider, agent.model.model);
      maxContextTokens = agent.maxContextTokens ?? caps.maxContextTokens;
      maxOutputTokens = caps.maxOutputTokens;
    } catch {
      maxContextTokens = agent.maxContextTokens;
    }
    maxOutputTokens = readPositiveIntegerEnv(this.options.env.PILOTDECK_MAX_OUTPUT_TOKENS)
      ?? agent.maxOutputTokens
      ?? maxOutputTokens;
    const subagentModel = agent.subagents?.default;
    let subagentRuntimeModel: CreateAgentSessionOptions["config"]["subagentModel"];
    if (subagentModel) {
      let subagentModelMultimodal: import("../model/index.js").MultimodalConstraints | undefined;
      try {
        subagentModelMultimodal = runtime.model.getMultimodal(
          subagentModel.provider,
          subagentModel.model,
        );
      } catch {
        // Model or provider not found — keep the override but fall back to inherited caps.
      }
      let subagentMaxContextTokens: number | undefined;
      let subagentMaxOutputTokens: number | undefined;
      try {
        const caps = runtime.model.getCapabilities(subagentModel.provider, subagentModel.model);
        subagentMaxContextTokens = caps.maxContextTokens;
        subagentMaxOutputTokens = caps.maxOutputTokens;
      } catch {
        // Keep the override even if capability lookup fails.
      }
      subagentRuntimeModel = {
        provider: subagentModel.provider,
        model: subagentModel.model,
        ...(subagentModelMultimodal ? { modelMultimodal: subagentModelMultimodal } : {}),
        ...(subagentMaxContextTokens !== undefined ? { maxContextTokens: subagentMaxContextTokens } : {}),
        ...(subagentMaxOutputTokens !== undefined
          ? {
              maxOutputTokens: readPositiveIntegerEnv(this.options.env.PILOTDECK_MAX_OUTPUT_TOKENS)
                ?? subagentMaxOutputTokens,
            }
          : {}),
      };
    }
    return {
      provider: agent.model.provider,
      env: executionHandle ? {} : runtime.python?.env,
      pythonRuntime: runtime.python?.status,
      model: agent.model.model,
      modelMultimodal,
      cwd,
      projectKey: runtime.projectRoot,
      permissionMode,
      jsonSelfCorrect: true,
      ...(subagentRuntimeModel ? { subagentModel: subagentRuntimeModel } : {}),
      subagentTimeoutMs: agent.subagents?.timeoutMs,
      maxContextTokens,
      maxOutputTokens,
      thinking: agent.thinking,
      permissionContext: createDefaultPermissionContext({
        cwd,
        mode: permissionMode,
        canPrompt: override?.canPrompt ?? true,
        bypassAvailable: override?.bypassAvailable ?? true,
        additionalWorkingDirectories: executionHandle ? [...executionHandle.additionalWorkingDirectories ?? []] : this.options.additionalWorkingDirectories,
        rules: {
          allow: liveRuleSet.allow,
          deny: liveRuleSet.deny,
          ask: liveRuleSet.ask,
        },
      }),
    };
  }
}

function mergeSessionDependencies(
  base: CreateAgentSessionOptions["dependencies"],
  extension: Partial<
    Pick<
      AgentRuntimeDependencies,
      "context" | "fileHistory" | "subagentTranscript" | "elicitation" | "eventEmitter" | "drainEvents" | "planFileManager" | "planTodoManager"
    >
  >,
): CreateAgentSessionOptions["dependencies"] {
  return {
    ...base,
    ...(extension.context ? { context: extension.context } : {}),
    ...(extension.fileHistory ? { fileHistory: extension.fileHistory } : {}),
    ...(extension.subagentTranscript ? { subagentTranscript: extension.subagentTranscript } : {}),
    ...(extension.elicitation ? { elicitation: extension.elicitation } : {}),
    ...(extension.eventEmitter ? { eventEmitter: extension.eventEmitter } : {}),
    ...(extension.drainEvents ? { drainEvents: extension.drainEvents } : {}),
    ...(extension.planFileManager ? { planFileManager: extension.planFileManager } : {}),
    ...(extension.planTodoManager ? { planTodoManager: extension.planTodoManager } : {}),
  };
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

function createAutoElicitationChannel(): PilotDeckElicitationChannel {
  return {
    async askUser(request) {
      const answers: Record<string, string | string[]> = {};
      for (const q of request.questions) {
        if (q.options.length > 0) {
          answers[q.question] = q.multiSelect
            ? [q.options[0].label]
            : q.options[0].label;
        } else {
          answers[q.question] = "yes";
        }
      }
      return { type: "answered", answers };
    },
  };
}

function ensureRouterConfig(
  router: RouterConfig | undefined,
  defaultSelection: PilotAgentModelSelection,
): RouterConfig {
  const defaultRef = { id: defaultSelection.id, provider: defaultSelection.provider, model: defaultSelection.model };
  if (!router || !isOptionalFeatureEnabled(router)) {
    return { enabled: false };
  }
  // Fill missing settings only for an explicitly configured router.
  return {
    enabled: true,
    ...router,
    scenarios: router.scenarios ?? { default: defaultRef },
    tokenSaver: router.tokenSaver ?? buildDefaultTokenSaver(defaultRef),
    autoOrchestrate: router.autoOrchestrate ?? buildDefaultAutoOrchestrate(),
    stats: { enabled: true, baselineModel: defaultRef, ...(router.stats ?? {}) },
  };
}

function buildDefaultTokenSaver(defaultRef: { id: string; provider: string; model: string }) {
  return {
    enabled: true,
    judge: defaultRef,
    defaultTier: "medium",
    judgeTimeoutMs: DEFAULT_JUDGE_TIMEOUT_MS,
    tiers: {
      simple: { model: defaultRef },
      medium: { model: defaultRef },
      complex: { model: defaultRef },
      reasoning: { model: defaultRef },
    },
  };
}

function buildDefaultAutoOrchestrate() {
  return {
    enabled: true,
    triggerTiers: [...DEFAULT_TRIGGER_TIERS],
    slimSystemPrompt: true,
    allowedTools: [...DEFAULT_ALLOWED_TOOLS],
  };
}

function readPositiveIntegerEnv(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed);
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
