import { logCaughtError } from "../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { sessionModuleAssembly } from "../session/storage/SessionModuleAssembly.js";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, validateModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "./ModuleAssemblyAssociation.js";
import type { PluginContributionAuthority } from "./PluginContributionAuthority.js";
import { sessionExecutionSandboxKey } from "../sandbox/SessionExecutionStorage.js";
import { A2AClientAdapter } from "../adapters/a2a/A2AClientAdapter.js";
import type { A2AHostGeneration, A2AHostSelectionFactory } from "./SessionA2AOperation.js";
import {
  TokenAccountingRuntime,
  type CompactionPort,
  type InstructionStoragePort,
  type MemoryResolver,
  type PromptCacheCoordinatorPort,
  type ToolResultSpillPort,
} from "../context/index.js";
import {
  PluginRuntime,
  type PilotDeckLoadedPlugin,
} from "../extension/index.js";
import {
  ProjectMcpRuntimeProvider,
  type McpRuntimeFactory,
} from "../mcp/index.js";
import {
  type ModelInvocationProviderRegistry,
  type ModelInvocationProvider,
  type ModelRuntime,
} from "../model/index.js";
import { loadPilotConfig, type PilotConfigSnapshot } from "../pilot/index.js";
import {
  createNativeRouterSessionCustomRouterPort,
  type RouterRuntime,
  type RouterProviderHealthPort,
  type RouterSessionCustomRouterPort,
  type RouterSessionStatePort,
} from "../router/index.js";
import {
  type ExecutionWorldBundle,
  type PilotDeckToolDefinition,
  type SandboxMode,
  type ToolRegistry,
} from "../tool/index.js";
import { join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { SessionExecutionLease } from "../sandbox/SessionExecutionLease.js";
import { SESSION_EXECUTION_MODULE_CONTRACT, validateSessionExecutionModule } from "../sandbox/SessionExecutionModule.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import {
  SessionExecutionProviderError,
  type SessionIsolationPolicy,
  type SessionExecutionProvider,
  type SessionExecutionHandle,
} from "../sandbox/SessionExecutionProvider.js";
import {
  createNativeSessionTitleProvider,
  type SessionTitlePort,
} from "../session/index.js";
import { LspService, type LspServicePort } from "../lsp/index.js";
import { lspServiceAssemblyRecords } from "../lsp/runtime/LspService.js";
import type { TelemetryClient } from "../telemetry/index.js";
import { ProjectModelRuntimeBundle } from "./ProjectModelRuntimeBundle.js";
import { ProjectExecutionWorldBundle } from "./ProjectExecutionWorldBundle.js";
import {
  ProjectContextStorageBundle,
  type ProjectContextStorageBundleOptions,
} from "./ProjectContextStorageBundle.js";
import {
  ProjectMemoryBundle,
  type ProjectMemoryProviderFactory,
  type ProjectMemoryManagementService,
  type ProjectMemoryMaintenanceService,
} from "./ProjectMemoryBundle.js";
import {
  resolvePilotDeckRuntimeProfile,
  type PilotDeckRuntimeProfile,
  type PilotDeckRuntimeProfileOverrides,
} from "./PilotDeckRuntimeProfile.js";
import {
  ProjectRouterRuntimeBundle,
  type ProjectRouterRuntimeBundleOptions,
} from "./ProjectRouterRuntimeBundle.js";

/**
 * The concrete resources needed by one project runtime generation. This is
 * deliberately application-scoped: it owns provider lifecycle, but not
 * Gateway sessions, project leases, or user-visible operation state.
 */
export type ProjectRuntimeResources = {
  a2a?: A2AHostGeneration;
  snapshot: PilotConfigSnapshot;
  /** Immutable native provider selection for this published generation. */
  profile: PilotDeckRuntimeProfile;
  model: ModelRuntime;
  modelProviders: ModelInvocationProviderRegistry;
  judgeInvoker?: import("../router/provider/RouterModelInvocationPort.js").RouterJudgeInvocationPort;
  tokenAccounting: TokenAccountingRuntime;
  router: RouterRuntime;
  routerSessionCustomRouters: RouterSessionCustomRouterPort;
  pluginRuntime: PluginRuntime;
  tools: ToolRegistry;
  /** Creates session-local tool closures for a session execution world. */
  createSessionTools: (executionWorld: ExecutionWorldBundle, lsp?: LspServicePort) => ToolRegistry;
  /** Optional session provider used to bind one execution world per session. */
  sessionExecutionProvider?: SessionExecutionProvider;
  createSessionExecution?: (input: {
    sessionKey: string;
    generation: number;
  }) => Promise<{ handle: SessionExecutionHandle; release: () => Promise<void> }>;
  mcpProvider: ProjectMcpRuntimeProvider;
  executionWorld: ExecutionWorldBundle;
  instructionStorage: InstructionStoragePort;
  toolResultSpill: ToolResultSpillPort;
  compaction?: CompactionPort;
  promptCacheCoordinator?: PromptCacheCoordinatorPort;
  sessionTitleProvider?: SessionTitlePort;
  lsp: LspServicePort;
  memory?: MemoryResolver;
  memoryService?: ProjectMemoryMaintenanceService;
  memoryManagement?: ProjectMemoryManagementService;
  memoryMaintenanceRequiresScope?: true;
};

