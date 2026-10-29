import { logCaughtError } from "../composition/catchLogging.js";
import { combineModuleAssemblyAssociations } from "./ModuleAssemblyAssociation.js";
import { sessionModuleAssembly } from "../session/storage/SessionModuleAssembly.js";
import { initializeAgentProjectSessionScope, validateAgentProjectSessionLoad } from "../session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask, publishServerTaskWait, consumeServerTaskWait, releaseServerTaskWait } from "../session/events/A2AObservation.js";
import { randomUUID } from "node:crypto";
import { lstat, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { PluginDeletionBarrier, PluginDeletionTransactions } from "./PluginDeletionBarrier.js";
import { tmpdir } from "node:os";
import { join as joinPath, resolve } from "node:path";
import { BackgroundSubagentRuntime } from "../agent/sub/BackgroundSubagentRuntime.js";
import { createIndependentMemoryOperation } from "../agent/session/IndependentMemoryOperation.js";
import { createPublicModelOperation } from "../agent/session/PublicModelOperation.js";
import { createPublicModelInvokerPort } from "../agent/modules/llm/publicModelInvokerAdapter.js";
import { createRouterModelInvokerPort } from "../agent/modules/llm/routerModelInvokerAdapter.js";
import { JsonlRuntimeTraceSink } from "../agent/runtime/observation/TraceStore.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { JsonlInvocationLogSink, resolveInvocationStorageConfig } from "../storage/invocationStorage.js";
import { loadPluginFromPath } from "../extension/index.js";
import { GatewaySessionPermissionRuleSetRegistry, createGatewayUserDialogJournal, createGatewaySessionCatalogConsumer, } from "../gateway/index.js";
import { createGatewayNativeSessionStorage, createGatewayNativeSessionStorageAsync, resolveGatewayNativeProjectChatDir, } from "../gateway/storage/NativeSessionStorageAdapter.js";
import { DialogGatewayError } from "../gateway/dialog/errors.js";
import { isDeepStrictEqual } from "node:util";
import { commitTranscript, confirmTranscriptCommitEntries } from "../agent/runtime/context/CommitReceipt.js";
import { GatewaySessionPermissionModeRegistry, } from "../gateway/index.js";
import { parsePluginMcpServers } from "../mcp/index.js";
import { PilotSdkSessionSettingsError, resolvePilotSdkSessionSettings, validatePilotSdkSettingSources, } from "../pilot/index.js";
import { isOptionalFeatureEnabled } from "../pilot/config/optionalFeature.js";
import { DEFAULT_ALLOWED_TOOLS, DEFAULT_JUDGE_TIMEOUT_MS, DEFAULT_TRIGGER_TIERS, } from "../router/config/schema.js";
import { createNativeRouterSessionStateProvider, RouterRuntimeError, } from "../router/index.js";
import { createAgentProjectSessionStorage, FileHistoryStore, } from "../session/index.js";
import { readAgentProjectSessionTranscript } from "../session/storage/ProjectSessionStorage.js";
import { loadBuiltinPlugins } from "../extension/plugins/builtin/loadBuiltinPlugins.js";
import { ProjectRuntimeResourcesBundle, } from "./ProjectRuntimeResourcesBundle.js";
import { ProjectSessionFactory } from "./ProjectSessionFactory.js";
import { ProjectRouterEventBusProvider } from "./ProjectRouterEventBusProvider.js";
import { BrowserUseSessionMcpSpecPreparer } from "./BrowserUseSessionMcpSpecPreparer.js";
import { acceptsFormDialogAnswer } from "../tool/dialog/FormDialogSchema.js";
import { recoverPendingLastTurnReplacements } from "../web/server/replaceLastTurn.js";
import { loadMcpServerConfig } from "../mcp/config/loadMcpServerConfig.js";
/**
 * Application-owned project generation registry. It is the sole owner of
 * generation publication, retirement and runtime/session leases; individual
 * resource providers remain owned by ProjectRuntimeResourcesBundle.
 */
export class ProjectRuntimeRegistry {
    options;
    nextA2AGeneration = 0;
    acpLoadRequirements = new Map();
    a2aServerPreparations = new Set();
    serverFactTails = new Map();
    serverFactWriters = new Map();
    runtimes = new Map();
    retainedRuntimes = new Set();
    resourceBundles = new Set();
    resourceOwnership = new WeakMap();
    sdkPluginAssembly = new WeakMap();
    sdkPluginSequence = 0;
    extensionBindings = new Map();
    pluginDeletionFences = new Set();
    pluginDeletionTransactions = new PluginDeletionTransactions(new PluginDeletionBarrier(target => this.sealPluginDeletion(target)));
    reloadTail = Promise.resolve();
    disposed = false;
    disposePromise;
    runtimeDisposals = new Set();
    failedRuntimeDisposals = new Map();
    failedBuildRollbacks = new Map();
    backgroundRuntimes = new Set();
    backgroundShutdown;
    stoppingBackground = false;
    gateway;
    /** Exact session retains avoid leaking fallback permission state by key. */
    permissionRuleSets = new GatewaySessionPermissionRuleSetRegistry();
    permissionModes = new GatewaySessionPermissionModeRegistry();
    sdkSessionConfigs = new Map();
    sdkConfigChangeHandlers = new Map();
    sessionHookHandlers = new Map();
    sdkSessionPlugins = new Map();
    ownedSdkPlugins = new Set();
    sdkPluginLoads = new Set();
    sdkPluginDisposals = new Map();
    sdkSessionMcpServers = new Map();
    sdkMcpPermissionOverrides = new Map();
    sdkMcpPermissionRules = new Map();
    sdkThinkingOverrides = new Map();
    sdkSessionProjects = new Map();
    ephemeralSessions = new Map();
    recoveredUserDialogs = new Map();
    recoveringUserDialogs = new Map();
    recoveredUserDialogWriteQueues = new Map();
    recoveredNativeStorageChatDirs = new Set();
    sessionFactory;
    _extraTools;
    _sessionOverrides;
    /** Shared only across Router generations; it is never durable Session state. */
    sharedSessionState;
    ownsSharedSessionState;
    sessionCatalogConsumer;
    routerEvents;
    browserUseMcpSpecs;
    constructor(options) {
        this.options = options;
        this._extraTools = options.extraTools ? [...options.extraTools] : [];
        this._sessionOverrides = options.sessionOverrides;
        this.sharedSessionState = options.routerSessionState ?? createNativeRouterSessionStateProvider({
            now: () => options.now().getTime(),
        });
        this.ownsSharedSessionState = options.routerSessionState === undefined;
        this.sessionCatalogConsumer = createGatewaySessionCatalogConsumer({
            catalog: options.sessionCatalog,
            resolveStorage: (input) => this.resolve(input.projectKey).projectStorage,
        });
        this.routerEvents = new ProjectRouterEventBusProvider({
            pilotHome: options.pilotHome,
            onRetryProgress: (event) => this.gateway?.broadcastRetryProgress(event),
        });
        this.browserUseMcpSpecs = new BrowserUseSessionMcpSpecPreparer({
            env: options.env,
            buildArgs: options.buildBrowserUseArgs,
        });
        this.sessionFactory = new ProjectSessionFactory({
            getProjectModuleAssemblySnapshot: runtime => runtime.resourcesBundle.getModuleAssemblySnapshot(),
            handleObservationForSession: (context, runtime) => options.entityObservationSink
                ? new RuntimeObservation({ ...options.entityObservationScopeForProject?.(runtime.projectRoot),
                    projectId: runtime.projectRoot, sessionId: context.sessionKey }, options.entityObservationSink)
                : undefined,
            sessionAdmission: options.sessionAdmission,
            getSessionLoadRequirement: sessionKey => this.acpLoadRequirements.get(sessionKey),
            registerServerTaskFacts: (sessionKey, storage, handle) => {
                if (this.serverFactWriters.has(sessionKey))
                    throw new Error("Server task writer already registered");
                const entry = { storage, tail: Promise.resolve(), active: () => handle.state === "active" };
                this.serverFactWriters.set(sessionKey, entry);
                return () => {
                    if (this.serverFactWriters.get(sessionKey) === entry)
                        this.serverFactWriters.delete(sessionKey);
                    return entry.tail.then(() => { });
                };
            },
            registerSessionExecution: options.registerSessionExecution,
            resolveRuntime: (projectKey) => this.resolveForSession(projectKey),
            acquireRuntimeLease: (runtime) => this.acquireRuntimeLease(runtime),
            acquirePermissionRuleSet: ({ sessionKey, permissionRules }) => {
                const lease = this.permissionRuleSets.acquire(sessionKey, permissionRules);
                this.syncSdkMcpPermissionRules(sessionKey, lease.rules.ask);
                return lease;
            },
            getSessionOverride: (sessionKey) => this._sessionOverrides?.get(sessionKey),
            getGateway: () => this.gateway,
            getSdkSessionConfig: (sessionKey, runtime) => this.resolveSdkSessionConfig(sessionKey, runtime),
            getSdkSessionPlugins: (sessionKey) => this.sdkSessionPlugins.get(sessionKey) ?? [],
            retainExtensionBinding: (context, runtime, snapshot) => {
                const token = {};
                const outputStyle = this.sdkSessionConfigs.get(context.sessionKey)?.outputStyle;
                const selectedStyle = outputStyle && runtime.pluginRuntime.createView(this.sdkSessionPlugins.get(context.sessionKey) ?? []).getOutputStyle(outputStyle);
                const binding = {
                    kind: "session", id: context.sessionKey, projectKey: runtime.projectRoot, generationId: runtime.generationId,
                    configurationVersion: runtime.snapshot.version, pluginRevision: snapshot.generation,
                    contributions: {
                        commands: snapshot.commands.map(item => item.name), skills: snapshot.skills.map(item => item.name),
                        tools: snapshot.tools.map(item => item.tool.name), routers: snapshot.routers.map(item => item.namespace),
                        prompts: snapshot.prompts.map(item => item.name), mcpServers: Object.keys(snapshot.mcpServers),
                    },
                    hooks: Object.entries(snapshot.hooks).map(([event, matchers]) => ({ event,
                        matchers: matchers.length, handlers: matchers.reduce((count, matcher) => count + matcher.hooks.length, 0) })),
                    ...(outputStyle ? { outputStyle: { name: outputStyle, status: selectedStyle ? "selected" : "missing" } } : {}),
                    readiness: "preparing", replacementBoundary: "next-session",
                };
                this.extensionBindings.set(token, binding);
                return Object.assign(async () => { this.extensionBindings.delete(token); }, {
                    markPrepared: () => { binding.readiness = "prepared"; },
                    markActive: () => { binding.readiness = "active"; },
                    markReleasing: () => { binding.readiness = "releasing"; },
                    markCleanupFailed: (error) => {
                        runtime.sessionCleanupFailure ??= error;
                        runtime.resolveSessionDrain?.();
                    },
                });
            },
            getSdkOutputStyleContent: (sessionKey, runtime) => {
                const name = this.sdkSessionConfigs.get(sessionKey)?.outputStyle;
                if (!name)
                    return undefined;
                const plugins = this.sdkSessionPlugins.get(sessionKey) ?? [];
                return (plugins.length > 0
                    ? runtime.pluginRuntime.createView(plugins).getOutputStyle(name)
                    : runtime.pluginRuntime.getOutputStyle(name))?.content;
            },
            getSdkMcpServers: (sessionKey) => Object.fromEntries([...(this.sdkSessionMcpServers.get(sessionKey)?.servers.entries() ?? [])]
                .filter(([, server]) => server.enabled)
                .map(([name, server]) => [name, server.source === "acp"
                    ? { ...toPluginMcpConfig(server.config), perSession: true }
                    : server.config])),
            getSessionMcpPreparation: (sessionKey) => this.sdkSessionMcpServers.get(sessionKey)?.preparation,
            getSdkThinking: (sessionKey) => this.sdkThinkingOverrides.get(sessionKey) ?? undefined,
            userDialogStore: options.userDialogStore,
            registerSdkConfigChangeHandler: (sessionKey, handler) => this.registerSdkConfigChangeHandler(sessionKey, handler),
            registerSessionHookHandler: (sessionKey, handler) => this.registerSessionHookHandler(sessionKey, handler),
            organizationToolPolicy: options.organizationToolPolicy,
            organizationPolicy: options.organizationPolicy,
            createStorage: ({ runtime, sessionKey, now, observation }) => this.isEphemeralSession(sessionKey)
                ? this.getOrCreateEphemeralStorage(sessionKey, now)
                : createGatewayNativeSessionStorageAsync({
                    ...runtime.projectStorage,
                    sessionId: sessionKey,
                    observation,
                    now,
                }, options.nativeSessionStorage),
            permissionMode: options.permissionMode,
            additionalWorkingDirectories: options.additionalWorkingDirectories,
            mcpRuntimeFactory: options.mcpRuntimeFactory,
            preparePerSessionSpecs: ({ runtime, context, specs, storageRoot }) => this.browserUseMcpSpecs.prepare({
                projectRoot: runtime.projectRoot,
                sessionKey: context.sessionKey,
                proxy: runtime.snapshot.config.proxy,
                specs,
                storageRoot,
            }),
            getAlwaysOnToolNames: () => this._extraTools
                .filter((tool) => tool.name.startsWith("always_on_"))
                .map((tool) => tool.name),
            permissionTimeoutMs: options.permissionTimeoutMs,
            elicitationTimeoutMs: options.elicitationTimeoutMs,
            pilotHome: options.pilotHome,
            env: options.env,
            now: options.now,
            continuations: options.continuations,
            agentLoopFactory: options.agentLoopFactory,
            testAgentConfigOverrides: options.testAgentConfigOverrides,
            testOnAutomaticCompactionTrigger: options.testOnAutomaticCompactionTrigger,
            testAgentLoopFactory: options.testAgentLoopFactory,
            shouldCollectFileArtifacts: (runtime) => resolve(runtime.projectRoot) !== resolve(options.pilotHome),
            onDiagnostic: (message, error) => {
                // eslint-disable-next-line no-console
                console.warn(`[pilotdeck] ${message}`, error instanceof Error ? error.message : error ?? "");
            },
            __testObserveModuleAssemblyRecords: options.__testObserveModuleAssemblyRecords,
            __testObserveSelectedModuleAssemblyRecord: options.__testObserveSelectedModuleAssemblyRecord,
            __testOnSessionToolRegistryDispose: options.__testOnSessionToolRegistryDispose,
        });
    }
    setGateway(gateway) {
        this.gateway = gateway;
    }
    getProjectModuleAssemblySnapshot(root) {
        const owner = root.bindings.find(binding => binding.value === this.gateway)?.record;
        if (!owner)
            throw new TypeError("Project resources require their original Gateway owner binding.");
        const snapshots = [...[...this.resourceBundles].map(bundle => bundle.getModuleAssemblySnapshot()),
            ...this.sessionFactory.getRetainedProjectModuleAssemblySnapshots()];
        const ownership = snapshots.flatMap(snapshot => snapshot.bindings.filter(binding => binding.record.moduleId === "ProjectRuntimeResourcesBundle").map(binding => {
            let relation = this.resourceOwnership.get(binding.record);
            if (!relation) {
                relation = Object.freeze({ owner, member: binding.record });
                this.resourceOwnership.set(binding.record, relation);
            }
            if (relation.owner !== owner)
                throw new TypeError("Project resource Gateway owner changed.");
            return relation;
        }));
        const plugins = [...this.ownedSdkPlugins].map(plugin => {
            let snapshot = this.sdkPluginAssembly.get(plugin);
            if (!snapshot) {
                const record = sessionModuleAssembly({ moduleId: "sdk.plugin", scope: { kind: "process", id: `${owner.instanceId}:${++this.sdkPluginSequence}` },
                    implementationId: plugin.name, owner: "ProjectRuntimeRegistry.ownedSdkPlugins", port: plugin,
                    requiredMethods: [], optionalMethods: ["dispose"], state: [], entities: [],
                    lifecycle: { activate: "Original SDK loader retains the loaded plugin before publication.", ready: "Original SDK validation controls publication.",
                        stopAccepting: "Original registry admission cutoff.", drain: "Original sdkPluginLoads and session resources drain.",
                        dispose: "Original drainSdkPlugins cleanup; no added disposer.", rollback: "Failed publication or cleanup retains the original plugin." } });
                snapshot = { records: [record], bindings: [{ value: plugin, record }], ownership: [{ owner, member: record }] };
                this.sdkPluginAssembly.set(plugin, snapshot);
            }
            return snapshot;
        });
        const projects = combineModuleAssemblyAssociations([root, ...snapshots, ...plugins, { records: [], bindings: [], ownership }]);
        const sessions = this.sessionFactory.getModuleAssemblySnapshots(projects).map(({ runtime, snapshot }) => {
            const parent = snapshots.flatMap(snapshot => snapshot.bindings).find(binding => binding.value === runtime.resourcesBundle)?.record;
            if (!parent)
                throw new TypeError("Retained session requires its original project resource owner.");
            const members = snapshot.records.filter(record => !projects.records.includes(record)
                && !snapshot.ownership?.some(relation => relation.member === record));
            const relations = members.map(member => {
                let relation = this.resourceOwnership.get(member);
                if (!relation) {
                    relation = Object.freeze({ owner: parent, member });
                    this.resourceOwnership.set(member, relation);
                }
                if (relation.owner !== parent)
                    throw new TypeError("Retained session project owner changed.");
                return relation;
            });
            return { ...snapshot, ownership: [...snapshot.ownership ?? [], ...relations] };
        });
        return combineModuleAssemblyAssociations([projects, ...sessions]);
    }
    /** Gateway consumes this port; the registry keeps session rule ownership. */
    permissionGrantPort() {
        return this.permissionRuleSets;
    }
    /** Gateway consumes this volatile host policy; it is never durable Session state. */
    permissionModePort() {
        return this.permissionModes;
    }
    async disposeSessionMcpRuntimes() {
        await this.sessionFactory.dispose();
        await Promise.all([...this.ephemeralSessions.keys()].map((sessionKey) => this.disposeEphemeralSession(sessionKey)));
    }
    stopBackgroundSubagents() {
        if (this.backgroundShutdown)
            return this.backgroundShutdown;
        this.stoppingBackground = true;
        for (const runtime of this.runtimes.values()) {
            runtime.memoryMaintenanceAbort.abort();
            runtime.publicModelAbort.abort();
        }
        this.backgroundShutdown = (async () => {
            await Promise.all([...this.backgroundRuntimes].map((runtime) => runtime.shutdown()));
            await this.reloadTail.catch((caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.stopBackgroundSubagents:377", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
            await Promise.all([...this.backgroundRuntimes].map((runtime) => runtime.shutdown()));
        })();
        return this.backgroundShutdown;
    }
    disposeProjectRuntimes() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposed = true;
        for (const runtime of this.runtimes.values()) {
            runtime.memoryMaintenanceAbort.abort();
            runtime.publicModelAbort.abort();
        }
        this.disposePromise = this.reloadTail
            .catch((caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.disposeProjectRuntimes:387", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; })
            .then(async () => {
            const factResults = await Promise.allSettled([...this.serverFactTails.values()]);
            const failures = factResults.flatMap(result => result.status === "rejected" ? [result.reason] : []);
            const rollbackResults = await Promise.allSettled([...this.failedBuildRollbacks.values()]);
            failures.push(...rollbackResults.flatMap(result => result.status === "rejected" ? [result.reason] : []));
            await Promise.all([...this.recoveredUserDialogWriteQueues.values()]);
            const runtimes = [...this.runtimes.values()];
            this.runtimes.clear();
            try {
                await this.disposePublishedRuntimes(runtimes);
            }
            catch (error) {
                failures.push(error);
            }
            finally {
                this.permissionModes.dispose();
                if (this.ownsSharedSessionState) {
                    this.sharedSessionState.clear();
                }
            }
            if (failures.length === 1)
                throw failures[0];
            if (failures.length > 1)
                throw new AggregateError(failures, "Failed to drain and dispose project runtimes.");
            await this.drainSdkPlugins();
            this.options.pluginContributionAuthority?.releaseAfterDrain();
        });
        return this.disposePromise;
    }
    invalidate(projectRoot) {
        if (this.disposed)
            return;
        if (projectRoot) {
            const runtime = this.runtimes.get(projectRoot);
            if (runtime)
                this.retireRuntime(runtime);
            this.runtimes.delete(projectRoot);
            return;
        }
        for (const runtime of this.runtimes.values())
            this.retireRuntime(runtime);
        this.runtimes.clear();
    }
    acquireRuntimeLease(runtime) {
        if (this.pluginDeletionFences.size)
            throw new Error("Project runtime lease admission is fenced by plugin deletion.");
        if (runtime.runtimeState !== "active") {
            throw new Error(`Project runtime is ${runtime.runtimeState}.`);
        }
        runtime.sessionLeases += 1;
        let released = false;
        return async () => {
            if (released)
                return;
            released = true;
            runtime.sessionLeases -= 1;
            if (runtime.sessionLeases === 0)
                runtime.resolveSessionDrain?.();
            if (runtime.runtimeState === "retired" && runtime.sessionLeases === 0) {
                await this.trackRuntimeDispose(runtime);
            }
        };
    }
    async withPublicModelRuntime(runtime, signal, run) {
        this.assertActive();
        const combined = signal ? AbortSignal.any([runtime.publicModelAbort.signal, signal]) : runtime.publicModelAbort.signal;
        combined.throwIfAborted();
        const release = this.acquireRuntimeLease(runtime);
        try {
            return await run(combined);
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.publicModel", error, combined.aborted ? "debug" : "warn");
            try {
                await release();
            }
            catch (cleanupError) {
                logCaughtError("cli/ProjectRuntimeRegistry.publicModel.release", cleanupError);
                throw new AggregateError([error, cleanupError], "Public model operation and generation release failed.", { cause: error });
            }
            throw error;
        }
        finally {
            await release();
        }
    }
    publicModelOperation(runtime, options = {}) {
        const storage = resolveInvocationStorageConfig(this.options.env) ?? {
            root: resolveGatewayNativeProjectChatDir(runtime.projectStorage, this.options.nativeSessionStorage),
        };
        const sink = options.invocationLogSink ?? new JsonlInvocationLogSink(storage);
        return createPublicModelOperation({
            projectRoot: runtime.projectRoot, projectKey: runtime.projectRoot, now: this.options.now,
            createStorage: ({ execution }) => createGatewayNativeSessionStorageAsync({
                ...runtime.projectStorage, sessionId: execution.sessionId, now: this.options.now,
            }, this.options.nativeSessionStorage),
            createObservationSink: ({ execution }) => new JsonlRuntimeTraceSink(storage, {
                workspaceId: runtime.projectRoot, sessionId: execution.sessionId, turnId: execution.turnId,
            }),
            createModelPort: ({ settlementPort, consumeAccounting, admission }) => {
                const port = createPublicModelInvokerPort(runtime.model, {
                    settlementPort, consumeAccounting, projectPath: runtime.projectRoot,
                    streamTimeoutMs: options.streamTimeoutMs, purpose: admission.operation,
                    observeAttempt: (attempt, context) => runtime.router.observeModelAttempt(attempt, context, {
                        projectPath: runtime.projectRoot, caller: "public_model", purpose: admission.operation,
                    }),
                });
                const auditContext = (context) => ({
                    ...context, invocationLogSink: sink, workspaceId: runtime.projectRoot, storageConfigVersion: storage.storageConfigVersion,
                });
                return { ...port,
                    prepare: input => port.prepare({ ...input, context: auditContext(input.context) }),
                    stream: input => port.stream({ ...input, context: auditContext(input.context) }),
                };
            },
        });
    }
    async withIndependentMemoryOperation(runtime, input, run) {
        this.assertActive();
        runtime.memoryMaintenanceSignal.throwIfAborted();
        if (input.projectRoot !== runtime.projectRoot)
            throw new Error("Memory maintenance project generation mismatch.");
        const release = this.acquireRuntimeLease(runtime);
        const signal = input.signal
            ? AbortSignal.any([runtime.memoryMaintenanceSignal, input.signal])
            : runtime.memoryMaintenanceSignal;
        const operation = createIndependentMemoryOperation({
            projectRoot: runtime.projectRoot,
            now: this.options.now,
            createStorage: ({ execution }) => createGatewayNativeSessionStorageAsync({
                ...runtime.projectStorage, sessionId: execution.sessionId, now: this.options.now,
            }, this.options.nativeSessionStorage),
            createObservationSink: ({ execution }) => new JsonlRuntimeTraceSink(resolveInvocationStorageConfig(this.options.env) ?? {
                root: resolveGatewayNativeProjectChatDir(runtime.projectStorage, this.options.nativeSessionStorage),
            }, { workspaceId: runtime.projectRoot, sessionId: execution.sessionId, turnId: execution.turnId }),
            createModelPort: ({ settlementPort, consumeAccounting }) => createRouterModelInvokerPort(runtime.router, {
                projectPath: runtime.projectRoot, settlementPort, consumeAccounting,
                managedModelPolicy: this.options.organizationPolicy?.models,
            }),
        });
        let result;
        try {
            result = await operation({ ...input, signal }, run);
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.independentMemory", error);
            try {
                await release();
            }
            catch (cleanupError) {
                logCaughtError("cli/ProjectRuntimeRegistry.independentMemory.release", cleanupError);
                throw new AggregateError([error, cleanupError], "Memory operation and generation release failed.", { cause: error });
            }
            throw error;
        }
        await release();
        return result;
    }
    retireRuntime(runtime) {
        if (runtime.runtimeState !== "active")
            return;
        runtime.runtimeState = "retired";
        this.observeRuntime(runtime, "retire", "confirmed");
        runtime.memoryMaintenanceAbort.abort();
        runtime.publicModelAbort.abort();
        void this.trackRuntimeDispose(runtime).catch((error) => {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.retireRuntime:437", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
        });
    }
    trackRuntimeDispose(runtime) {
        const disposal = this.disposeRuntime(runtime);
        this.runtimeDisposals.add(disposal);
        void disposal.then(() => this.runtimeDisposals.delete(disposal), (caughtError) => {
            this.failedRuntimeDisposals.set(disposal, caughtError);
            this.runtimeDisposals.delete(disposal);
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.trackRuntimeDispose:448", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        });
        return disposal;
    }
    disposeRuntime(runtime) {
        if (runtime.disposePromise)
            return runtime.disposePromise;
        runtime.disposePromise = (async () => {
            try {
                if (runtime.sessionLeases > 0 && !runtime.sessionCleanupFailure) {
                    await new Promise((resolveDrain) => { runtime.resolveSessionDrain = resolveDrain; });
                    runtime.resolveSessionDrain = undefined;
                }
                if (runtime.sessionCleanupFailure)
                    throw Object.assign(new Error("Session resource cleanup is unconfirmed.", {
                        cause: runtime.sessionCleanupFailure,
                    }), { code: "result_unknown" });
                await runtime.backgroundSubagents.shutdown();
                await runtime.resourcesBundle.dispose();
                this.resourceBundles.delete(runtime.resourcesBundle);
                this.backgroundRuntimes.delete(runtime.backgroundSubagents);
                runtime.runtimeState = "disposed";
                this.retainedRuntimes.delete(runtime);
                this.observeRuntime(runtime, "dispose", "confirmed");
            }
            catch (error) {
                this.observeRuntime(runtime, "dispose", "result_unknown");
                throw error;
            }
        })();
        return runtime.disposePromise;
    }
    observeRuntime(runtime, action, phase) {
        new RuntimeObservation({ ...this.options.entityObservationScopeForProject?.(runtime.projectRoot),
            projectId: runtime.projectRoot, sessionId: "$project", operationId: runtime.generationId }, this.options.entityObservationSink)
            .record("lifecycle", "project.generation", { entityChange: {
                entity: { type: "project.generation", id: runtime.generationId, owner: "ProjectRuntimeRegistry", scope: "project" }, action, phase,
            } });
    }
    updateSubsystems(config) {
        this._extraTools = config.extraTools;
        this._sessionOverrides = config.sessionOverrides;
        this.invalidate();
    }
    reload(projectKey) {
        this.assertActive();
        const queued = this.reloadTail
            .catch((caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.reload.queued:478", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; })
            .then(() => this.performReload(projectKey));
        this.reloadTail = queued.then(() => undefined);
        void this.reloadTail.catch((error) => {
            logCaughtError("cli/ProjectRuntimeRegistry.reload.tail", error, "warn");
        });
        return queued;
    }
    extensionActivationFacts(projectKey) {
        const selected = projectKey === undefined ? undefined : resolve(projectKey);
        return {
            status: "observed", complete: false,
            reason: "Original registry, catalog leases and session hook/style bindings observed; external host activation and provider readiness are not certified.",
            runtimes: [...this.retainedRuntimes].filter(runtime => selected === undefined || runtime.projectRoot === selected).map(runtime => ({
                projectKey: runtime.projectRoot, generationId: runtime.generationId, configurationVersion: runtime.snapshot.version,
                pluginRevision: runtime.pluginRuntime.generation, state: runtime.runtimeState, retainedLeases: runtime.sessionLeases,
                plugins: runtime.pluginRuntime.describeLoadedPlugins(),
            })),
            stillBoundScopes: structuredClone([...this.extensionBindings.values()].filter(binding => selected === undefined || binding.projectKey === selected)),
        };
    }
    retainCommandCatalogBinding(projectKey, runtime, snapshot) {
        const token = {};
        this.extensionBindings.set(token, {
            kind: "catalog", id: randomUUID(), projectKey, generationId: runtime.generationId,
            configurationVersion: runtime.snapshot.version, pluginRevision: snapshot.generation,
            contributions: { commands: snapshot.commands.map(command => command.name), skills: [], tools: [], routers: [], prompts: [], mcpServers: [] },
            readiness: "active", replacementBoundary: "next-catalog-request",
        });
        return async () => { this.extensionBindings.delete(token); };
    }
    beginPluginDeletion(input, caller) {
        return this.pluginDeletionTransactions.begin(input, caller);
    }
    finishPluginDeletion(input, caller) {
        return this.pluginDeletionTransactions.finish(input, caller);
    }
    sealPluginDeletion(target) {
        this.assertActive();
        // No process enumeration or configuration flag can establish complete ownership.
        const service = this.options.pluginDeletionCoverage;
        if (!service)
            throw new Error("Complete cross-process and retired contribution coverage is unavailable.");
        this.pluginDeletionFences.add(target.pluginPath);
        const runtimes = [...this.retainedRuntimes].filter(runtime => runtime.runtimeState !== "disposed");
        const coverage = service.seal(target, Object.freeze(runtimes));
        if (coverage.runtimes.length !== runtimes.length || new Set(coverage.runtimes).size !== runtimes.length
            || runtimes.some(runtime => !coverage.runtimes.includes(runtime))) {
            throw new Error("Deletion coverage does not bind every retained runtime.");
        }
        if (coverage.wholeRegistryDrain) {
            const sdkPlugins = new Map(this.sdkSessionPlugins);
            const sdkConfigs = new Map(this.sdkSessionConfigs);
            // Conservative production mode: join original refresh, catalog/session leases
            // and every contribution disposer, then reconstruct on later admission.
            for (const runtime of runtimes) {
                if (this.runtimes.get(runtime.projectRoot) === runtime)
                    this.runtimes.delete(runtime.projectRoot);
                this.retireRuntime(runtime);
            }
            return {
                bindings: runtimes.map(runtime => ({ projectKey: runtime.projectRoot, runtime: runtime.pluginRuntime,
                    pluginGeneration: runtime.pluginRuntime.generation })),
                drain: async () => {
                    await this.reloadTail;
                    await Promise.all(runtimes.map(runtime => this.trackRuntimeDispose(runtime)));
                    await this.drainSdkPlugins();
                    await coverage.drain();
                },
                finish: async (outcome) => {
                    await coverage.reconcile(outcome);
                    const restored = new Map();
                    const replacements = new Map();
                    for (const [sessionKey, plugins] of sdkPlugins) {
                        if (!sdkConfigs.has(sessionKey) || this.sdkSessionConfigs.get(sessionKey) !== sdkConfigs.get(sessionKey))
                            continue;
                        const next = [];
                        for (const original of plugins) {
                            if (outcome === "deleted" && resolve(original.path) === target.pluginPath)
                                continue;
                            let fresh = replacements.get(original);
                            if (!fresh) {
                                const path = await realpath(original.path);
                                this.options.pluginContributionAuthority?.claimDirectory(path);
                                fresh = await loadPluginFromPath(path, original.source);
                                this.ownedSdkPlugins.add(fresh);
                                if (fresh.name !== original.name || resolve(fresh.path) !== path)
                                    throw new Error("SDK rebuild identity mismatch.");
                                replacements.set(original, fresh);
                            }
                            next.push(fresh);
                        }
                        restored.set(sessionKey, next);
                    }
                    for (const [sessionKey, plugins] of restored) {
                        if (this.sdkSessionConfigs.get(sessionKey) === sdkConfigs.get(sessionKey))
                            this.sdkSessionPlugins.set(sessionKey, plugins);
                    }
                    await coverage.release();
                    this.pluginDeletionFences.delete(target.pluginPath);
                },
            };
        }
        const activeRuntimes = runtimes.filter(runtime => runtime.runtimeState === "active");
        const owners = activeRuntimes
            .map(runtime => runtime.pluginRuntime.createPluginDeletionOwner(target));
        const retired = runtimes.filter(runtime => runtime.runtimeState !== "active");
        return {
            bindings: runtimes.map(runtime => ({ projectKey: runtime.projectRoot, runtime: runtime.pluginRuntime,
                pluginGeneration: runtime.pluginRuntime.generation })),
            drain: async () => {
                // Invoke all original owners before yielding, even when one refuses.
                const results = await Promise.allSettled([
                    ...owners.map(owner => owner.drain()),
                    ...retired.map(runtime => this.trackRuntimeDispose(runtime)),
                    coverage.drain(),
                    realpath(target.pluginPath).then(path => {
                        if (path !== target.pluginPath)
                            throw new Error("Deletion target is not its canonical owner path.");
                    }),
                ]);
                const failures = results.filter((result) => result.status === "rejected");
                if (failures.length)
                    throw new AggregateError(failures.map(result => result.reason), "Deletion drain is unconfirmed.");
            },
            finish: async (outcome) => {
                if (outcome === "deleted") {
                    const present = await lstat(target.pluginPath).then(() => true, error => {
                        if (error?.code === "ENOENT")
                            return false;
                        throw error;
                    });
                    if (present)
                        throw new Error("Plugin source still exists.");
                }
                else {
                    if (!(await lstat(target.pluginPath)).isDirectory())
                        throw new Error("Cancelled plugin source is unavailable.");
                }
                await coverage.reconcile(outcome);
                await Promise.all(owners.map((owner, index) => {
                    const authority = this.options.pluginContributionAuthority;
                    const runtime = activeRuntimes[index];
                    return outcome === "cancelled" && authority && target.operationId
                        ? authority.reconstructCancelled({ owner: runtime.resourcesBundle, runtime: runtime.pluginRuntime,
                            target: target.pluginPath, operationId: target.operationId }, () => owner.finish(outcome))
                        : owner.finish(outcome);
                }));
                // Cancelled contributions have already been disposed. Recreate via a fresh runtime.
                for (const runtime of runtimes) {
                    if (this.runtimes.get(runtime.projectRoot) === runtime)
                        this.runtimes.delete(runtime.projectRoot);
                    this.retireRuntime(runtime);
                }
                await Promise.all(runtimes.map(runtime => this.trackRuntimeDispose(runtime)));
                await coverage.release();
                this.pluginDeletionFences.delete(target.pluginPath);
            },
        };
    }
    async performReload(projectKey) {
        this.assertActive();
        const current = [...this.runtimes.entries()];
        const projectRoots = projectKey === undefined ? current.map(([root]) => root) : [resolve(projectKey)];
        const staged = new Map();
        let disposePartialBuild;
        try {
            for (const projectRoot of projectRoots) {
                staged.set(projectRoot, this.buildRuntime(projectRoot, {
                    onFailure: (dispose) => { disposePartialBuild = dispose; },
                }));
            }
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.performReload:496", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            const cleanupResults = await Promise.allSettled([
                ...(disposePartialBuild ? [disposePartialBuild()] : []),
                ...[...staged.values()].map(async (runtime) => {
                    runtime.runtimeState = "retired";
                    await this.disposeRuntime(runtime);
                }),
            ]).then((results) => { for (const result of results)
                if (result.status === "rejected")
                    logCaughtError("cli/ProjectRuntimeRegistry.ts.settle:501", result.reason); return results; });
            const cleanupFailures = cleanupResults
                .filter((result) => result.status === "rejected")
                .map((result) => result.reason);
            if (cleanupFailures.length > 0) {
                throw new AggregateError([error, ...cleanupFailures], "Failed to stage and clean up project runtime reload.");
            }
            throw error;
        }
        for (const [projectRoot, runtime] of staged) {
            this.runtimes.set(projectRoot, runtime);
            this.observeRuntime(runtime, "publish", "confirmed");
        }
        for (const [projectRoot, runtime] of current) {
            if (staged.has(projectRoot))
                this.retireRuntime(runtime);
        }
        return [...staged].map(([projectKey, runtime]) => ({ projectKey, generationId: runtime.generationId }));
    }
    setSessionCwd(sessionKey, cwd) {
        if (!this._sessionOverrides)
            return;
        const existing = this._sessionOverrides.get(sessionKey);
        this._sessionOverrides.set(sessionKey, { ...existing, cwd });
    }
    /** @deprecated Use createPersistentSessionStorageAsync for awaited validation rollback. */
    createPersistentSessionStorage(projectRoot, sessionId, now = this.options.now) {
        const runtime = this.resolve(projectRoot);
        return createGatewayNativeSessionStorage({
            ...runtime.projectStorage,
            sessionId,
            now,
        }, this.options.nativeSessionStorage);
    }
    createPersistentSessionStorageAsync(projectRoot, sessionId, now = this.options.now) {
        const runtime = this.resolve(projectRoot);
        return createGatewayNativeSessionStorageAsync({
            ...runtime.projectStorage,
            sessionId,
            now,
        }, this.options.nativeSessionStorage);
    }
    async listRecoveredUserDialogsForSdk(projectRoot, sessionKey) {
        if (this.isEphemeralSession(sessionKey))
            return [];
        const dialogs = await this.loadRecoveredUserDialogs(projectRoot, sessionKey);
        return dialogs.map((dialog) => structuredClone(dialog));
    }
    async acknowledgeRecoveredUserDialogForSdk(projectRoot, sessionKey, requestId) {
        if (this.isEphemeralSession(sessionKey))
            return false;
        const key = this.recoveredUserDialogKey(projectRoot, sessionKey);
        const dialogs = await this.loadRecoveredUserDialogs(projectRoot, sessionKey);
        const index = dialogs.findIndex((dialog) => dialog.request.requestId === requestId);
        if (index < 0)
            return false;
        const storage = await this.createPersistentSessionStorageAsync(projectRoot, sessionKey);
        await this.withTemporaryStorage(storage, async () => {
            createGatewayUserDialogJournal(storage)?.remove(requestId);
        });
        await this.options.userDialogStore?.remove(this.userDialogStoreKey(projectRoot, sessionKey), requestId);
        dialogs.splice(index, 1);
        if (dialogs.length === 0)
            this.recoveredUserDialogs.delete(key);
        return true;
    }
    async listHostedUserDialogsForSdk(projectRoot, sessionKey) {
        if (this.isEphemeralSession(sessionKey))
            return [];
        const store = this.options.userDialogStore;
        if (!hasLiveUserDialogStore(store))
            return [];
        const dialogs = await store.listLive(this.userDialogStoreKey(projectRoot, sessionKey));
        return dialogs.map((dialog) => structuredClone(dialog.request));
    }
    async claimHostedUserDialogForSdk(projectRoot, input) {
        const store = this.options.userDialogStore;
        if (this.isEphemeralSession(input.sessionKey) || !hasLiveUserDialogStore(store)) {
            return { claimed: false, reason: "not_pending" };
        }
        return store.claimLive(this.userDialogStoreKey(projectRoot, input.sessionKey), {
            requestId: input.requestId,
            ttlMs: input.ttlMs ?? 30_000,
            ...(input.leaseId ? { leaseId: input.leaseId } : {}),
        });
    }
    async releaseHostedUserDialogForSdk(projectRoot, input) {
        const store = this.options.userDialogStore;
        if (this.isEphemeralSession(input.sessionKey) || !hasLiveUserDialogStore(store))
            return false;
        return store.releaseLive(this.userDialogStoreKey(projectRoot, input.sessionKey), {
            requestId: input.requestId,
            leaseId: input.leaseId,
        });
    }
    async submitHostedUserDialogAnswerForSdk(projectRoot, input) {
        const store = this.options.userDialogStore;
        if (this.isEphemeralSession(input.sessionKey) || !hasLiveUserDialogStore(store))
            return false;
        const key = this.userDialogStoreKey(projectRoot, input.sessionKey);
        const dialog = (await store.listLive(key))
            .find((candidate) => candidate.request.requestId === input.requestId);
        if (!dialog)
            return false;
        if ((input.wait !== undefined && !isDeepStrictEqual(input.wait, dialog.request.wait))
            || (dialog.request.wait && (dialog.request.wait.scope.sessionId !== input.sessionKey
                || (dialog.request.wait.scope.projectKey !== undefined
                    && (projectRoot !== dialog.request.wait.scope.projectKey
                        || (input.projectKey !== undefined && input.projectKey !== dialog.request.wait.scope.projectKey)))))) {
            throw new DialogGatewayError("USER_DIALOG_IDENTITY_MISMATCH", "Hosted dialog owner scope or generation does not match.");
        }
        if (input.result.behavior === "answered" && !acceptsRecoveredUserDialogAnswer(dialog.request, input.result.value)) {
            throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", `answered ${dialog.request.dialogKind} dialog result does not match the pending dialog contract.`);
        }
        return store.submitLiveAnswer(key, {
            requestId: input.requestId,
            ...(input.leaseId ? { leaseId: input.leaseId } : {}),
            result: structuredClone(input.result),
        });
    }
    async recoverUserDialogForSdk(projectRoot, input) {
        return Boolean(await this.recoverUserDialogReceiptForSdk(projectRoot, input));
    }
    async recoverUserDialogReceiptForSdk(projectRoot, input) {
        this.assertActive();
        if (this.isEphemeralSession(input.sessionKey))
            return false;
        input = structuredClone(input);
        const sessionRecoveryKey = this.recoveredUserDialogKey(projectRoot, input.sessionKey);
        const recoveryKey = `${sessionRecoveryKey}\u0000${input.requestId}`;
        const inFlight = this.recoveringUserDialogs.get(recoveryKey);
        if (inFlight) {
            if (!isDeepStrictEqual(inFlight.input, input)) {
                throw new DialogGatewayError("USER_DIALOG_RESPONSE_CONFLICT", "A different answer is already being accepted for this dialog.");
            }
            return inFlight.promise;
        }
        const previous = this.recoveredUserDialogWriteQueues.get(sessionRecoveryKey) ?? Promise.resolve();
        const recovery = previous
            .catch((caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.recoverUserDialogForSdk.recovery:633", caughtError, "warn", () => ({ sessionId: input?.sessionKey, requestId: input?.requestId })); return undefined; })
            .then(() => this.writeRecoveredUserDialogAnswer(projectRoot, input));
        const queueTail = recovery.then(() => undefined, (caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.recoverUserDialogForSdk.queueTail:639", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, requestId: input?.requestId })); return undefined; });
        this.recoveredUserDialogWriteQueues.set(sessionRecoveryKey, queueTail);
        void queueTail.finally(() => {
            if (this.recoveredUserDialogWriteQueues.get(sessionRecoveryKey) === queueTail) {
                this.recoveredUserDialogWriteQueues.delete(sessionRecoveryKey);
            }
        });
        recovery.finally(() => this.recoveringUserDialogs.delete(recoveryKey)).catch((caughtError) => { logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.recoverUserDialogForSdk:643", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey, requestId: input?.requestId })); return undefined; });
        this.recoveringUserDialogs.set(recoveryKey, { input, promise: recovery });
        return recovery;
    }
    async writeRecoveredUserDialogAnswer(projectRoot, input) {
        const cacheKey = this.recoveredUserDialogKey(projectRoot, input.sessionKey);
        const dialogs = await this.loadRecoveredUserDialogs(projectRoot, input.sessionKey);
        const index = dialogs.findIndex((dialog) => dialog.request.requestId === input.requestId);
        const storage = await this.createPersistentSessionStorageAsync(projectRoot, input.sessionKey);
        try {
            const transcript = await readAgentProjectSessionTranscript(storage, {
                replacementRecovery: typeof storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
            });
            const operationId = `gateway:dialog-recovery:${input.requestId}`;
            const found = transcript.entries.filter(entry => entry.runtimeCommit?.operationId === operationId);
            const saved = found[0]?.runtimeCommit?.input;
            if (saved && (saved.sessionId !== input.sessionKey || saved.requestId !== input.requestId
                || saved.request?.requestId !== input.requestId || !isDeepStrictEqual(saved.result, input.result))) {
                throw new DialogGatewayError("USER_DIALOG_RESPONSE_CONFLICT", "The dialog already has a different confirmed answer.");
            }
            const purpose = recoveredUserDialogPurpose(input.requestId);
            const legacy = transcript.entries.some((entry) => ((entry.type === "durable_message" || entry.type === "tool_result_message")
                && entry.message.metadata?.purpose === purpose && entry.runtimeCommit?.operationId !== operationId));
            if (legacy)
                throw new DialogGatewayError("USER_DIALOG_RECOVERY_UNCONFIRMED", "Legacy recovery context has no answer confirmation receipt.");
            const request = dialogs[index]?.request ?? saved?.request;
            if (!request)
                return false;
            if ((input.wait !== undefined && !isDeepStrictEqual(input.wait, request.wait))
                || (request.wait && (request.wait.scope.sessionId !== input.sessionKey
                    || (request.wait.scope.projectKey !== undefined
                        && (projectRoot !== request.wait.scope.projectKey
                            || (input.projectKey !== undefined && input.projectKey !== request.wait.scope.projectKey)))))) {
                throw new DialogGatewayError("USER_DIALOG_IDENTITY_MISMATCH", "Recovered dialog owner scope or generation does not match.");
            }
            if (saved && !isDeepStrictEqual(saved.request, request)) {
                throw new DialogGatewayError("USER_DIALOG_RESPONSE_CONFLICT", "The recovered dialog contract changed.");
            }
            if (input.result.behavior === "answered" && !acceptsRecoveredUserDialogAnswer(request, input.result.value)) {
                throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", `answered ${request.dialogKind} dialog result does not match the recovered dialog contract.`);
            }
            const savedTerminal = found.find(entry => entry.type === "turn_result");
            const timestamp = savedTerminal?.type === "turn_result" ? savedTerminal.result.startedAt
                : found[0]?.createdAt ?? this.options.now().toISOString();
            const turnId = operationId;
            const message = {
                role: "user",
                content: [{
                        type: "text",
                        text: formatRecoveredUserDialogAnswer(request, input.result),
                    }],
                metadata: {
                    synthetic: true,
                    purpose,
                    toolCallId: request.toolCallId,
                },
            };
            const result = {
                type: "aborted",
                sessionId: input.sessionKey,
                turnId,
                stopReason: "aborted_tools",
                usage: {},
                permissionDenials: [],
                turns: 0,
                startedAt: timestamp,
                completedAt: timestamp,
            };
            const commitInput = { sessionId: input.sessionKey, requestId: input.requestId, request, result: input.result };
            const expectedEntries = [{ type: "durable_message", message }, { type: "turn_result", result }];
            const descriptor = { sessionId: input.sessionKey, turnId, expectedEntries };
            let receipt;
            if (found.length === expectedEntries.length) {
                receipt = confirmTranscriptCommitEntries(operationId, commitInput, descriptor, found);
            }
            else {
                await storage.restore();
                receipt = await commitTranscript(storage.transcript, operationId, commitInput, async (recovery) => {
                    for (const event of expectedEntries.slice(recovery.nextEntryIndex)) {
                        await storage.transcript.recordSessionEvent(input.sessionKey, turnId, event);
                    }
                }, descriptor);
            }
            createGatewayUserDialogJournal(storage)?.remove(input.requestId);
            await this.options.userDialogStore?.remove(this.userDialogStoreKey(projectRoot, input.sessionKey), input.requestId);
            if (index >= 0)
                dialogs.splice(index, 1);
            if (dialogs.length === 0)
                this.recoveredUserDialogs.delete(cacheKey);
            const wait = request.wait;
            return { delivered: true, recovered: true, reason: "gateway_restarted", ...(wait ? {
                    confirmation: { id: receipt.receiptId, waitId: wait.id,
                        ...(wait.operationId ? { operationId: wait.operationId } : {}), generation: wait.generation,
                        level: "durable-context", accepted: true, handoff: "unavailable", consumption: "unavailable" },
                } : {}) };
        }
        finally {
            await storage.dispose();
        }
    }
    async clearRecoveredUserDialogsForSdk(projectRoot, sessionKey) {
        this.recoveredUserDialogs.delete(this.recoveredUserDialogKey(projectRoot, sessionKey));
        if (this.isEphemeralSession(sessionKey))
            return;
        const storage = await this.createPersistentSessionStorageAsync(projectRoot, sessionKey);
        await this.withTemporaryStorage(storage, async () => {
            createGatewayUserDialogJournal(storage)?.clear();
        });
        await this.options.userDialogStore?.clear?.(this.userDialogStoreKey(projectRoot, sessionKey));
    }
    async loadRecoveredUserDialogs(projectRoot, sessionKey) {
        const key = this.recoveredUserDialogKey(projectRoot, sessionKey);
        const cached = this.recoveredUserDialogs.get(key);
        const storage = await this.createPersistentSessionStorageAsync(projectRoot, sessionKey);
        const journalRecovered = await this.withTemporaryStorage(storage, async () => createGatewayUserDialogJournal(storage)?.recover() ?? []);
        const stored = this.options.userDialogStore
            ? await this.options.userDialogStore.list(this.userDialogStoreKey(projectRoot, sessionKey))
            : [];
        const fromStore = stored.map((dialog) => ({
            type: "user_dialog_terminated",
            request: structuredClone(dialog.request),
            reason: "gateway_restarted",
            terminatedAt: dialog.createdAt,
            recovery: "next_turn_context",
        }));
        const recoveredByRequestId = new Map();
        for (const dialog of [...journalRecovered, ...fromStore]) {
            recoveredByRequestId.set(dialog.request.requestId, dialog);
        }
        const recovered = [...recoveredByRequestId.values()];
        if (recovered.length === 0) {
            this.recoveredUserDialogs.delete(key);
            return recovered;
        }
        const terminatedAt = new Map(cached?.map((dialog) => [dialog.request.requestId, dialog.terminatedAt]));
        for (const dialog of recovered) {
            const prior = terminatedAt.get(dialog.request.requestId);
            if (prior)
                dialog.terminatedAt = prior;
        }
        this.recoveredUserDialogs.set(key, recovered);
        return recovered;
    }
    async withTemporaryStorage(storage, operation) {
        let failure;
        try {
            return await operation();
        }
        catch (error) {
            failure = { error };
            throw error;
        }
        finally {
            try {
                await storage.dispose();
            }
            catch (error) {
                if (failure)
                    throw new AggregateError([failure.error, error], "Temporary native storage operation and release failed.", { cause: failure.error });
                throw error;
            }
        }
    }
    recoveredUserDialogKey(projectRoot, sessionKey) {
        return `${projectRoot}\u0000${sessionKey}`;
    }
    userDialogStoreKey(projectRoot, sessionKey) {
        return Object.freeze({ projectRoot, pilotHome: this.options.pilotHome, sessionId: sessionKey });
    }
    clearSdkSessionState(sessionKey) {
        this.sdkSessionConfigs.delete(sessionKey);
        this.sdkSessionPlugins.delete(sessionKey);
        this.sdkSessionMcpServers.delete(sessionKey);
        this.sdkMcpPermissionOverrides.delete(sessionKey);
        this.sdkMcpPermissionRules.delete(sessionKey);
        this.sdkThinkingOverrides.delete(sessionKey);
        this.sdkSessionProjects.delete(sessionKey);
        this.sdkConfigChangeHandlers.delete(sessionKey);
        this.sessionHookHandlers.delete(sessionKey);
    }
    registerSdkConfigChangeHandler(sessionKey, handler) {
        const registration = { handler };
        this.sdkConfigChangeHandlers.set(sessionKey, registration);
        return () => {
            if (this.sdkConfigChangeHandlers.get(sessionKey) === registration) {
                this.sdkConfigChangeHandlers.delete(sessionKey);
            }
        };
    }
    registerSessionHookHandler(sessionKey, handler) {
        const registration = { handler };
        this.sessionHookHandlers.set(sessionKey, registration);
        return () => {
            if (this.sessionHookHandlers.get(sessionKey) === registration) {
                this.sessionHookHandlers.delete(sessionKey);
            }
        };
    }
    dispatchSessionHook(sessionKey, event, payload) {
        this.sessionHookHandlers.get(sessionKey)?.handler(event, payload);
    }
    dispatchSdkConfigChange(payload) {
        for (const registration of this.sdkConfigChangeHandlers.values()) {
            registration.handler(payload);
        }
    }
    assertSdkModelAllowed(sessionKey, model, projectKey) {
        const projectRoot = projectKey
            ?? this.sdkSessionProjects.get(sessionKey)
            ?? this.options.fallbackProjectRoot;
        const runtime = this.resolve(projectRoot);
        const resolvedModel = model ?? (() => {
            const requested = this.resolveSdkSessionConfig(sessionKey, runtime)?.settings?.agent?.model;
            return requested
                ? resolveSdkConfiguredModel(runtime.snapshot, requested, "agentModel")
                : runtime.snapshot.config.agent.model;
        })();
        this.assertOrganizationModelAllowed(runtime.projectRoot, resolvedModel);
        assertSdkManagedModelAllowed(this.sdkSessionConfigs.get(sessionKey)?.managedModels, resolvedModel);
    }
    assertOrganizationModelAllowed(projectRoot, model) {
        if (!isOrganizationModelAllowed(this.options.organizationPolicy, model.provider, model.model)) {
            throw new DialogGatewayError("GATEWAY_ORGANIZATION_MODEL_DENIED", `Gateway organization policy denies model ${model.provider}/${model.model}.`);
        }
        const provider = this.resolve(projectRoot).snapshot.config.model.providers[model.provider];
        const rejection = organizationProviderPolicyRejection(this.options.organizationPolicy, model.provider, provider);
        if (rejection)
            throw new DialogGatewayError(rejection.code, rejection.message);
    }
    isEphemeralSession(sessionKey) {
        return this.sdkSessionConfigs.get(sessionKey)?.persistSession === false;
    }
    async deleteEphemeralSession(sessionKey) {
        if (!this.ephemeralSessions.has(sessionKey))
            return false;
        await this.disposeEphemeralSession(sessionKey);
        return true;
    }
    async getOrCreateEphemeralStorage(sessionKey, now) {
        const existing = this.ephemeralSessions.get(sessionKey);
        if (existing)
            return existing.storage;
        const root = await mkdtemp(joinPath(tmpdir(), "pilotdeck-sdk-ephemeral-"));
        const storage = createAgentProjectSessionStorage({
            projectRoot: root,
            pilotHome: root,
            sessionId: sessionKey,
            now,
        });
        this.ephemeralSessions.set(sessionKey, { root, storage });
        return storage;
    }
    async disposeEphemeralSession(sessionKey) {
        const record = this.ephemeralSessions.get(sessionKey);
        if (!record)
            return;
        this.ephemeralSessions.delete(sessionKey);
        try {
            await record.storage.dispose();
        }
        finally {
            await rm(record.root, { recursive: true, force: true });
            this.clearSdkSessionState(sessionKey);
        }
    }
    setSessionThinkingForSdk(sessionKey, thinking) {
        if (thinking === undefined)
            this.sdkThinkingOverrides.delete(sessionKey);
        else
            this.sdkThinkingOverrides.set(sessionKey, structuredClone(thinking));
    }
    async applyFlagSettingsForSdk(input) {
        const applied = [];
        const cleared = [];
        if (Object.prototype.hasOwnProperty.call(input.settings, "effortLevel")) {
            const effort = input.settings.effortLevel;
            if (effort === null) {
                this.sdkThinkingOverrides.delete(input.sessionKey);
                cleared.push("effortLevel");
            }
            else {
                this.sdkThinkingOverrides.set(input.sessionKey, {
                    enabled: true,
                    mode: effort,
                });
                applied.push("effortLevel");
            }
        }
        if (Object.prototype.hasOwnProperty.call(input.settings, "permissions")) {
            const permissions = input.settings.permissions;
            const defaultMode = permissions === null
                ? null
                : permissions.defaultMode;
            if (defaultMode === null || defaultMode === undefined) {
                const existing = this._sessionOverrides?.get(input.sessionKey);
                if (existing?.permissionMode !== undefined && this._sessionOverrides) {
                    const { permissionMode: _removed, ...rest } = existing;
                    this._sessionOverrides.set(input.sessionKey, rest);
                }
                cleared.push("permissions.defaultMode");
            }
            else {
                const existing = this._sessionOverrides?.get(input.sessionKey) ?? {};
                this._sessionOverrides?.set(input.sessionKey, {
                    ...existing,
                    permissionMode: defaultMode,
                });
                applied.push("permissions.defaultMode");
            }
        }
        return { applied, cleared };
    }
    async setSdkSessionConfig(sessionKey, config, projectKey, signal) {
        if (this.sdkSessionMcpServers.get(sessionKey)?.preparation) {
            throw new DialogGatewayError("SESSION_BUSY", "Strict session preparation is in progress.");
        }
        signal?.throwIfAborted();
        const next = structuredClone(config);
        validateSdkManagedPermissions(next.managedPermissions);
        validateSdkSelectorPolicy(next.managedTools, "tools");
        validateSdkSelectorPolicy(next.managedModels, "models");
        try {
            validatePilotSdkSettingSources(next.settingSources);
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.setSdkSessionConfig:958", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
            throw mapPilotSdkSettingsError(error);
        }
        assertOrganizationSettingSourcesAllowed(this.options.organizationPolicy, next.settingSources);
        const previous = this.sdkSessionConfigs.get(sessionKey);
        const runtime = this.resolve(projectKey);
        const resolvedSettings = this.resolveSdkSettings(runtime, next);
        for (const [requested, field] of [
            [resolvedSettings?.agent?.model, "agentModel"],
            [resolvedSettings?.agent?.fallbackModel, "fallbackModel"],
            [resolvedSettings?.agent?.subagents?.default, "subagentModel"],
        ]) {
            if (requested === undefined || requested === null)
                continue;
            const resolvedModel = resolveSdkConfiguredModel(runtime.snapshot, requested, field);
            this.assertOrganizationModelAllowed(runtime.projectRoot, resolvedModel);
            assertSdkManagedModelAllowed(next.managedModels, resolvedModel);
        }
        const hasHostDefaults = hasOrganizationSdkSessionDefaults(this.options.organizationPolicy);
        if (JSON.stringify(previous) === JSON.stringify(next) && !(hasHostDefaults && previous === undefined)) {
            return { changed: false };
        }
        await runtime.pluginRuntime.refresh();
        signal?.throwIfAborted();
        const loading = resolveSdkSessionPlugins(next.plugins, runtime, pluginPath => {
            if (this.pluginDeletionFences.size)
                throw new Error("SDK plugin loading is fenced by deletion.");
            this.options.pluginContributionAuthority?.claimDirectory(pluginPath);
        }, plugin => this.ownedSdkPlugins.add(plugin));
        this.sdkPluginLoads.add(loading);
        let sessionPlugins;
        try {
            sessionPlugins = await loading;
        }
        finally {
            this.sdkPluginLoads.delete(loading);
        }
        if (this.pluginDeletionFences.size || this.disposed)
            throw new Error("SDK publication was fenced while loading.");
        const extensionView = runtime.pluginRuntime.createView(sessionPlugins);
        if (Array.isArray(next.skills)) {
            next.skills = resolveSdkSessionSkills(next.skills, extensionView.getAllSkills());
        }
        resolveSdkSubagentScopes(next.agents, next.skills, extensionView.getAllSkills(), this.sdkSessionMcpServers.get(sessionKey)?.servers, runtime.snapshot, next.managedModels);
        if (next.settings?.agent?.model) {
            const resolvedModel = resolveSdkConfiguredModel(runtime.snapshot, next.settings.agent.model, "model");
            this.assertOrganizationModelAllowed(runtime.projectRoot, resolvedModel);
            assertSdkManagedModelAllowed(next.managedModels, resolvedModel);
        }
        if (next.fallbackModel) {
            const resolvedFallback = resolveSdkConfiguredModel(runtime.snapshot, next.fallbackModel, "fallbackModel");
            this.assertOrganizationModelAllowed(runtime.projectRoot, resolvedFallback);
            assertSdkManagedModelAllowed(next.managedModels, resolvedFallback);
        }
        signal?.throwIfAborted();
        if (this.sdkSessionMcpServers.get(sessionKey)?.preparation) {
            throw new DialogGatewayError("SESSION_BUSY", "Strict session MCP configuration is fixed.");
        }
        this.sdkSessionConfigs.set(sessionKey, next);
        if (sessionPlugins.length > 0)
            this.sdkSessionPlugins.set(sessionKey, sessionPlugins);
        else
            this.sdkSessionPlugins.delete(sessionKey);
        this.sdkSessionProjects.set(sessionKey, runtime.projectRoot);
        return { changed: true };
    }
    resolveSdkSessionConfig(sessionKey, runtime) {
        const stored = this.sdkSessionConfigs.get(sessionKey);
        if (!stored)
            return undefined;
        const settings = this.resolveSdkSettings(runtime, stored);
        return {
            ...structuredClone(stored),
            ...(settings ? { settings } : { settings: undefined }),
        };
    }
    async drainSdkPlugins() {
        await Promise.allSettled([...this.sdkPluginLoads]);
        const disposals = [...this.ownedSdkPlugins].map(plugin => {
            let disposal = this.sdkPluginDisposals.get(plugin);
            if (!disposal) {
                disposal = Promise.resolve().then(() => plugin.dispose?.()).then(() => undefined);
                this.sdkPluginDisposals.set(plugin, disposal);
            }
            return disposal;
        });
        const results = await Promise.allSettled(disposals);
        const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
        if (failures.length)
            throw new AggregateError(failures, "Original SDK plugin cleanup is unconfirmed.");
        this.sdkSessionPlugins.clear();
        this.ownedSdkPlugins.clear();
    }
    resolveSdkSettings(runtime, config) {
        try {
            return resolvePilotSdkSessionSettings({
                projectRoot: runtime.projectRoot,
                env: this.options.env,
                hostDefaults: this.options.organizationPolicy?.settings?.sessionDefaults,
                hostManagedSettings: this.options.organizationPolicy?.settings?.managedSessionSettings,
                hostSettingSources: this.options.organizationPolicy?.settings?.sessionDefaultSources,
                settings: config.settings,
                settingSources: config.settingSources,
                hostEnforcedSettings: this.options.organizationPolicy?.settings?.enforcedSessionSettings,
            });
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.resolveSdkSettings:1040", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            throw mapPilotSdkSettingsError(error);
        }
    }
    async outputStylesListForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        await runtime.pluginRuntime.refresh();
        const styles = runtime.pluginRuntime.createView(input.sessionKey ? this.sdkSessionPlugins.get(input.sessionKey) ?? [] : []).listOutputStyles().map((style) => ({
            name: style.name,
            ...(style.description ? { description: style.description } : {}),
            ...(style.plugin ? { plugin: style.plugin } : {}),
            ...(style.source ? { source: style.source } : {}),
        }));
        const selected = input.sessionKey ? this.sdkSessionConfigs.get(input.sessionKey)?.outputStyle : undefined;
        return { styles, ...(selected ? { selected } : {}) };
    }
    async setOutputStyleForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        await runtime.pluginRuntime.refresh();
        if (input.name !== null && !runtime.pluginRuntime.createView(this.sdkSessionPlugins.get(input.sessionKey) ?? []).getOutputStyle(input.name)) {
            throw new DialogGatewayError("OUTPUT_STYLE_NOT_FOUND", `Unknown output style: ${input.name}`);
        }
        const previous = this.sdkSessionConfigs.get(input.sessionKey) ?? {};
        const next = { ...previous, ...(input.name === null ? {} : { outputStyle: input.name }) };
        if (input.name === null)
            delete next.outputStyle;
        this.sdkSessionConfigs.set(input.sessionKey, next);
        this.sdkSessionProjects.set(input.sessionKey, runtime.projectRoot);
        await this.gateway?.closeSession({ sessionKey: input.sessionKey, reason: "sdk_output_style_changed" });
        return { applied: true, ...(input.name !== null ? { selected: input.name } : {}) };
    }
    async reloadOutputStylesForSdk(input = {}) {
        const runtime = this.resolve(input.projectKey);
        const result = await runtime.pluginRuntime.reloadOutputStyles();
        for (const [sessionKey, projectRoot] of this.sdkSessionProjects) {
            if (input.projectKey && projectRoot !== runtime.projectRoot)
                continue;
            if (this.sdkSessionConfigs.has(sessionKey)) {
                await this.gateway?.closeSession({ sessionKey, reason: "sdk_output_styles_reloaded" });
            }
        }
        return { reloaded: true, changed: result.changed };
    }
    async rewindFilesForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        const storage = await this.createPersistentSessionStorageAsync(runtime.projectRoot, input.sessionKey, this.options.now);
        try {
            const transcript = await readAgentProjectSessionTranscript(storage, {
                replacementRecovery: typeof storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
            });
            const snapshots = transcript.entries
                .filter((entry) => entry.type === "file_snapshot_recorded")
                .map((entry) => ({
                messageId: entry.messageId,
                trackedFileBackups: entry.trackedFileBackups,
                expectedFileStates: entry.expectedFileStates,
                timestamp: entry.snapshotTimestamp,
            }));
            if (snapshots.length === 0) {
                return { canRewind: false, error: "No persisted file checkpoint is available for this session." };
            }
            const history = new FileHistoryStore({
                backupDir: storage.fileHistoryDir,
                backupStorage: storage.fileHistoryBackupStorage,
                now: this.options.now,
            });
            history.replayFromTranscript(snapshots);
            const conflicts = await history.getConflictPaths(input.userMessageId);
            if (conflicts.length > 0) {
                return {
                    canRewind: false,
                    conflicts,
                    error: `Files changed outside PilotDeck since checkpoint: ${conflicts.join(", ")}`,
                };
            }
            const stats = await history.getDiffStats(input.userMessageId);
            if (input.dryRun) {
                return { canRewind: true, insertions: stats.insertions, deletions: stats.deletions };
            }
            const result = await history.rewind(input.userMessageId);
            return result.conflicts.length > 0
                ? {
                    canRewind: false,
                    conflicts: result.conflicts,
                    error: `Files changed outside PilotDeck since checkpoint: ${result.conflicts.join(", ")}`,
                }
                : {
                    canRewind: true,
                    filesChanged: result.filesChanged,
                    insertions: stats.insertions,
                    deletions: stats.deletions,
                    ...(result.missing.length > 0 ? { missing: result.missing } : {}),
                };
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.rewindFilesForSdk:1147", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
            return { canRewind: false, error: error instanceof Error ? error.message : String(error) };
        }
        finally {
            await storage.dispose();
        }
    }
    async setMcpServersForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        await runtime.pluginRuntime.refresh();
        const reserved = new Set();
        for (const plugin of runtime.pluginRuntime.snapshot()) {
            for (const name of Object.keys(plugin.mcpServers ?? {}))
                reserved.add(name);
        }
        for (const plugin of this.sdkSessionPlugins.get(input.sessionKey) ?? []) {
            for (const name of Object.keys(plugin.mcpServers ?? {}))
                reserved.add(name);
        }
        const existing = this.sdkSessionMcpServers.get(input.sessionKey);
        if (existing?.preparation || [...(existing?.servers.values() ?? [])].some(server => server.source === "acp")) {
            throw new DialogGatewayError("SESSION_BUSY", "ACP session MCP configuration is fixed.");
        }
        const current = existing?.servers ?? new Map();
        const next = new Map();
        const errors = [];
        for (const [name, config] of Object.entries(input.servers ?? {})) {
            if (reserved.has(name)) {
                errors.push({ name, error: "This MCP server name is owned by project configuration or a plugin." });
                continue;
            }
            const parsed = parsePluginMcpServers({ [name]: toPluginMcpConfig(config) });
            if (parsed.servers.length !== 1 || parsed.diagnostics.length > 0) {
                errors.push({ name, error: parsed.diagnostics[0]?.message ?? "Invalid MCP server configuration." });
                continue;
            }
            next.set(name, { config: structuredClone(config), enabled: current.get(name)?.enabled ?? true });
        }
        if (errors.length > 0)
            return { added: [], removed: [], errors };
        const added = [...next.entries()]
            .filter(([name, value]) => JSON.stringify(current.get(name)) !== JSON.stringify(value))
            .map(([name]) => name);
        const removed = [...current.keys()].filter((name) => !next.has(name));
        if (next.size > 0)
            this.sdkSessionMcpServers.set(input.sessionKey, { servers: next });
        else
            this.sdkSessionMcpServers.delete(input.sessionKey);
        this.sdkSessionProjects.set(input.sessionKey, runtime.projectRoot);
        await this.gateway?.closeSession({ sessionKey: input.sessionKey, reason: "sdk_mcp_servers_changed" });
        return { added, removed, errors: [] };
    }
    async loadAcpSession(input, prepare) {
        if (this.acpLoadRequirements.has(input.sessionKey))
            throw new DialogGatewayError("SESSION_BUSY", "Session is already loading.");
        const runtime = this.resolve(input.projectKey);
        const scope = { sessionId: input.sessionKey, projectRoot: runtime.projectRoot, workspaceCwd: input.workspaceCwd };
        const storage = await this.createPersistentSessionStorageAsync(runtime.projectRoot, input.sessionKey);
        let loaded;
        try {
            loaded = await validateAgentProjectSessionLoad(storage, scope);
        }
        finally {
            await storage.dispose?.();
        }
        if (!loaded.canContinue)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Saved session has unresolved work and cannot continue.");
        // Retire old permission grants and MCP handles before rebuilding the current connection's bindings.
        await this.gateway?.closeSession({ sessionKey: input.sessionKey, reason: "acp_session_load" });
        this.clearSdkSessionState(input.sessionKey);
        this.acpLoadRequirements.set(input.sessionKey, scope);
        try {
            return { ...await this.prepareAcpSession(input, prepare), messages: loaded.messages };
        }
        finally {
            this.acpLoadRequirements.delete(input.sessionKey);
        }
    }
    isAcpSessionLoading(sessionKey) { return this.acpLoadRequirements.has(sessionKey) || this.a2aServerPreparations.has(sessionKey); }
    async prepareA2AServerSession(input, prepare) {
        if (!this.gateway)
            throw new Error("Gateway is unavailable");
        if (this.a2aServerPreparations.has(input.sessionKey))
            throw new Error("A2A session is already preparing");
        this.a2aServerPreparations.add(input.sessionKey);
        try {
            await this.serverFactTails.get(input.sessionKey);
            this.gateway.assertSessionCanPrepare(input.sessionKey);
            await this.setSdkSessionConfig(input.sessionKey, { skills: [...input.skills] }, input.projectKey);
            return await prepare();
        }
        catch (cause) {
            const cleanup = await Promise.allSettled([this.gateway.closeSession({ sessionKey: input.sessionKey, reason: "a2a_prepare_failed" })]);
            this.clearSdkSessionState(input.sessionKey);
            if (cleanup[0].status === "rejected")
                throw new AggregateError([cause, cleanup[0].reason], "A2A preparation cleanup failed");
            throw cause;
        }
        finally {
            this.a2aServerPreparations.delete(input.sessionKey);
        }
    }
    async readA2AServerTask(scope, historyLength) {
        await this.serverFactTails.get(scope.sessionId);
        const active = this.serverFactWriters.get(scope.sessionId);
        if (active) {
            await active.tail;
            const loaded = await active.storage.persistence.load();
            if (loaded.diagnostics.some(item => item.severity === "error"))
                throw new Error("Server task history is corrupt");
            return readServerTask(loaded.entries, scope, historyLength);
        }
        const storage = await this.createPersistentSessionStorageAsync(scope.projectKey, scope.sessionId);
        try {
            const loaded = await storage.persistence.load();
            if (loaded.diagnostics.some(item => item.severity === "error"))
                throw new Error("Server task history is corrupt");
            return readServerTask(loaded.entries, scope, historyLength);
        }
        finally {
            await storage.dispose();
        }
    }
    admitA2AServerTask(input) {
        return this.writeA2AServerFact(input.binding, storage => admitServerTask(storage, input));
    }
    appendA2AServerTaskEvent(fact) {
        return this.writeA2AServerFact(fact.binding, storage => appendServerTaskEvent(storage, fact));
    }
    suspendA2AServerTask(input) {
        return this.writeA2AServerFact(input.binding, storage => publishServerTaskWait(storage, input));
    }
    consumeA2AServerTask(input) {
        return this.writeA2AServerFact(input.binding, storage => consumeServerTaskWait(storage, input));
    }
    releaseA2AServerTaskWait(input) {
        return this.writeA2AServerFact(input.binding, storage => releaseServerTaskWait(storage, input));
    }
    writeA2AServerFact(binding, write) {
        const sessionKey = binding.sessionId;
        if (this.disposed)
            return Promise.reject(new Error("Registry is disposed"));
        if (this.a2aServerPreparations.has(sessionKey))
            return Promise.reject(new Error("Server task is preparing"));
        const result = (this.serverFactTails.get(sessionKey) ?? Promise.resolve()).then(async () => {
            const entry = this.serverFactWriters.get(sessionKey);
            if (entry) {
                if (!entry.active())
                    throw new Error("Original server task writer is retiring");
                const writing = entry.tail.then(() => write(entry.storage));
                entry.tail = writing;
                return writing;
            }
            const storage = await this.createPersistentSessionStorageAsync(binding.projectKey, sessionKey);
            try {
                const fresh = await initializeAgentProjectSessionScope(storage, { sessionId: sessionKey, projectRoot: binding.projectKey, workspaceCwd: binding.projectKey });
                if (fresh) {
                    const admission = await this.options.sessionAdmission?.(this.resolve(binding.projectKey));
                    if (admission)
                        await storage.transcript.recordSessionMetadata(sessionKey, "host-admission", "hostAdapter" in admission ? { pilotDeckAdmission: admission } : { staffDeckAdmission: admission });
                }
                return await write(storage);
            }
            finally {
                await storage.dispose();
            }
        });
        const settled = result.then(() => { }, () => { });
        this.serverFactTails.set(sessionKey, settled);
        void settled.then(() => { if (this.serverFactTails.get(sessionKey) === settled)
            this.serverFactTails.delete(sessionKey); });
        return result;
    }
    async prepareAcpSession(input, prepare) {
        const gateway = this.gateway;
        if (!gateway)
            throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Local session preparation is unavailable.");
        const assertNew = () => {
            gateway.assertSessionCanPrepare(input.sessionKey);
            if (this.sdkSessionMcpServers.has(input.sessionKey) || this.sdkSessionProjects.has(input.sessionKey)
                || this.sdkSessionConfigs.has(input.sessionKey) || this.sdkSessionPlugins.has(input.sessionKey)) {
                throw new DialogGatewayError("SESSION_BUSY", "Session configuration already exists.");
            }
        };
        assertNew();
        const runtime = this.resolve(input.projectKey);
        await runtime.pluginRuntime.refresh();
        assertNew();
        const names = new Map();
        const servers = new Map();
        const reserved = new Set();
        for (const name of Object.keys(loadMcpServerConfig(runtime.projectRoot, this.options.pilotHome).servers))
            reserved.add(name);
        for (const plugin of runtime.pluginRuntime.snapshot()) {
            for (const name of Object.keys(plugin.mcpServers ?? {}))
                reserved.add(name);
        }
        for (const [name, config] of Object.entries(input.servers)) {
            if (!name.trim() || config.type !== "stdio" || !config.command?.trim()) {
                throw new DialogGatewayError("INVALID_MCP_SERVER", "ACP preparation requires named stdio servers.");
            }
            const serverId = `acp_${Buffer.from(input.sessionKey).toString("hex")}_${Buffer.from(name).toString("hex")}`;
            if (reserved.has(serverId))
                throw new DialogGatewayError("INVALID_MCP_SERVER", "MCP namespace conflicts with a host server.");
            const parsed = parsePluginMcpServers({ [serverId]: { ...toPluginMcpConfig(config), perSession: true } });
            if (parsed.servers.length !== 1 || parsed.diagnostics.length !== 0) {
                throw new DialogGatewayError("INVALID_MCP_SERVER", "Invalid ACP MCP configuration.");
            }
            names.set(serverId, name);
            servers.set(serverId, { config: structuredClone(config), enabled: true, source: "acp" });
        }
        let report;
        let permissionPrompt = { available: false };
        const entry = { servers, preparation: {
                serverIds: [...names.keys()], onReady: discovered => { report = structuredClone(discovered); },
                onPermissionReady: value => { permissionPrompt = { available: value.available === true }; },
            } };
        const previousOverride = this._sessionOverrides?.get(input.sessionKey);
        this.sdkSessionMcpServers.set(input.sessionKey, entry);
        this.sdkSessionProjects.set(input.sessionKey, runtime.projectRoot);
        try {
            const prepared = await prepare();
            if (prepared.sessionKey !== input.sessionKey || !report || report.length !== names.size
                || report.some(server => !names.has(server.serverId))) {
                throw new Error("Strict MCP session preparation was not confirmed.");
            }
            return { sessionKey: input.sessionKey, permissionPrompt: { ...permissionPrompt }, servers: report.map(server => ({
                    name: names.get(server.serverId), serverId: server.serverId, toolNames: [...server.toolNames],
                })) };
        }
        catch (error) {
            logCaughtError("cli.acpSession.prepare", error, "warn", { sessionId: input.sessionKey });
            try {
                await gateway.closeSession({ sessionKey: input.sessionKey, reason: "acp_preparation_failed" });
            }
            catch (cleanupError) {
                logCaughtError("cli.acpSession.rollback", cleanupError, "warn", { sessionId: input.sessionKey });
                throw Object.assign(new AggregateError([error, cleanupError], "ACP session rollback could not be confirmed.", { cause: error }), {
                    code: "result_unknown", sessionCleanupAttempted: input.sessionKey,
                });
            }
            finally {
                if (this.sdkSessionMcpServers.get(input.sessionKey) === entry) {
                    this.sdkSessionMcpServers.delete(input.sessionKey);
                    this.sdkSessionProjects.delete(input.sessionKey);
                }
                if (previousOverride)
                    this._sessionOverrides?.set(input.sessionKey, previousOverride);
                else
                    this._sessionOverrides?.delete(input.sessionKey);
            }
            throw Object.assign(new Error("ACP preparation failed; allocated session was closed.", { cause: error }), {
                code: error?.code ?? "ACP_PREPARATION_FAILED",
                sessionCleanupConfirmed: input.sessionKey,
            });
        }
    }
    async setMcpPermissionModeOverrideForSdk(input) {
        if (!input.sessionKey?.trim())
            throw new DialogGatewayError("INVALID_SESSION_KEY", "sessionKey is required.");
        if (!input.serverName?.trim())
            throw new DialogGatewayError("INVALID_MCP_SERVER", "serverName is required.");
        if (input.mode !== null && input.mode !== "default" && input.mode !== "auto") {
            throw new DialogGatewayError("INVALID_MCP_PERMISSION_MODE", `Unsupported MCP permission mode: ${input.mode}`);
        }
        if (input.mode === null) {
            const session = this.sdkMcpPermissionOverrides.get(input.sessionKey);
            session?.delete(input.serverName);
            if (session?.size === 0)
                this.sdkMcpPermissionOverrides.delete(input.sessionKey);
        }
        else {
            const session = this.sdkMcpPermissionOverrides.get(input.sessionKey) ?? new Map();
            session.set(input.serverName, input.mode);
            this.sdkMcpPermissionOverrides.set(input.sessionKey, session);
        }
        this.permissionRuleSets.updateAskRules(input.sessionKey, (rules) => this.syncSdkMcpPermissionRules(input.sessionKey, rules));
        return input.mode === "auto"
            ? { warning: "PilotDeck does not expose Claude's MCP safety classifier; auto uses conservative ask semantics for this server." }
            : {};
    }
    syncSdkMcpPermissionRules(sessionKey, askRules) {
        const generated = this.sdkMcpPermissionRules.get(sessionKey) ?? new Map();
        const active = this.sdkMcpPermissionOverrides.get(sessionKey) ?? new Map();
        for (const [serverName, rule] of generated) {
            if (active.has(serverName))
                continue;
            const index = askRules.indexOf(rule);
            if (index >= 0)
                askRules.splice(index, 1);
            generated.delete(serverName);
        }
        for (const serverName of active.keys()) {
            let rule = generated.get(serverName);
            if (!rule) {
                rule = {
                    source: "session",
                    behavior: "ask",
                    toolName: `mcp__${normalizeMcpPermissionSegment(serverName)}__*`,
                    force: true,
                };
                generated.set(serverName, rule);
            }
            if (!askRules.includes(rule))
                askRules.push(rule);
        }
        if (generated.size > 0)
            this.sdkMcpPermissionRules.set(sessionKey, generated);
        else
            this.sdkMcpPermissionRules.delete(sessionKey);
    }
    async toggleMcpServerForSdk(input) {
        const server = this.sdkSessionMcpServers.get(input.sessionKey)?.servers.get(input.serverName);
        if (server?.source === "acp")
            throw new DialogGatewayError("SESSION_BUSY", "ACP session MCP configuration is fixed.");
        if (!server)
            throw new DialogGatewayError("MCP_SERVER_NOT_FOUND", `SDK-owned MCP server ${input.serverName} is not configured for session ${input.sessionKey}.`);
        server.enabled = input.enabled;
        await this.gateway?.closeSession({ sessionKey: input.sessionKey, reason: "sdk_mcp_server_toggled" });
    }
    async reconnectMcpServerForSdk(input) {
        const server = this.sdkSessionMcpServers.get(input.sessionKey)?.servers.get(input.serverName);
        if (server?.source === "acp")
            throw new DialogGatewayError("SESSION_BUSY", "ACP session MCP configuration is fixed.");
        if (!server)
            throw new DialogGatewayError("MCP_SERVER_NOT_FOUND", `SDK-owned MCP server ${input.serverName} is not configured for session ${input.sessionKey}.`);
        if (!server.enabled)
            throw new DialogGatewayError("MCP_SERVER_DISABLED", `SDK-owned MCP server ${input.serverName} is disabled; enable it before reconnecting.`);
        await this.gateway?.closeSession({ sessionKey: input.sessionKey, reason: "sdk_mcp_server_reconnect" });
    }
    async mcpServerStatusForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        await runtime.pluginRuntime.refresh();
        const servers = new Map();
        if (input.sessionKey) {
            for (const plugin of this.sdkSessionPlugins.get(input.sessionKey) ?? []) {
                for (const name of Object.keys(plugin.mcpServers ?? {}))
                    servers.set(name, { name, status: "configured" });
            }
            for (const [name, configured] of this.sdkSessionMcpServers.get(input.sessionKey)?.servers ?? []) {
                servers.set(name, { name, status: configured.enabled ? "configured" : "disabled" });
            }
        }
        return { servers: [...servers.values()] };
    }
    usageSnapshotForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        const session = input.sessionKey ? runtime.router.stats.sessionSnapshot?.(input.sessionKey) : undefined;
        if (input.sessionKey && !session) {
            return { scope: "session", sessionId: input.sessionKey, availability: "unavailable" };
        }
        const aggregate = session?.aggregate ?? runtime.router.stats.snapshot();
        const requests = session?.requestLog.map((record) => ({
            ...(record.turnId ? { turnId: record.turnId } : {}),
            provider: record.provider,
            model: record.model,
            ...(record.role ? { role: record.role } : {}),
            usage: { ...record.usage },
            ...(record.usageSource !== undefined ? { usageSource: record.usageSource } : {}),
            ...(record.cost ? { cost: { ...record.cost } } : {}),
            ...(record.costSource ? { costSource: record.costSource } : {}),
            startedAt: record.startedAt,
            endedAt: record.endedAt,
        }));
        return {
            scope: session ? "session" : "project",
            ...(session ? { sessionId: session.sessionId } : {}),
            availability: "available",
            aggregate: {
                totalRequests: aggregate.totalRequests,
                totalInputTokens: aggregate.totalInputTokens,
                totalOutputTokens: aggregate.totalOutputTokens,
                totalCost: aggregate.totalCost,
                totalBaselineCost: aggregate.totalBaselineCost,
                totalSavedCost: aggregate.totalSavedCost,
                perScenario: { ...aggregate.perScenario },
                perModel: { ...aggregate.perModel },
                perProvider: { ...aggregate.perProvider },
                perTier: { ...aggregate.perTier },
                perRole: { ...aggregate.perRole },
                costSources: { ...(aggregate.costSources ?? {}) },
                ...sdkAccountingCompleteness(aggregate),
            },
            ...(requests ? { requests } : {}),
        };
    }
    modelUsageSnapshotForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        const session = input.sessionKey ? runtime.router.stats.sessionSnapshot?.(input.sessionKey) : undefined;
        if ((input.sessionKey && !session) || !runtime.router.stats.modelUsageSnapshot) {
            return {
                scope: input.sessionKey ? "session" : "project",
                ...(input.sessionKey ? { sessionId: input.sessionKey } : {}),
                availability: "unavailable",
                models: [],
            };
        }
        return {
            scope: session ? "session" : "project",
            ...(session ? { sessionId: session.sessionId } : {}),
            availability: "available",
            models: runtime.router.stats.modelUsageSnapshot(input.sessionKey).map((usage) => ({
                provider: usage.provider,
                model: usage.model,
                totalRequests: usage.totalRequests,
                inputTokens: usage.inputTokens,
                outputTokens: usage.outputTokens,
                cacheReadTokens: usage.cacheReadTokens,
                cacheWriteTokens: usage.cacheWriteTokens,
                totalTokens: usage.totalTokens,
                totalCost: usage.totalCost,
                costSources: { ...(usage.costSources ?? {}) },
                ...sdkAccountingCompleteness(usage),
                roles: Object.fromEntries(Object.entries(usage.roles).map(([role, totals]) => [role, {
                        ...totals,
                        costSources: { ...(totals.costSources ?? {}) },
                        ...sdkAccountingCompleteness(totals),
                    }])),
            })),
        };
    }
    resolve(projectKey) {
        this.assertActive();
        if (this.pluginDeletionFences.size)
            throw new Error("Project admission is fenced by plugin deletion.");
        const projectRoot = resolve(projectKey ?? this.options.fallbackProjectRoot);
        this.recoverNativeSessionStorage(projectRoot);
        this.options.onProjectActivated?.(projectRoot);
        const cached = this.runtimes.get(projectRoot);
        if (cached)
            return cached;
        const runtime = this.buildRuntime(projectRoot);
        this.runtimes.set(projectRoot, runtime);
        this.observeRuntime(runtime, "publish", "confirmed");
        return runtime;
    }
    async resolveForSession(projectKey) {
        const projectRoot = resolve(projectKey ?? this.options.fallbackProjectRoot);
        try {
            return this.resolve(projectKey);
        }
        catch (error) {
            await this.failedBuildRollbacks.get(projectRoot);
            throw error;
        }
    }
    recoverNativeSessionStorage(projectRoot) {
        if (!this.options.nativeSessionStorage)
            return;
        const chatDir = resolveGatewayNativeProjectChatDir({
            projectRoot,
            pilotHome: this.options.pilotHome,
        }, this.options.nativeSessionStorage);
        if (this.recoveredNativeStorageChatDirs.has(chatDir))
            return;
        this.recoveredNativeStorageChatDirs.add(chatDir);
        const recovery = recoverPendingLastTurnReplacements(this.options.pilotHome, { chatDirs: [chatDir] });
        for (const failure of recovery.failures) {
            console.warn(`[pilotdeck] Could not recover replacement transaction for ${failure.transcriptPath}: ${failure.message}`);
        }
    }
    async disposePublishedRuntimes(runtimes) {
        for (const runtime of runtimes) {
            if (runtime.runtimeState === "active")
                runtime.runtimeState = "retired";
            runtime.memoryMaintenanceAbort.abort();
            runtime.publicModelAbort.abort();
            if (runtime.runtimeState === "disposed")
                continue;
            try {
                await this.trackRuntimeDispose(runtime);
            }
            catch (error) {
                logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.disposePublishedRuntimes:1385", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            }
        }
        while (this.runtimeDisposals.size > 0) {
            await Promise.allSettled([...this.runtimeDisposals]).then((results) => { for (const result of results)
                if (result.status === "rejected")
                    logCaughtError("cli/ProjectRuntimeRegistry.ts.settle:1398", result.reason); });
        }
        const failures = [...this.failedRuntimeDisposals.values()];
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Failed to dispose project runtime generations.");
        }
    }
    assertActive() {
        if (this.disposed)
            throw new Error("Project runtime registry is disposed.");
    }
    buildRuntime(projectRoot, options = {}) {
        if (this.pluginDeletionFences.size)
            throw new Error("Project runtime creation is fenced by plugin deletion.");
        const authority = this.options.pluginContributionAuthority;
        if (!authority)
            throw Object.assign(new Error("Project plugin loading requires an enrolled contribution authority."), { code: "result_unknown" });
        authority?.claimDirectory(resolve(this.options.pilotHome, "plugins"), true);
        authority?.claimDirectory(resolve(projectRoot, ".pilotdeck", "plugins"), true);
        const builtinPlugins = this.options.builtinPlugins ?? loadBuiltinPlugins();
        for (const plugin of builtinPlugins)
            authority?.claimDirectory(plugin.path);
        if (this.failedBuildRollbacks.has(projectRoot)) {
            throw new Error(`Project runtime rollback has not completed successfully: ${projectRoot}.`);
        }
        if (!Number.isSafeInteger(this.nextA2AGeneration) || this.nextA2AGeneration >= Number.MAX_SAFE_INTEGER)
            throw new Error("Project runtime generation exhausted");
        const generation = ++this.nextA2AGeneration;
        const generationId = randomUUID();
        const bundle = new ProjectRuntimeResourcesBundle({
            pluginContributionAuthority: authority,
            generationId,
            generation,
            a2aHostSelection: this.options.a2aHostSelection,
            projectRoot,
            pilotHome: this.options.pilotHome,
            builtinSkillsRoot: this.options.builtinSkillsRoot,
            env: this.options.env,
            now: this.options.now,
            telemetry: this.options.telemetry,
            extraTools: this._extraTools,
            subagentIdFactory: this.options.subagentIdFactory,
            builtinPlugins,
            modelFactory: this.options.modelFactory,
            modelInvocationProviderFactory: this.options.modelInvocationProviderFactory,
            executionWorldBundleFactory: this.options.executionWorldBundleFactory,
            sessionExecutionProvider: this.options.sessionExecutionProvider,
            sessionExecutionProviderForProject: this.options.sessionExecutionProviderForProject,
            entityObservationSink: this.options.entityObservationSink,
            entityObservationScopeForProject: this.options.entityObservationScopeForProject,
            sessionExecutionStorageRoot: this.options.sessionExecutionStorageRoot,
            sessionIsolationPolicy: this.options.sessionIsolationPolicy,
            requiredSessionExecutionCapabilities: this.options.requiredSessionExecutionCapabilities,
            mcpRuntimeFactory: this.options.mcpRuntimeFactory,
            contextStorage: this.options.contextStorage,
            memoryProviderFactory: this.options.memoryProviderFactory,
            compactionProviderFactory: this.options.compactionProviderFactory,
            promptCacheCoordinatorFactory: this.options.promptCacheCoordinatorFactory,
            sessionTitleProviderFactory: this.options.sessionTitleProviderFactory,
            lspServiceFactory: this.options.lspServiceFactory,
            routerSessionCustomRouterFactory: this.options.routerSessionCustomRouterFactory,
            routerProviderHealthFactory: this.options.routerProviderHealthFactory,
            ...(this.options.organizationPolicy?.models || this.options.organizationPolicy?.providers
                ? {
                    modelPolicy: {
                        isAllowed: (snapshot, model) => isOrganizationModelAllowed(this.options.organizationPolicy, model.provider, model.model),
                        assertAllowed: (snapshot, model) => {
                            if (!isOrganizationModelAllowed(this.options.organizationPolicy, model.provider, model.model)) {
                                throw new RouterRuntimeError("GATEWAY_ORGANIZATION_MODEL_DENIED", `Gateway organization policy denies model ${model.provider}/${model.model}.`);
                            }
                            const rejection = organizationProviderPolicyRejection(this.options.organizationPolicy, model.provider, snapshot.config.model.providers[model.provider]);
                            if (rejection)
                                throw new RouterRuntimeError(rejection.code, rejection.message);
                        },
                    },
                }
                : {}),
            runtimeProfileOverrides: {
                interactionProfileOverride: this.options.interactionProfile,
                autoElicitation: this.options.autoElicitation,
            },
            createRouterConfig: (snapshot) => ensureRouterConfig(snapshot.config.router, snapshot.config.agent.model),
            createRouterEventBus: () => this.routerEvents.create(),
            routerSessionState: this.sharedSessionState,
            onDiagnostic: (message, error) => {
                // eslint-disable-next-line no-console
                console.warn(`[pilotdeck] ${message} for project ${projectRoot}:`, error instanceof Error ? error.message : error ?? "");
            },
        });
        this.resourceBundles.add(bundle);
        try {
            const resources = bundle.stage();
            const backgroundSubagents = new BackgroundSubagentRuntime({
                entityObservationSink: this.options.entityObservationSink, projectId: projectRoot,
            });
            const memoryMaintenanceAbort = new AbortController();
            const publicModelAbort = new AbortController();
            if (this.stoppingBackground || this.disposed)
                publicModelAbort.abort();
            if (this.stoppingBackground || this.disposed)
                memoryMaintenanceAbort.abort();
            this.backgroundRuntimes.add(backgroundSubagents);
            if (this.stoppingBackground)
                void backgroundSubagents.shutdown();
            const runtime = {
                projectRoot,
                generationId,
                runtimeState: "active",
                sessionLeases: 0,
                memoryMaintenanceAbort,
                memoryMaintenanceSignal: memoryMaintenanceAbort.signal,
                publicModelAbort,
                resourcesBundle: bundle,
                backgroundSubagents,
                projectStorage: {
                    projectRoot,
                    pilotHome: this.options.pilotHome,
                    storageProvider: this.options.storageProvider,
                },
                ...resources,
            };
            if (runtime.memoryMaintenanceRequiresScope) {
                runtime.withIndependentMemoryOperation = (input, run) => this.withIndependentMemoryOperation(runtime, input, run);
            }
            this.observeRuntime(runtime, "stage", "confirmed");
            this.retainedRuntimes.add(runtime);
            return runtime;
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.buildRuntime:1493", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            const dispose = async () => {
                await bundle.dispose();
                this.resourceBundles.delete(bundle);
            };
            if (options.onFailure) {
                options.onFailure(dispose);
            }
            else {
                const rollback = Promise.resolve().then(dispose).catch((cleanupError) => {
                    logCaughtError("cli/ProjectRuntimeRegistry.ProjectRuntimeRegistry.buildRuntime:1498", cleanupError, () => cleanupError instanceof Error && (cleanupError.name === "AbortError" || cleanupError.name === "SidecarAbortError") ? "debug" : "warn", {});
                    throw new AggregateError([error, cleanupError], "Project runtime construction and rollback failed.", { cause: error });
                });
                this.failedBuildRollbacks.set(projectRoot, rollback);
                void rollback.then(() => {
                    if (this.failedBuildRollbacks.get(projectRoot) === rollback)
                        this.failedBuildRollbacks.delete(projectRoot);
                }, () => { });
            }
            throw error;
        }
    }
    async createSession(context) {
        return this.sessionFactory.createSession(context);
    }
    async recreateSession(context, previousSession, releasePrevious) {
        return this.sessionFactory.recreateSession(context, previousSession, releasePrevious);
    }
    async listSessions(input) {
        return this.sessionCatalogConsumer(input);
    }
    async stopBackgroundTaskForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        const task = runtime.backgroundSubagents.get(input.taskId);
        if (task?.kind === "background" && task.sessionId === input.sessionKey) {
            const stopped = await runtime.backgroundSubagents.stopAndWait(input.taskId);
            const status = runtime.backgroundSubagents.get(input.taskId)?.status;
            return { stopped, ...(status === "unknown" ? {} : { status }) };
        }
        const shellTask = runtime.executionWorld.backgroundTasks.get(input.taskId);
        if (!shellTask || shellTask.sessionId !== input.sessionKey) {
            throw new DialogGatewayError("BACKGROUND_TASK_NOT_FOUND", `Background task ${input.taskId} is not owned by session ${input.sessionKey}.`);
        }
        await runtime.executionWorld.backgroundTasks.stop(input.taskId);
        const status = runtime.executionWorld.backgroundTasks.get(input.taskId)?.status;
        return { stopped: true, ...(status === "unknown" ? {} : { status }) };
    }
    async backgroundTasksForSdk(input) {
        const runtime = this.resolve(input.projectKey);
        const subagentTasks = runtime.backgroundSubagents.list({
            sessionId: input.sessionKey,
            kind: "background",
            status: ["pending", "running"],
        });
        if (input.taskId && subagentTasks.some((task) => task.taskId === input.taskId)) {
            return { backgrounded: true, taskIds: [input.taskId] };
        }
        if (!input.taskId && subagentTasks.length > 0) {
            return { backgrounded: true, taskIds: subagentTasks.map((task) => task.taskId) };
        }
        const running = runtime.executionWorld.backgroundTasks.list({ status: "running" })
            .filter((task) => task.sessionId === input.sessionKey);
        if (input.taskId && !running.some((task) => task.taskId === input.taskId)) {
            return { backgrounded: false, reason: "task_not_found" };
        }
        return running.length > 0
            ? { backgrounded: false, reason: "no_foreground_tasks" }
            : { backgrounded: false, reason: input.taskId ? "task_not_found" : "no_foreground_tasks" };
    }
}
function ensureRouterConfig(router, defaultSelection) {
    const defaultRef = { id: defaultSelection.id, provider: defaultSelection.provider, model: defaultSelection.model };
    if (!isOptionalFeatureEnabled(router))
        return { enabled: false, ...(router?.stats ? { stats: router.stats } : {}) };
    if (router) {
        return {
            enabled: true,
            ...router,
            scenarios: router.scenarios ?? { default: defaultRef },
            fallback: router.fallback ?? { default: [defaultRef] },
            tokenSaver: router.tokenSaver ?? buildDefaultTokenSaver(defaultRef),
            autoOrchestrate: router.autoOrchestrate ?? buildDefaultAutoOrchestrate(),
            stats: { enabled: true, baselineModel: defaultRef, ...(router.stats ?? {}) },
        };
    }
    return {
        enabled: true,
        scenarios: { default: defaultRef },
        fallback: { default: [defaultRef] },
        zeroUsageRetry: { enabled: true, maxAttempts: 2 },
        tokenSaver: buildDefaultTokenSaver(defaultRef),
        autoOrchestrate: buildDefaultAutoOrchestrate(),
        stats: { enabled: true, baselineModel: defaultRef },
    };
}
function buildDefaultTokenSaver(defaultRef) {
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
async function resolveSdkSessionPlugins(requested, runtime, admit, retain) {
    if (!requested || requested.length === 0)
        return [];
    const names = new Set(runtime.pluginRuntime.snapshot().map((plugin) => plugin.name));
    const paths = new Set();
    const plugins = [];
    for (const descriptor of requested) {
        let pluginPath;
        try {
            pluginPath = await realpath(descriptor.path);
        }
        catch (caughtError) {
            logCaughtError("cli/ProjectRuntimeRegistry.resolveSdkSessionPlugins:1630", caughtError, "warn", {});
            throw new DialogGatewayError("SDK_PLUGIN_NOT_FOUND", `Gateway-local SDK plugin path does not exist: ${descriptor.path}`);
        }
        if (paths.has(pluginPath)) {
            throw new DialogGatewayError("SDK_PLUGIN_DUPLICATE_PATH", `Gateway-local SDK plugin path is listed more than once: ${descriptor.path}`);
        }
        paths.add(pluginPath);
        if (!(await stat(pluginPath)).isDirectory()) {
            throw new DialogGatewayError("SDK_PLUGIN_NOT_DIRECTORY", `Gateway-local SDK plugin path is not a directory: ${descriptor.path}`);
        }
        let plugin;
        try {
            admit(pluginPath);
            plugin = await loadPluginFromPath(pluginPath, "project");
            retain(plugin);
        }
        catch (error) {
            logCaughtError("cli/ProjectRuntimeRegistry.resolveSdkSessionPlugins:1646", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            throw new DialogGatewayError("SDK_PLUGIN_LOAD_FAILED", `Could not load SDK plugin ${descriptor.path}: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (names.has(plugin.name)) {
            throw new DialogGatewayError("SDK_PLUGIN_NAME_CONFLICT", `SDK plugin ${plugin.name} conflicts with an already discovered project plugin.`);
        }
        names.add(plugin.name);
        plugins.push(plugin);
    }
    return plugins;
}
function resolveSdkSessionSkills(requested, available) {
    const resolved = [];
    for (const requestedName of requested) {
        const exact = available.filter((skill) => skill.name === requestedName);
        const candidates = exact.length > 0
            ? exact
            : available.filter((skill) => skill.name.endsWith(`:${requestedName}`));
        if (candidates.length === 0) {
            throw new DialogGatewayError("SDK_SKILL_NOT_FOUND", `SDK session skill is not available in this project: ${requestedName}`);
        }
        if (candidates.length > 1) {
            throw new DialogGatewayError("SDK_SKILL_AMBIGUOUS", `SDK session skill is ambiguous; use its fully-qualified name: ${requestedName}`);
        }
        if (!resolved.includes(candidates[0].name))
            resolved.push(candidates[0].name);
    }
    return resolved;
}
function toPluginMcpConfig(config) {
    if (config.type === "stdio") {
        return {
            command: config.command,
            ...(config.args ? { args: [...config.args] } : {}),
            ...(config.env ? { env: { ...config.env } } : {}),
            ...(config.cwd ? { cwd: config.cwd } : {}),
            ...(config.timeout !== undefined ? { callTimeoutMs: config.timeout } : {}),
        };
    }
    return {
        url: config.url,
        transport: config.type,
        ...(config.headers ? { headers: { ...config.headers } } : {}),
        ...(config.timeout !== undefined ? { callTimeoutMs: config.timeout } : {}),
    };
}
function resolveSdkConfiguredModel(snapshot, requested, field) {
    const candidates = Object.entries(snapshot.config.model.providers).flatMap(([provider, config]) => Object.entries(config.models).map(([model, definition]) => ({
        provider,
        model,
        id: definition.id,
    }))).filter((candidate) => requested === candidate.id
        || requested === `${candidate.provider}/${candidate.model}`
        || requested === candidate.model);
    if (candidates.length !== 1 || !candidates[0]) {
        const errorByField = {
            model: "INVALID_SDK_MODEL",
            agentModel: "INVALID_SDK_AGENT_MODEL",
            fallbackModel: "INVALID_SDK_FALLBACK_MODEL",
            subagentModel: "INVALID_SDK_SUBAGENT_MODEL",
        };
        const labelByField = {
            model: "model",
            agentModel: "settings.agent.model",
            fallbackModel: "fallbackModel",
            subagentModel: "settings.agent.subagents.default",
        };
        throw new DialogGatewayError(errorByField[field], `${labelByField[field]} is not uniquely resolvable from the Gateway catalog: ${requested}`);
    }
    return { provider: candidates[0].provider, model: candidates[0].model };
}
function assertSdkManagedModelAllowed(policy, model) {
    if (!policy)
        return;
    const matches = (selector) => selector === "*"
        || selector === `${model.provider}/*`
        || selector === `${model.provider}/${model.model}`;
    if (!policy.deny.some(matches) && (policy.allow.length === 0 || policy.allow.some(matches)))
        return;
    throw new DialogGatewayError("SDK_MANAGED_MODEL_DENIED", `SDK managedSettings.models denies model ${model.provider}/${model.model}.`);
}
function validateSdkManagedPermissions(value) {
    if (!value)
        return;
    for (const [label, entries] of [["deny", value.deny], ["ask", value.ask]]) {
        if (!Array.isArray(entries) || entries.some((entry) => typeof entry !== "string" || !entry.trim())) {
            throw new DialogGatewayError("INVALID_SDK_MANAGED_SETTINGS", `managedPermissions.${label} must contain non-empty strings.`);
        }
    }
    if (value.defaultMode !== undefined && value.defaultMode !== "plan") {
        throw new DialogGatewayError("UNSUPPORTED_SDK_MANAGED_SETTINGS", "managedPermissions.defaultMode may only force plan mode.");
    }
    if (value.canPrompt !== undefined && value.canPrompt !== false) {
        throw new DialogGatewayError("UNSUPPORTED_SDK_MANAGED_SETTINGS", "managedPermissions.canPrompt may only disable prompts.");
    }
}
function validateSdkSelectorPolicy(value, kind) {
    if (!value)
        return;
    const valid = kind === "tools"
        ? (selector) => selector === "*" || /^[A-Za-z0-9][A-Za-z0-9_.:-]*\*?$/.test(selector)
        : (selector) => selector === "*" || /^[^/\s]+\/(?:[^/\s]+|\*)$/.test(selector);
    for (const [label, entries] of [["allow", value.allow], ["deny", value.deny]]) {
        if (!Array.isArray(entries) || entries.some((entry) => typeof entry !== "string" || !valid(entry.trim()))) {
            throw new DialogGatewayError("INVALID_SDK_MANAGED_SETTINGS", `managed${kind === "tools" ? "Tools" : "Models"}.${label} contains an invalid selector.`);
        }
        if (new Set(entries.map((entry) => entry.trim())).size !== entries.length) {
            throw new DialogGatewayError("INVALID_SDK_MANAGED_SETTINGS", `managed${kind === "tools" ? "Tools" : "Models"}.${label} cannot contain duplicates.`);
        }
    }
}
function assertOrganizationSettingSourcesAllowed(policy, sources) {
    if (!policy?.settingSources || !sources)
        return;
    const denied = sources.find((source) => policy.settingSources.deny.includes(source)
        || (policy.settingSources.allow.length > 0 && !policy.settingSources.allow.includes(source)));
    if (denied) {
        throw new DialogGatewayError("GATEWAY_ORGANIZATION_SETTING_SOURCE_DENIED", `Gateway organization policy denies the ${denied} SDK settings source.`);
    }
}
function mapPilotSdkSettingsError(error) {
    return error instanceof PilotSdkSessionSettingsError
        ? new DialogGatewayError(error.code, error.message)
        : error;
}
function hasOrganizationSdkSessionDefaults(policy) {
    return policy?.settings?.sessionDefaults !== undefined
        || policy?.settings?.managedSessionSettings !== undefined
        || policy?.settings?.sessionDefaultSources !== undefined
        || policy?.settings?.enforcedSessionSettings !== undefined;
}
function isOrganizationModelAllowed(policy, provider, model) {
    if (!policy?.models)
        return true;
    const matches = (selector) => selector === "*"
        || selector === `${provider}/*`
        || selector === `${provider}/${model}`;
    return !policy.models.deny.some(matches)
        && (policy.models.allow.length === 0 || policy.models.allow.some(matches));
}
function organizationProviderPolicyRejection(policy, providerId, provider) {
    const providers = policy?.providers;
    if (!providers)
        return undefined;
    if (providers.deny.includes(providerId) || (providers.allow.length > 0 && !providers.allow.includes(providerId))) {
        return { code: "GATEWAY_ORGANIZATION_PROVIDER_DENIED", message: `Gateway organization policy denies provider ${providerId}.` };
    }
    let origin;
    try {
        origin = provider?.url ? new URL(provider.url).origin : undefined;
    }
    catch (caughtError) {
        logCaughtError("cli/ProjectRuntimeRegistry.organizationProviderPolicyRejection:1839", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        origin = undefined;
    }
    if (providers.origins.deny.includes(origin ?? "") || (providers.origins.allow.length > 0 && !providers.origins.allow.includes(origin ?? ""))) {
        return { code: "GATEWAY_ORGANIZATION_PROVIDER_ORIGIN_DENIED", message: `Gateway organization policy denies provider origin ${origin ?? "<unknown>"} for ${providerId}.` };
    }
    const credentialSource = provider?.credentialSource;
    if (credentialSource && (providers.credentials.deny.includes(credentialSource)
        || (providers.credentials.allow.length > 0 && !providers.credentials.allow.includes(credentialSource)))) {
        return { code: "GATEWAY_ORGANIZATION_CREDENTIAL_SOURCE_DENIED", message: `Gateway organization policy denies ${credentialSource} credentials for provider ${providerId}.` };
    }
    if (!credentialSource && providers.credentials.allow.length > 0) {
        return { code: "GATEWAY_ORGANIZATION_CREDENTIAL_SOURCE_DENIED", message: `Gateway organization policy requires a known credential source for provider ${providerId}.` };
    }
    return undefined;
}
function normalizeMcpPermissionSegment(value) {
    const normalized = value.replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    return normalized || value;
}
function recoveredUserDialogPurpose(requestId) {
    return `gateway_user_dialog_recovery:${requestId}`;
}
function hasLiveUserDialogStore(store) {
    return Boolean(store?.listLive
        && store.claimLive
        && store.releaseLive
        && store.submitLiveAnswer
        && store.takeLiveAnswer);
}
function acceptsRecoveredUserDialogAnswer(request, value) {
    if (request.dialogKind === "input")
        return typeof value === "string";
    if (request.dialogKind === "select") {
        return typeof value === "string" && request.choices.some((choice) => choice.value === value);
    }
    if (request.dialogKind === "confirm")
        return typeof value === "boolean";
    return Boolean(value && typeof value === "object" && !Array.isArray(value))
        && acceptsFormDialogAnswer(request.schema, value);
}
function formatRecoveredUserDialogAnswer(request, result) {
    const prefix = [
        "[Gateway restart dialog recovery]",
        `The Gateway restarted while waiting for ${request.toolName}.`,
        `Question: ${request.prompt}`,
    ];
    if (result.behavior === "cancelled") {
        return [...prefix, `The user cancelled the dialog${result.reason ? `: ${result.reason}` : "."}`].join("\n");
    }
    if (request.dialogKind === "input") {
        return [...prefix, `The user answered: ${result.value}`].join("\n");
    }
    if (request.dialogKind === "select") {
        return [...prefix, `The user selected: ${result.value}`].join("\n");
    }
    if (request.dialogKind === "confirm") {
        return [...prefix, `The user confirmed: ${result.value === true ? "yes" : "no"}`].join("\n");
    }
    return [...prefix, `The user submitted: ${JSON.stringify(result.value)}`].join("\n");
}
function resolveSdkSubagentScopes(agents, parentSkills, availableSkills, sessionMcpServers, snapshot, managedModels) {
    if (!agents)
        return;
    for (const [agentId, agent] of Object.entries(agents)) {
        if (agent.model) {
            let resolved;
            try {
                resolved = resolveSdkConfiguredModel(snapshot, agent.model, "model");
            }
            catch (caughtError) {
                logCaughtError("cli/ProjectRuntimeRegistry.resolveSdkSubagentScopes:1932", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
                throw new DialogGatewayError("INVALID_SDK_AGENT_MODEL", `Agent ${agentId} model is not uniquely resolvable from the Gateway catalog: ${agent.model}`);
            }
            assertSdkManagedModelAllowed(managedModels, resolved);
            agent.model = `${resolved.provider}/${resolved.model}`;
        }
        if (Array.isArray(agent.skills)) {
            const resolved = resolveSdkSessionSkills(agent.skills, availableSkills);
            if (Array.isArray(parentSkills)) {
                const parent = new Set(parentSkills);
                const escaped = resolved.find((name) => !parent.has(name));
                if (escaped) {
                    throw new DialogGatewayError("SDK_AGENT_SKILL_OUT_OF_SCOPE", `Agent ${agentId} skill is not visible to the parent SDK session: ${escaped}`);
                }
            }
            agent.skills = resolved;
        }
        else if (agent.skills === "all" && Array.isArray(parentSkills)) {
            agent.skills = [...parentSkills];
        }
        else if (agent.skills === undefined && Array.isArray(parentSkills)) {
            agent.skills = [...parentSkills];
        }
        if (agent.mcpServers !== undefined) {
            agent.mcpServers = resolveSdkSubagentMcpServers(agentId, agent.mcpServers, sessionMcpServers);
        }
    }
}
function sdkAccountingCompleteness(source) {
    const { completeness } = source;
    return completeness === undefined ? {} : { completeness: { ...completeness } };
}
function resolveSdkSubagentMcpServers(agentId, specs, sessionMcpServers) {
    const resolved = {};
    const entries = Array.isArray(specs) ? specs : [specs];
    for (const spec of entries) {
        if (typeof spec === "string") {
            const configured = sessionMcpServers?.get(spec);
            if (!configured) {
                throw new DialogGatewayError("SDK_AGENT_MCP_REFERENCE_NOT_FOUND", `Agent ${agentId} references SDK-session MCP server ${spec}, but it is not configured for this session.`);
            }
            if (!configured.enabled) {
                throw new DialogGatewayError("SDK_AGENT_MCP_REFERENCE_DISABLED", `Agent ${agentId} references SDK-session MCP server ${spec}, but it is disabled.`);
            }
            resolved[spec] = structuredClone(configured.config);
            continue;
        }
        for (const [name, config] of Object.entries(spec)) {
            if (resolved[name]) {
                throw new DialogGatewayError("INVALID_MCP_SERVER", `Agent ${agentId} repeats MCP server ${name}.`);
            }
            resolved[name] = structuredClone(config);
        }
    }
    return resolved;
}