export type ProjectRuntimeResourcesBundleOptions = {
  pluginContributionAuthority?: PluginContributionAuthority;
  a2aHostSelection?: A2AHostSelectionFactory;
  generationId?: string;
  generation?: number;
  projectRoot: string;
  pilotHome: string;
  builtinSkillsRoot?: string;
  env: Record<string, string | undefined>;
  now: () => Date;
  telemetry: TelemetryClient;
  extraTools: readonly PilotDeckToolDefinition[];
  subagentIdFactory?: () => string;
  builtinPlugins: readonly PilotDeckLoadedPlugin[];
  modelFactory?: (snapshot: PilotConfigSnapshot) => ModelRuntime;
  modelInvocationProviderFactory?: (snapshot: PilotConfigSnapshot) => readonly ModelInvocationProvider[];
  executionWorldBundleFactory?: (input: {
    observation?: RuntimeObservation;
    entityObservationSink?: import("../agent/runtime/observation/RuntimeObservation.js").RuntimeObservationSink;
    projectId?: string;
    projectRoot: string;
    now: () => Date;
    sandboxMode: SandboxMode;
  }) => ExecutionWorldBundle;
  /** Optional project-scoped provider for per-session execution worlds. */
  sessionExecutionProvider?: SessionExecutionProvider;
  sessionExecutionProviderForProject?: (provider: SessionExecutionProvider, projectRoot: string) => SessionExecutionProvider;
  entityObservationSink?: ProjectRouterRuntimeBundleOptions["entityObservationSink"];
  entityObservationScopeForProject?: (projectRoot: string) => NonNullable<ProjectRouterRuntimeBundleOptions["entityObservationScope"]>;
  /** Stable host root containing one directory per session sandbox key. */
  sessionExecutionStorageRoot?: string;
  /** Host-owned limits applied to every session execution binding. */
  sessionIsolationPolicy?: SessionIsolationPolicy;
  /** Trusted host requirements checked against the selected provider's actual probe. */
  requiredSessionExecutionCapabilities?: readonly string[];
  mcpRuntimeFactory?: McpRuntimeFactory;
  /** Application-selected context I/O providers for each published generation. */
  contextStorage?: ProjectContextStorageBundleOptions;
  /** Application-selected project memory provider for each published generation. */
  memoryProviderFactory?: ProjectMemoryProviderFactory;
  /** Application-selected compaction provider for each published generation. */
  compactionProviderFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    now: () => Date;
  }) => CompactionPort | undefined;
  /** Application-selected prompt-cache generation provider for each generation. */
  promptCacheCoordinatorFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    now: () => Date;
  }) => PromptCacheCoordinatorPort | undefined;
  /** Application-selected provider for session title generation. */
  sessionTitleProviderFactory?: (input: {
    projectRoot: string;
    snapshot: PilotConfigSnapshot;
    modelRuntime: ModelRuntime;
    now: () => Date;
  }) => SessionTitlePort | undefined;
  /** Application-selected project-generation LSP capability provider. */
  lspServiceFactory?: (input: { projectRoot: string; now: () => Date }) => LspServicePort;
  /** Application-selected per-generation session custom-router provider. */
  routerSessionCustomRouterFactory?: () => RouterSessionCustomRouterPort;
  /** Application-selected per-generation Router provider-health policy. */
  routerProviderHealthFactory?: (input: { now: () => number }) => RouterProviderHealthPort;
  modelPolicy?: {
    isAllowed(snapshot: PilotConfigSnapshot, model: { provider: string; model: string }): boolean;
    assertAllowed(snapshot: PilotConfigSnapshot, model: { provider: string; model: string }): void;
  };
  /** Application profile choices frozen with this project runtime generation. */
  runtimeProfileOverrides?: PilotDeckRuntimeProfileOverrides;
  createRouterConfig: ProjectRouterRuntimeBundleOptions["createRouterConfig"];
  createRouterEventBus: ProjectRouterRuntimeBundleOptions["createRouterEventBus"];
  /** Application-owned volatile routing state, retained across generation reloads. */
  routerSessionState?: RouterSessionStatePort;
  onDiagnostic?: (message: string, error?: unknown) => void;
};

/**
 * Native application provider for the resources that make up a project
 * runtime generation. It permits full staging before publication and owns
 * exactly the resources it constructs, including partial-build cleanup.
 */
export class ProjectRuntimeResourcesBundle {
  private resources: Partial<ProjectRuntimeResources> = {};
  private executionWorldBundle?: ProjectExecutionWorldBundle;
  private compaction?: CompactionPort;
  private sessionTitleProvider?: SessionTitlePort;
  private lspService?: LspServicePort;
  private memoryBundle?: ProjectMemoryBundle;
  private modelRuntime?: ProjectModelRuntimeBundle;
  private routerRuntime?: ProjectRouterRuntimeBundle;
  private readonly sessionGenerations = new Map<string, number>();
  private staged = false;
  private disposePromise?: Promise<void>;
  private releasePluginOwner?: () => void;
  private readonly assemblyScope: string;
  private readonly assemblyBindings: ModuleAssemblyAssociation["bindings"][number][] = [];
  private readonly assemblyOwner: ModuleAssemblyRecord;
  private assemblySnapshot: ModuleAssemblyAssociation;
  private readonly assemblySources: object[] = [];

  constructor(private readonly options: ProjectRuntimeResourcesBundleOptions) {
    this.options = { ...options, requiredSessionExecutionCapabilities: Object.freeze([...(options.requiredSessionExecutionCapabilities ?? [])]) };
    this.assemblyScope = JSON.stringify([options.projectRoot, options.generationId ?? randomUUID()]);
    this.assemblyOwner = sessionModuleAssembly({ moduleId: "ProjectRuntimeResourcesBundle",
      scope: { kind: "project", id: this.assemblyScope }, implementationId: "ProjectRuntimeResourcesBundle",
      owner: "ProjectRuntimeRegistry", port: this, requiredMethods: ["stage", "dispose"], state: [], entities: [],
      lifecycle: { activate: "Original project generation stages resources.", ready: "Original stage returns selected resources.",
        stopAccepting: "Registry retires the generation.", drain: "Original registry waits session leases before resource cleanup.",
        dispose: "Original bundle cleanup only; metadata adds no disposer.", rollback: "Original partial-build cleanup; failed resources remain retained." } });
    this.assemblySnapshot = validateModuleAssemblyAssociation({ records: [this.assemblyOwner], bindings: [{ value: this, record: this.assemblyOwner }] });
  }

  getModuleAssemblySnapshot(): ModuleAssemblyAssociation {
    if (!this.assemblySnapshot.records.length) return this.assemblySnapshot;
    return combineModuleAssemblyAssociations([this.assemblySnapshot,
      ...this.assemblySources.flatMap(source => { const snapshot = readModuleAssemblyAssociation(source); return snapshot ? [snapshot] : []; })]);
  }

  private retainResource(name: string, value: object, methods: readonly string[], owner: string,
    dependencies: readonly object[] = [], borrowed = false, membershipOwner = this.assemblyOwner): ModuleAssemblyRecord {
    const requires = dependencies.map(dependency => {
      const binding = this.assemblyBindings.find(binding => binding.value === dependency);
      if (!binding) throw new TypeError(`Project resource ${name} has no original selected dependency.`);
      const provided = binding.record.provides[0]!;
      return { providerId: binding.record.instanceId, port: provided.port, version: provided.version, methods: provided.methods };
    });
    const producer = readModuleAssemblyAssociation(value);
    const selected = producer?.bindings.filter(binding => binding.value === value);
    if (producer && selected?.length !== 1) throw new TypeError(`Project resource ${name} requires its original producer binding.`);
    const record = selected?.[0]?.record ?? sessionModuleAssembly({ moduleId: `project.${name}`, scope: { kind: "project", id: this.assemblyScope },
      implementationId: borrowed ? "application-selected" : value.constructor?.name || name, owner, port: value, requiredMethods: methods,
      dependencies: this.assemblySnapshot.records, requires,
      state: [{ entity: `project.${name}`, field: "selected-resource", kind: "ephemeral", source: "Original project construction/selection",
        revision: "project generation", persistenceOwner: "Original domain provider; association is not business authority" }], entities: [],
      lifecycle: { activate: "Retain the original selected object after construction; never allocate through metadata.",
        ready: "Selected structural methods validated; external readiness is not inferred.", stopAccepting: "Original registry/session admission owner.",
        drain: "Original resource owner waits admitted work.", dispose: borrowed ? "Caller retains provider disposal; host selection is borrowed."
          : `Original ${owner} cleanup only; this record adds no disposer.`, rollback: "Retain until original cleanup confirms; rejection preserves original owner." } });
    this.assemblyBindings.push({ value, record });
    if (producer) this.assemblySources.push(value);
    this.assemblySnapshot = combineModuleAssemblyAssociations([this.assemblySnapshot, { records: [record], bindings: [{ value, record }],
      ownership: [{ owner: membershipOwner, member: record }] }]);
    return record;
  }

  stage(): ProjectRuntimeResources {
    const scope = this.options.entityObservationScopeForProject?.(this.options.projectRoot);
    const observation = this.options.entityObservationSink && scope
      ? new RuntimeObservation({ ...scope, sessionId: "$project" }, this.options.entityObservationSink) : RuntimeObservation.current();
    return observation ? observation.run(() => this.stageObserved()) : this.stageObserved();
  }

  private stageObserved(): ProjectRuntimeResources {
    if (this.staged) {
      throw new Error("ProjectRuntimeResourcesBundle.stage called more than once.");
    }
    if (this.disposePromise) throw new Error("ProjectRuntimeResourcesBundle is disposing.");
    const authority = this.options.pluginContributionAuthority;
    if (!authority) throw Object.assign(new Error("Project plugin loading requires an enrolled contribution authority."), { code: "result_unknown" });
    authority.claimDirectory(join(this.options.pilotHome, "plugins"), true);
    authority.claimDirectory(join(this.options.projectRoot, ".pilotdeck", "plugins"), true);
    for (const plugin of this.options.builtinPlugins) authority.claimDirectory(plugin.path);
    this.releasePluginOwner ??= authority.retainOwner(this);
    if (this.options.sessionExecutionProvider) validateSessionExecutionModule(this.options.sessionExecutionProvider);
    if (this.options.requiredSessionExecutionCapabilities!.length > 0 && !this.options.sessionExecutionProvider) {
      throw new SessionExecutionProviderError("Required session execution capabilities have no selected provider", "provider_unavailable");
    }

    const snapshot = loadPilotConfig({
      projectRoot: this.options.projectRoot,
      env: this.options.env,
    });
    if (this.options.a2aHostSelection) {
      const { generationId, generation } = this.options;
      if (!generationId?.trim() || typeof generation !== "number" || !Number.isSafeInteger(generation) || generation < 0) throw new Error("Missing A2A host generation");
      const selected = this.options.a2aHostSelection({ projectRoot: this.options.projectRoot, snapshot, generationId, generation });
      if (selected) {
        const captured = structuredClone(selected);
        // Keep the Factory binding identical to the adapter's canonical URL facts.
        const selection = { ...captured, endpoint: new URL(captured.endpoint).href, cardUrl: new URL(captured.cardUrl).href };
        if (typeof selection.bindingId !== "string" || !selection.bindingId.trim()) throw new Error("Invalid A2A host binding ID");
        const actions = ["send", "query", "cancel", "followup"];
        if (!Array.isArray(selection.operations) || !selection.operations.length || selection.operations.some(action => !actions.includes(action))) throw new Error("Invalid A2A host operations");
        // Constructor validates trusted URL/protocol/credentials without issuing IO.
        new A2AClientAdapter({ binding: { bindingId: JSON.stringify([selection.bindingId, generationId]),
          endpoint: selection.endpoint, cardUrl: selection.cardUrl, protocolVersion: selection.protocolVersion, protocolBinding: selection.protocolBinding,
          generation, projectKey: this.options.projectRoot, sessionId: "a2a-host-validation" },
          scope: { call: { projectKey: this.options.projectRoot, sessionId: "a2a-host-validation", turnId: "validation", operationId: "validation" }, operations: selection.operations },
          credentials: selection.credentials });
        const freeze = (value: unknown): void => { if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); } };
        freeze(selection);
        this.resources.a2a = Object.freeze({ generationId, generation, selection });
      }
    }
    const profile = resolvePilotDeckRuntimeProfile({
      agent: snapshot.config.agent,
      ...this.options.runtimeProfileOverrides,
    });
    const modelRuntime = new ProjectModelRuntimeBundle({
      snapshot,
      modelFactory: this.options.modelFactory,
      modelInvocationProviderFactory: this.options.modelInvocationProviderFactory,
      entityObservationSink: this.options.entityObservationSink,
      entityObservationScope: this.options.entityObservationScopeForProject?.(this.options.projectRoot),
    });
    this.modelRuntime = modelRuntime;
    const { model, modelProviders, judgeInvoker } = modelRuntime.stage();
    this.retainResource("modelProviders", modelProviders, ["acquire", "dispose"], "ProjectModelRuntimeBundle / ModelInvocationProviderRegistry");
    this.retainResource("model", model, ["stream", "complete", "getCapabilities"], this.options.modelFactory ? "modelFactory caller" : "ProjectModelRuntimeBundle", this.options.modelFactory ? [] : [modelProviders], !!this.options.modelFactory);
    this.retainResource("judgeInvoker", judgeInvoker, ["prepare", "stream"], "ProjectModelRuntimeBundle", [model]);
    this.resources.modelProviders = modelProviders;
    this.resources.judgeInvoker = judgeInvoker;

    let pluginRuntime!: PluginRuntime;
    const contributionOwner = {
      assertAdmission: (input: { runtime: object; projectRoot: string; pilotHome: string }) => {
        if (input.runtime !== pluginRuntime) {
          throw Object.assign(new Error("Plugin runtime is outside the original retained bundle."), { code: "result_unknown" });
        }
        authority.assertRuntimeAdmission({
          owner: this,
          runtime: input.runtime,
          projectRoot: input.projectRoot,
          pilotHome: input.pilotHome,
          directories: [
            join(this.options.pilotHome, "plugins"),
            join(this.options.projectRoot, ".pilotdeck", "plugins"),
            ...this.options.builtinPlugins.map(plugin => plugin.path),
          ],
        });
      },
    };
    pluginRuntime = new PluginRuntime({
      observation: RuntimeObservation.current(),
      projectRoot: this.options.projectRoot,
      pilotHome: this.options.pilotHome,
      builtinSkillsRoot: this.options.builtinSkillsRoot,
      builtinPlugins: [...this.options.builtinPlugins],
      builtinPluginsEnabled: snapshot.config.extension.builtinPluginsEnabled,
      contributionOwner,
    });
    this.resources.pluginRuntime = pluginRuntime;
    const routerSessionCustomRouters = this.options.routerSessionCustomRouterFactory?.()
      ?? createNativeRouterSessionCustomRouterPort();
    this.resources.routerSessionCustomRouters = routerSessionCustomRouters;
    this.retainResource("pluginRuntime", pluginRuntime, ["refresh", "acquireSessionContributions", "dispose"], "ProjectRuntimeResourcesBundle / PluginRuntime");
    this.retainResource("routerSessionCustomRouters", routerSessionCustomRouters, ["dispose"], "ProjectRuntimeResourcesBundle / RouterSessionCustomRouterPort");

    const routerRuntime = new ProjectRouterRuntimeBundle({
      snapshot,
      model,
      modelProviders,
      judgeInvoker,
      useModelRuntime: this.options.modelFactory !== undefined,
      extensions: pluginRuntime,
      now: this.options.now,
      telemetry: this.options.telemetry,
      customRouterRegistry: routerSessionCustomRouters,
      entityObservationSink: this.options.entityObservationSink,
      entityObservationScope: this.options.entityObservationScopeForProject?.(this.options.projectRoot),
      createProviderHealth: this.options.routerProviderHealthFactory,
      ...(this.options.modelPolicy ? {
        isModelAllowed: (model) => this.options.modelPolicy!.isAllowed(snapshot, model),
        assertModelAllowed: (model) => this.options.modelPolicy!.assertAllowed(snapshot, model),
      } : {}),
      createRouterConfig: this.options.createRouterConfig,
      createRouterEventBus: this.options.createRouterEventBus,
      sessionState: this.options.routerSessionState,
    });
    this.routerRuntime = routerRuntime;
    const { tokenAccounting, router } = routerRuntime.stage();
    this.retainResource("tokenAccounting", tokenAccounting, ["countRequestInput", "evaluateRequestBudget"], "ProjectRouterRuntimeBundle");
    this.retainResource("router", router, ["stream", "shutdown"], "ProjectRouterRuntimeBundle", [modelProviders, routerSessionCustomRouters]);
    this.resources.router = router;

    lspServiceAssemblyRecords(this.options.projectRoot, this.options.lspServiceFactory ? "application.lspServiceFactory" : "LspService");
    const lspService = this.options.lspServiceFactory?.({
      projectRoot: this.options.projectRoot,
      now: this.options.now,
    }) ?? new LspService();
    this.lspService = lspService;
    this.retainResource("lsp", lspService, ["registerProvider", "query", "dispose"], "ProjectRuntimeResourcesBundle / LspService");
    for (const method of ["registerProvider", "query", "dispose"] as const) {
      if (typeof lspService?.[method] !== "function") throw new TypeError(`LspService is missing ${method}.`);
    }

    const executionWorldBundle = new ProjectExecutionWorldBundle({
      entityObservationSink: this.options.entityObservationSink,
      projectId: this.options.entityObservationScopeForProject?.(this.options.projectRoot).projectId,
      projectRoot: this.options.projectRoot,
      snapshot,
      profile,
      now: this.options.now,
      extraTools: this.options.extraTools,
      subagentIdFactory: this.options.subagentIdFactory,
      skills: {
        loader: (name) => pluginRuntime.loadSkillPrompt(name),
        lister: () => pluginRuntime.getAllSkills(),
      },
      lsp: lspService,
      executionWorldBundleFactory: this.options.executionWorldBundleFactory,
    });
    this.executionWorldBundle = executionWorldBundle;
    const { executionWorld, tools } = executionWorldBundle.stage();
    const worldOwner = this.retainResource("executionWorld", executionWorld, ["dispose"], "ProjectExecutionWorldBundle");
    for (const [name, methods] of [
      ["fs", ["readFile", "stat"]], ["subprocess", ["execute"]], ["shell", ["execute"]],
      ["detachedShell", ["start"]], ["attachmentDelivery", ["realpath", "stat"]],
      ["planStorage", []], ["executionWorkspace", ["create"]], ["codeRuntime", ["resolveExecutable", "run"]],
      ["executionTransport", ["create", "cleanup"]], ["backgroundTasks", ["start", "get", "list", "dispose"]],
      ["executeCodeSandbox", ["resolvePolicy"]], ["network", ["fetch"]],
    ] as const) {
      const value = executionWorld[name];
      if (value) this.retainResource(`executionWorld.${name}`, value, methods,
        "Selected ExecutionWorldBundle provider", [], false, worldOwner);
    }
    const sandboxOwner = this.assemblyBindings.find(binding => binding.value === executionWorld.executeCodeSandbox)!.record;
    this.retainResource("executionWorld.executeCodeSandbox.port", executionWorld.executeCodeSandbox.port, ["prepare"],
      "Selected executeCodeSandbox provider", [], false, sandboxOwner);
    const toolsOwner = this.retainResource("tools", tools, ["register", "get", "list"], "ProjectExecutionWorldBundle", [executionWorld]);
    for (const tool of tools.listAll()) this.retainResource(`tools.${tool.name}`, tool, ["execute"],
      "Selected project ToolRegistry definition; effect owner remains the selected tool provider", [], false, toolsOwner);
    this.resources.executionWorld = executionWorld;
    this.resources.createSessionTools = (sessionWorld) => executionWorldBundle.createTools(sessionWorld);
    if (this.options.sessionExecutionProvider && !this.options.sessionExecutionStorageRoot) {
      throw new SessionExecutionProviderError(
        "sessionExecutionStorageRoot is required when a session execution provider is configured",
        "provider_missing",
      );
    }
    if (this.options.sessionExecutionProvider && this.options.sessionExecutionStorageRoot) {
      const provider = this.options.sessionExecutionProviderForProject?.(this.options.sessionExecutionProvider, this.options.projectRoot)
        ?? this.options.sessionExecutionProvider;
      const storageRoot = this.options.sessionExecutionStorageRoot;
      this.resources.sessionExecutionProvider = provider;
      this.resources.createSessionExecution = async ({ sessionKey, generation }) => {
        const readiness = await provider.probe();
        if (!readiness.ready) {
          throw new SessionExecutionProviderError(
            readiness.reason ?? `Execution provider is not ready: ${readiness.providerId}`,
            "provider_unavailable",
          );
        }
        const requiredCapabilities = this.options.requiredSessionExecutionCapabilities!;
        const missingCapabilities = requiredCapabilities.filter(capability => readiness.capabilities?.[capability] !== true);
        if (missingCapabilities.length > 0) {
          throw new SessionExecutionProviderError(
            `Execution provider is missing required capabilities: ${missingCapabilities.join(", ")}`,
            "provider_unavailable",
          );
        }
        const sandboxKey = sessionExecutionSandboxKey(sessionKey);
        const nextGeneration = Math.max(
          generation,
          (this.sessionGenerations.get(sessionKey) ?? 0) + 1,
        );
        const sessionRoot = join(storageRoot, sandboxKey);
        const generationFile = join(sessionRoot, ".pilotdeck", "control", "generation");
        let persistedGeneration = 0;
        try {
          persistedGeneration = Number.parseInt(await readFile(generationFile, "utf8"), 10) || 0;
        } catch (caughtError) {
          logCaughtError("cli/ProjectRuntimeResourcesBundle.ProjectRuntimeResourcesBundle.stage:307", caughtError, "debug", { sessionId: sessionKey });
          // A new session has no durable generation marker yet.
        }
        const allocatedGeneration = Math.max(nextGeneration, persistedGeneration + 1);
        sessionExecutionAssemblyRecords(provider, sessionKey, allocatedGeneration, readiness.capabilities, requiredCapabilities);
        this.sessionGenerations.set(sessionKey, allocatedGeneration);
        const lease = new SessionExecutionLease(provider, {
          sessionKey,
          sandboxKey,
          generation: allocatedGeneration,
          storage: {
            workspace: join(sessionRoot, "workspace"),
            home: join(sessionRoot, "home"),
            temp: join(sessionRoot, "tmp"),
            pipCache: join(sessionRoot, "home", ".cache", "pip"),
            npmCache: join(sessionRoot, "home", ".cache", "npm"),
            control: join(sessionRoot, ".pilotdeck", "control"),
            spill: join(sessionRoot, ".pilotdeck", "spill"),
            artifact: join(sessionRoot, ".pilotdeck", "artifact"),
            browserProfile: join(sessionRoot, ".pilotdeck", "browser", "profile"),
            browserDownload: join(sessionRoot, ".pilotdeck", "browser", "download"),
          },
          policy: this.options.sessionIsolationPolicy ?? { network: "deny" },
        });
        const handle = await lease.acquire();
        try {
          await mkdir(join(sessionRoot, ".pilotdeck", "control"), { recursive: true });
          await writeFile(generationFile, `${allocatedGeneration}\n`, "utf8");
        } catch (error) {
          logCaughtError("cli/ProjectRuntimeResourcesBundle.ProjectRuntimeResourcesBundle.stage:335", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
          try {
            await lease.release();
          } catch (cleanupError) {
            logCaughtError("cli/ProjectRuntimeResourcesBundle.ProjectRuntimeResourcesBundle.stage:338", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
            throw new AggregateError([error, cleanupError], "Failed to initialize and release session execution.", { cause: error });
          }
          throw error;
        }
        return { handle, release: () => lease.release() };
      };
    }

    const contextStorage = new ProjectContextStorageBundle(this.options.contextStorage).stage();
    this.retainResource("instructionStorage", contextStorage.instructionStorage, ["readText", "readDirectory"],
      this.options.contextStorage?.instructionStorage ? "instructionStorage caller" : "ProjectContextStorageBundle", [], !!this.options.contextStorage?.instructionStorage);
    this.retainResource("toolResultSpill", contextStorage.toolResultSpill, ["writeTextIfAbsent", "copyFileIfAbsent"],
      this.options.contextStorage?.toolResultSpill ? "toolResultSpill caller" : "ProjectContextStorageBundle", [], !!this.options.contextStorage?.toolResultSpill);
    const compaction = this.options.compactionProviderFactory?.({
      projectRoot: this.options.projectRoot,
      snapshot,
      now: this.options.now,
    });
    this.compaction = compaction;
    if (compaction) this.retainResource("compaction", compaction, ["buildPostCompactMessages", "truncateHeadPreservingCheckpoint"], "ProjectRuntimeResourcesBundle / selected compaction provider");
    const promptCacheCoordinator = this.options.promptCacheCoordinatorFactory?.({
      projectRoot: this.options.projectRoot,
      snapshot,
      now: this.options.now,
    });
    if (promptCacheCoordinator) this.retainResource("promptCacheCoordinator", promptCacheCoordinator, [], "Selected prompt cache coordinator provider", [], true);
    const sessionTitleProvider = this.options.sessionTitleProviderFactory?.({
      projectRoot: this.options.projectRoot,
      snapshot,
      modelRuntime: model,
      now: this.options.now,
    }) ?? createNativeSessionTitleProvider({
      modelRuntime: model,
      agentModel: snapshot.config.agent.model,
    });
    this.sessionTitleProvider = sessionTitleProvider;
    this.retainResource("sessionTitleProvider", sessionTitleProvider, ["generate"], "ProjectRuntimeResourcesBundle / selected session title provider", [model]);

    const mcpProvider = new ProjectMcpRuntimeProvider({
      projectRoot: this.options.projectRoot,
      pilotHome: this.options.pilotHome,
      createRuntime: this.options.mcpRuntimeFactory,
      onDiagnostic: (message, error) => {
        this.options.onDiagnostic?.(message, error);
      },
    });
    this.retainResource("mcpProvider", mcpProvider, ["acquireSharedRuntime", "getPerSessionServerSpecs", "dispose"], "ProjectRuntimeResourcesBundle / ProjectMcpRuntimeProvider");
    this.resources = {
      ...(this.resources.a2a ? { a2a: this.resources.a2a } : {}),
      snapshot,
      profile,
      model,
      modelProviders,
      tokenAccounting,
      router,
      routerSessionCustomRouters,
      pluginRuntime,
      tools,
      createSessionTools: (sessionWorld, lsp) => executionWorldBundle.createTools(sessionWorld, lsp),
      mcpProvider,
      executionWorld,
      ...(this.resources.sessionExecutionProvider ? { sessionExecutionProvider: this.resources.sessionExecutionProvider } : {}),
      ...(this.resources.createSessionExecution ? { createSessionExecution: this.resources.createSessionExecution } : {}),
      ...contextStorage,
      ...(compaction ? { compaction } : {}),
      ...(promptCacheCoordinator ? { promptCacheCoordinator } : {}),
      sessionTitleProvider,
      lsp: lspService,
    };

    const memoryBundle = new ProjectMemoryBundle({
      config: snapshot.config.memory,
      modelConfig: snapshot.config.model,
      agentModel: snapshot.config.agent.model.id,
      projectRoot: this.options.projectRoot,
      now: this.options.now,
      telemetry: this.options.telemetry,
      providerFactory: this.options.memoryProviderFactory,
    });
    this.memoryBundle = memoryBundle;
    Object.assign(this.resources, memoryBundle.stage());
    for (const name of ["memory", "memoryService", "memoryManagement"] as const) {
      const value = this.resources[name];
      if (value) this.retainResource(name, value, [], "ProjectMemoryBundle / selected memory provider");
    }
    this.staged = true;
    return this.resources as ProjectRuntimeResources;
  }

  async dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.disposePromise = this.disposeResources();
    return this.disposePromise;
  }

  private async disposeResources(): Promise<void> {
    const failures: unknown[] = [];
    try {
      await this.resources.mcpProvider?.dispose();
    } catch (error) {
      logCaughtError("cli/ProjectRuntimeResourcesBundle.ProjectRuntimeResourcesBundle.disposeResources:425", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
      failures.push(error);
    }

    try {
      await this.memoryBundle?.dispose();
    } catch (error) {
      logCaughtError("cli/ProjectRuntimeResourcesBundle.memory.dispose", error);
      failures.push(error);
    }

    const disposers: Array<() => void | Promise<void>> = [
      () => this.resources.pluginRuntime?.dispose(),
      () => this.resources.routerSessionCustomRouters?.dispose(),
      () => (this.resources.compaction ?? this.compaction)?.dispose?.(),
      () => (this.resources.sessionTitleProvider ?? this.sessionTitleProvider)?.dispose?.(),
      () => (this.resources.lsp ?? this.lspService)?.dispose(),
      () => this.executionWorldBundle?.dispose(),
      () => this.routerRuntime?.dispose(),
      () => this.modelRuntime?.dispose(),
    ];
    const results = await Promise.allSettled(disposers.map((dispose) => Promise.resolve().then(dispose))).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("cli/ProjectRuntimeResourcesBundle.ts.settle:444", result.reason); return results; });
    failures.push(...results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason));

    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) {
      throw new AggregateError(failures, "Failed to dispose project runtime resources.");
    }
    this.releasePluginOwner?.();
    this.releasePluginOwner = undefined;
    this.assemblySnapshot = validateModuleAssemblyAssociation({ records: [], bindings: [] });
  }
}

export function sessionExecutionAssemblyRecords(
  provider: SessionExecutionProvider,
  sessionKey: string,
  generation: number,
  capabilities: Readonly<Record<string, boolean>> = {},
  requiredCapabilities: readonly string[] = [],
): readonly ModuleAssemblyRecord[] {
  validateSessionExecutionModule(provider);
  const optionalMethods = SESSION_EXECUTION_MODULE_CONTRACT.optionalMethods.filter((method) => typeof Reflect.get(provider, method) === "function");
  const scope = { kind: "session" as const, id: JSON.stringify([sessionKey, generation]) };
  const lifecycle = {
    activate: "Host constructs TrustedSessionBinding and SessionExecutionLease after ready probe.",
    ready: "Selected provider probe must report ready before acquire.",
    stopAccepting: "Host stops new leases; bound handle.stop cancels its original execution world.",
    drain: "Lease release awaits pending create and original handle.dispose.",
    dispose: "Session owns handle/lease; application owns selected provider disposal.",
    rollback: "Marker publication failure releases acquired lease before rejecting; partial create belongs to provider.",
  };
  const observation = {
    tracking: "incomplete" as const, producer: "SessionExecutionTracking", entities: ["session.execution"],
    queryScope: "Original session/generation, process-local RuntimeEntityStore when tracking is configured.",
    gaps: "Memory-only tracking is not a receipt; reported capabilities do not prove current Linux enforcement.",
  };
  return validateModuleAssembly([{
    moduleId: "session-execution-provider", instanceId: "provider", contract: SESSION_EXECUTION_MODULE_CONTRACT.id,
    contractVersion: String(provider.contractVersion), implementationId: provider.id, scope, instancePolicy: "single",
    provides: [{ port: "session-execution", version: "1", methods: [...SESSION_EXECUTION_MODULE_CONTRACT.requiredMethods, ...optionalMethods],
      capabilities: [...new Set([...optionalMethods, ...Object.entries(capabilities).filter(([, enabled]) => enabled === true).map(([name]) => name)])] }],
    requires: [], requiredCapabilities: [], safetyCapabilities: [], alternatives: [],
    optionalCapabilities: SESSION_EXECUTION_MODULE_CONTRACT.optionalMethods.filter((method) => !optionalMethods.includes(method)).map((method) => ({
      providerId: "provider", port: "session-execution", capability: method, defaultBehavior: "provider_unavailable; no emulated success or fallback.",
    })),
    owner: provider.id,
    state: [{ entity: "session.execution", field: "os-effects", kind: "authority", source: "bound provider handle", revision: "session generation", persistenceOwner: "OS provider; host storage owner retains generation marker" }],
    lifecycle, observation,
  }, {
    moduleId: "session-execution-lease", instanceId: "lease", contract: "host.session-execution-lease", contractVersion: "1",
    implementationId: "SessionExecutionLease", scope, instancePolicy: "single",
    provides: [{ port: "lease", version: "1", methods: ["acquire", "stop", "release"], capabilities: [] }],
    requires: [{ providerId: "provider", port: "session-execution", version: "1", methods: ["createSession"] }],
    requiredCapabilities: [], optionalCapabilities: [],
    safetyCapabilities: requiredCapabilities.map(capability => ({ providerId: "provider", port: "session-execution", capability })),
    alternatives: [], owner: "host session composition",
    state: [{ entity: "session.execution", field: "lease", kind: "ephemeral", source: "original provider handle", revision: "session generation", persistenceOwner: "none" }],
    lifecycle, observation,
  }]);
}
