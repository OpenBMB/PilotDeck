import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindDomainGatewayAssembly, combineDomainModuleAssemblySnapshots, domainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { resolve } from "node:path";
import { createProjectSessionReadSideBundle, } from "../../session/index.js";
import { bindNativeAutomationStorageAssembly, readNativeAutomationDependencyAssembly } from './NativeAutomationStorageAssembly.js';
import { DEFAULT_SNAPSHOT_MAX_BYTES } from "../config/parseAlwaysOnConfig.js";
import { createAlwaysOnDiscoveryPlanTool, } from "../tool/AlwaysOnDiscoveryPlanTool.js";
import { createAlwaysOnReportTool, } from "../tool/AlwaysOnReportTool.js";
import { createAlwaysOnWorkspaceTool, } from "../tool/AlwaysOnWorkspaceTool.js";
import { createAlwaysOnChatHistoryTool, } from "../tool/AlwaysOnChatHistoryTool.js";
import { GitWorktreeProvider } from "../workspace/GitWorktreeProvider.js";
import { SnapshotCopyProvider } from "../workspace/SnapshotCopyProvider.js";
import { WorkspaceProviderRegistry } from "../workspace/WorkspaceProviderRegistry.js";
import { AlwaysOnRunContextRegistry } from "./AlwaysOnRunContextRegistry.js";
import { ChannelLeaseRegistry } from "./ChannelLeaseRegistry.js";
import { DiscoveryFire } from "./DiscoveryFire.js";
import { DiscoveryScheduler } from "./DiscoveryScheduler.js";
import { SessionConfigOverrides } from "./SessionConfigOverrides.js";
import { createNativeAlwaysOnProjectStorageProvider, } from "./AlwaysOnProjectStorageProvider.js";
const STDERR_LOGGER = {
    info: (message, data) => { logCaughtError(message, data?.error, data, { expected: true }); },
    warn: (message, data) => { logCaughtError(message, data?.error, data); },
};
/**
 * AlwaysOnRuntime is the lifecycle owner for the entire Always-On module.
 *
 * Wiring sequence (see `02-pilotdeck-always-on-rewrite-plan.md` §1, §5):
 *   1. Construct via `createAlwaysOnRuntime(...)` before the Gateway is built.
 *   2. Pull tools via `runtime.getTools()` and feed them into the per-project
 *      ToolRegistry that the Gateway uses.
 *   3. Pull session overrides via `runtime.getSessionOverrides()` and let
 *      `ProjectRuntimeRegistry` consult them when constructing AgentSessions.
 *   4. Bind the narrow turn facade via `runtime.bindAgentGateway(port)`.
 *   5. Call `runtime.start()` to launch the discovery scheduler.
 *   6. Call `runtime.stop()` during server shutdown.
 *
 * The runtime never reaches into AgentSession internals; it only talks to the
 * Gateway via `submitTurn`/`closeSession` so behavior matches what a normal
 * channel adapter would observe.
 */
export class AlwaysOnRuntime {
    moduleAssembly;
    assemblyDependencies;
    storageAssembly;
    gatewayAssembly;
    config;
    projectKey;
    paths;
    stateStore;
    planStore;
    cycleStore;
    reportStore;
    eventStore;
    runContexts;
    leases;
    sessionOverrides;
    sessionCatalog;
    sessionTranscriptReader;
    workspaceRegistry;
    logger;
    now;
    uuid;
    tools;
    isSessionInFlight;
    onWorktreeCreated;
    onWorktreeRemoved;
    onTurnEvent;
    telemetry;
    entityObservationSink;
    agentGateway;
    fire;
    scheduler;
    stopping = false;
    startPromise;
    stopPromise;
    activeControlRuns = new Map();
    pendingAbortRequests = new Set();
    constructor(options) {
        const provider = options.alwaysOnStorageProvider ?? createNativeAlwaysOnProjectStorageProvider();
        const producers = combineDomainModuleAssemblySnapshots([
            ...(options.moduleAssembly ? [options.moduleAssembly] : []),
            ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
            ...readNativeAutomationDependencyAssembly({ port: 'SessionCatalogPort', value: options.sessionCatalog, methods: ['list'] }),
            ...readNativeAutomationDependencyAssembly({ port: 'SessionTranscriptReaderPort', value: options.sessionTranscriptReader, methods: ['read', 'readUserPromptDigest'] }),
        ]);
        this.assemblyDependencies = [{ port: "AlwaysOnProjectStorageProvider", value: provider, methods: ["create"] },
            { port: "SessionCatalogPort", value: options.sessionCatalog, methods: ["list"] },
            { port: "SessionTranscriptReaderPort", value: options.sessionTranscriptReader, methods: ["read", "readUserPromptDigest"] }];
        this.moduleAssembly = domainModuleAssembly({ moduleId: "AlwaysOnControlPort", implementation: this, scope: { kind: "project", id: resolve(options.projectKey) }, methods: ["applyCycle", "rerunPlan", "abortRun", "start", "stop"],
            dependencies: this.assemblyDependencies,
            state: [{ entity: "always-on", field: "plans/cycles/discovery", kind: "authority", source: "original project storage", revision: "run and cycle identity", persistenceOwner: "AlwaysOnProjectStorageProvider" }], entities: ["always-on.phase"],
            lifecycle: { activate: "bindAgentGateway then start", ready: "provider-supported storage migration before scheduler", stopAccepting: "stopping guard", drain: "startup, scheduler plus activeControlRuns", dispose: "original session overrides and contexts", rollback: "original provider acquisition ownership" } });
        const consumer = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this, this.assemblyDependencies), [producers]);
        this.entityObservationSink = options.entityObservationSink;
        this.config = options.config;
        this.projectKey = resolve(options.projectKey);
        const storage = provider.create({
            pilotHome: options.pilotHome,
            projectKey: this.projectKey,
        });
        this.paths = storage.paths;
        this.logger = options.logger ?? STDERR_LOGGER;
        this.now = options.now ?? (() => new Date());
        this.uuid = options.uuid ?? randomUUID;
        this.isSessionInFlight = options.isSessionInFlight ?? (() => false);
        this.stateStore = storage.stateStore;
        this.planStore = storage.planStore;
        this.cycleStore = storage.cycleStore;
        this.reportStore = storage.reportStore;
        this.eventStore = storage.eventStore;
        const resourceRecords = storage.moduleAssembly?.bindings.filter(binding => [storage.stateStore, storage.planStore,
            storage.cycleStore, storage.reportStore, storage.eventStore].includes(binding.value)).map(binding => binding.record) ?? [];
        const ownRecords = new Set(consumer.bindings.filter(binding => binding.value === this).map(binding => binding.record));
        const retained = new Map(consumer.records.map(record => [record, ownRecords.has(record) && record.moduleId === 'AlwaysOnControlPort'
                ? { ...record, requires: [...record.requires, ...resourceRecords.flatMap(resource => resource.provides.map(port => ({
                            providerId: resource.instanceId, port: port.port, version: port.version, methods: port.methods,
                        })))] } : record]));
        this.storageAssembly = bindNativeAutomationStorageAssembly({ records: [...retained.values()], bindings: consumer.bindings.map(binding => ({
                value: binding.value, record: retained.get(binding.record),
            })) }, [producers, ...(storage.moduleAssembly ? [storage.moduleAssembly] : [])]);
        this.moduleAssembly = this.storageAssembly.records;
        this.runContexts = options.runContexts ?? new AlwaysOnRunContextRegistry();
        this.leases = new ChannelLeaseRegistry(this.now);
        this.sessionOverrides = options.sessionOverrides ?? new SessionConfigOverrides();
        this.sessionCatalog = options.sessionCatalog;
        this.sessionTranscriptReader = options.sessionTranscriptReader;
        this.onWorktreeCreated = options.onWorktreeCreated;
        this.onWorktreeRemoved = options.onWorktreeRemoved;
        this.onTurnEvent = options.onTurnEvent;
        this.telemetry = options.telemetry;
        this.workspaceRegistry = options.workspaceRegistry ?? this.buildDefaultWorkspaceRegistry();
        this.tools = options.skipToolCreation
            ? []
            : [
                createAlwaysOnDiscoveryPlanTool({
                    runContexts: this.runContexts,
                    contract: options.toolContractOptions,
                    now: this.now,
                    uuid: this.uuid,
                }),
                createAlwaysOnReportTool({
                    runContexts: this.runContexts,
                    now: this.now,
                }),
                createAlwaysOnWorkspaceTool({
                    runContexts: this.runContexts,
                }),
                createAlwaysOnChatHistoryTool({
                    runContexts: this.runContexts,
                    sessionCatalog: this.sessionCatalog,
                    sessionTranscriptReader: this.sessionTranscriptReader,
                }),
            ];
    }
    getTools() {
        return [...this.tools];
    }
    getModuleAssemblySnapshot() {
        return combineDomainModuleAssemblySnapshots([this.storageAssembly,
            ...(this.gatewayAssembly ? [this.gatewayAssembly] : [])]);
    }
    getSessionOverrides() {
        return this.sessionOverrides;
    }
    getChannelLeases() {
        return this.leases;
    }
    getRunContexts() {
        return this.runContexts;
    }
    bindAgentGateway(agentGateway, hooks) {
        const records = domainModuleAssembly({ moduleId: "AlwaysOnAgentGatewayBinding", implementation: this, scope: { kind: "project", id: this.projectKey }, methods: ["bindAgentGateway"],
            dependencies: [{ port: "AlwaysOnAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }], state: [], entities: [],
            lifecycle: { activate: "bind once", ready: "gateway methods checked before scheduler", stopAccepting: "runtime.stop", drain: "original control run promises", dispose: "gateway borrowed", rollback: "no assignment before validation" } });
        if (this.agentGateway) {
            throw new Error("AlwaysOnRuntime.bindAgentGateway already called.");
        }
        const gatewayAssembly = bindDomainGatewayAssembly(records, this, { port: "AlwaysOnAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }, hooks?.moduleAssembly);
        combineDomainModuleAssemblySnapshots([this.getModuleAssemblySnapshot(), gatewayAssembly]);
        this.gatewayAssembly = gatewayAssembly;
        this.agentGateway = agentGateway;
        const isSessionInFlight = hooks?.isSessionInFlight ?? this.isSessionInFlight;
        this.fire = new DiscoveryFire({
            entityObservationSink: this.entityObservationSink,
            config: this.config,
            paths: this.paths,
            projectKey: this.projectKey,
            gateway: agentGateway,
            runContexts: this.runContexts,
            workspaceRegistry: this.workspaceRegistry,
            sessionOverrides: this.sessionOverrides,
            stateStore: this.stateStore,
            planStore: this.planStore,
            cycleStore: this.cycleStore,
            reportStore: this.reportStore,
            eventStore: this.eventStore,
            sessionCatalog: this.sessionCatalog,
            sessionTranscriptReader: this.sessionTranscriptReader,
            uuid: this.uuid,
            now: this.now,
            logger: this.logger,
            onTurnEvent: this.onTurnEvent,
            telemetry: this.telemetry,
        });
        this.scheduler = new DiscoveryScheduler({
            config: this.config,
            projectKey: this.projectKey,
            paths: this.paths,
            stateStore: this.stateStore,
            cycleStore: this.cycleStore,
            leases: this.leases,
            fire: this.fire,
            uuid: this.uuid,
            now: this.now,
            logger: this.logger,
            isSessionInFlight,
        });
    }
    /** @deprecated Use bindAgentGateway; the parameter is intentionally only the turn facade. */
    bindGateway(agentGateway, hooks) {
        this.bindAgentGateway(agentGateway, hooks);
    }
    async start() {
        if (this.stopping)
            throw new Error("Always-On runtime is draining.");
        this.getModuleAssemblySnapshot();
        const scheduler = this.scheduler;
        if (!scheduler) {
            throw new Error("AlwaysOnRuntime.start called before bindGateway.");
        }
        if (this.startPromise)
            return this.startPromise;
        const starting = Promise.resolve().then(async () => {
            await this.cycleStore.migrateFromLegacy?.();
            if (this.stopping)
                return;
            await scheduler.start();
            this.logger.info("always-on runtime started", { projectKey: this.projectKey });
        });
        this.startPromise = starting;
        void starting.catch(() => {
            if (this.startPromise === starting)
                this.startPromise = undefined;
        });
        return starting;
    }
    stop() {
        if (this.stopPromise)
            return this.stopPromise;
        this.stopping = true;
        // Settlement handlers remove active entries, so retain cutoff obligations before scheduler drain.
        const admittedControls = [...this.activeControlRuns.values()].map((run) => run.promise);
        const admittedAborts = [...this.pendingAbortRequests];
        this.stopPromise = (async () => {
            const obligations = await Promise.allSettled([
                (async () => {
                    await this.startPromise?.catch((error) => {
                        logCaughtError("AlwaysOnRuntime.stop startup", error, { projectKey: this.projectKey }, { logger: this.logger });
                    });
                })(),
                (async () => { await this.scheduler?.stop(); })(),
                ...admittedControls,
                ...admittedAborts,
            ]);
            const events = await Promise.allSettled([(async () => { await this.fire?.drainEvents(); })()]);
            const errors = [...obligations, ...events].filter((result) => result.status === "rejected").map(result => result.reason);
            if (errors.length)
                throw new AggregateError(errors, "Always-On controls failed to settle.");
            this.scheduler = undefined;
            this.fire = undefined;
            for (const context of this.runContexts.list()) {
                if (context.projectKey === this.projectKey) {
                    this.runContexts.unregister(context.sessionKey);
                }
            }
            for (const phase of ["discovery", "workspace", "execute", "report", "apply"]) {
                this.sessionOverrides.deletePrefix(`always-on/${phase}:project=${this.projectKey}:`);
            }
            this.logger.info("always-on runtime stopped", { projectKey: this.projectKey });
        })();
        return this.stopPromise;
    }
    async rerunPlan(input) {
        const fire = this.fire;
        if (!fire || this.stopping) {
            return { runId: "", error: { code: "not_ready", message: "AlwaysOnRuntime.bindGateway not called" } };
        }
        const runId = this.uuid();
        return this.trackControlRun({
            runId,
            sessionKeys: this.sessionKeysForRerun(runId),
        }, (async () => {
            const startedAt = this.now();
            const result = await fire.rerunPlan({ planId: input.planId, runId, startedAt });
            return { runId: result.runId, error: "error" in result ? result.error : undefined };
        })());
    }
    async applyCycle(input) {
        const command = { projectKey: input.projectKey, projectName: input.projectName, workCycleId: input.workCycleId };
        const fire = this.fire;
        if (!fire || this.stopping) {
            return { sessionKey: "", error: { code: "not_ready", message: "AlwaysOnRuntime.bindGateway not called" } };
        }
        const runId = this.uuid();
        return this.trackControlRun({
            runId,
            sessionKeys: [DiscoveryFire.deriveApplySessionKey(this.projectKey, runId)],
        }, (async () => {
            const cycle = await this.cycleStore.getRecord(command.workCycleId);
            if (!cycle) {
                return { sessionKey: "", error: { code: "cycle_not_found", message: `Work cycle ${command.workCycleId} not found` } };
            }
            if (!cycle.workspace?.cwd)
                return { sessionKey: "", error: {
                        code: "missing_workspace", message: "Cycle has no associated workspace to apply",
                    } };
            const planIndex = await this.planStore.readIndex();
            const cyclePlans = planIndex.plans
                .filter((p) => cycle.planIds.includes(p.id))
                .map((p) => ({ id: p.id, title: p.title }));
            try {
                const result = await fire.runApplyPhase({
                    runId,
                    cycle,
                    plans: cyclePlans,
                    projectName: command.projectName,
                    projectRoot: command.projectKey,
                });
                return { sessionKey: result.sessionKey, error: result.error };
            }
            finally {
                await fire.drainEvents();
            }
        })());
    }
    async abortRun(input) {
        // Capture the admitted command before any validation or asynchronous work.
        // Callers may reuse/mutate their input object while the abort is pending.
        const command = {
            projectKey: input.projectKey,
            sessionKey: input.sessionKey,
            reason: input.reason,
        };
        const gateway = this.agentGateway;
        if (!gateway || !this.fire || this.stopping) {
            return {
                aborted: false,
                sessionKey: command.sessionKey,
                error: { code: "not_ready", message: "AlwaysOnRuntime.bindGateway not called" },
            };
        }
        const context = this.runContexts.get(command.sessionKey);
        const controlRun = [...this.activeControlRuns.values()].find((run) => run.sessionKeys.has(command.sessionKey));
        if (context?.projectKey !== this.projectKey && !controlRun) {
            return {
                aborted: false,
                sessionKey: command.sessionKey,
                error: { code: "session_not_active", message: "No active Always-On run owns this session." },
            };
        }
        const runId = context?.runId ?? controlRun?.runId;
        const phase = context?.kind === "execution" ? "execute" : context?.kind
            ?? (runId && command.sessionKey === DiscoveryFire.deriveApplySessionKey(this.projectKey, runId) ? "apply"
                : runId && command.sessionKey === DiscoveryFire.deriveWorkspaceSessionKey(this.projectKey, runId) ? "workspace"
                    : runId && command.sessionKey === DiscoveryFire.deriveExecutionSessionKey(this.projectKey, runId) ? "execute"
                        : runId && command.sessionKey === DiscoveryFire.deriveReportSessionKey(this.projectKey, runId) ? "report" : undefined);
        const abort = Promise.resolve().then(async () => {
            try {
                await gateway.abortTurn({
                    sessionKey: command.sessionKey,
                    ...(runId && phase ? { runId: `${runId}.${phase}` } : runId ? { runId } : {}),
                    reason: command.reason ?? "always-on/abort_requested",
                });
                return { aborted: true, sessionKey: command.sessionKey, ...(runId ? { runId } : {}) };
            }
            catch (error) {
                logCaughtError("src/always-on/runtime/AlwaysOnRuntime.ts:393 AlwaysOnRuntime.abortRun", error, { runId: runId, sessionKey: command.sessionKey, projectKey: command.projectKey }, { logger: this.logger });
                return {
                    aborted: false,
                    sessionKey: command.sessionKey,
                    ...(runId ? { runId } : {}),
                    error: {
                        code: "abort_failed",
                        message: error instanceof Error ? error.message : String(error),
                    },
                };
            }
        });
        this.pendingAbortRequests.add(abort);
        void abort.then(() => this.pendingAbortRequests.delete(abort), () => this.pendingAbortRequests.delete(abort));
        return abort;
    }
    trackControlRun(input, run) {
        const active = {
            runId: input.runId,
            sessionKeys: new Set(input.sessionKeys),
            promise: run,
        };
        this.activeControlRuns.set(active.runId, active);
        void run.then(() => this.activeControlRuns.delete(active.runId), (caughtError) => { logCaughtError("src/always-on/runtime/AlwaysOnRuntime.ts:418 AlwaysOnRuntime.trackControlRun rejection continuation", caughtError, { runId: input.runId }, { logger: this.logger }); return this.activeControlRuns.delete(active.runId); });
        return run;
    }
    sessionKeysForRerun(runId) {
        return [
            DiscoveryFire.deriveWorkspaceSessionKey(this.projectKey, runId),
            DiscoveryFire.deriveExecutionSessionKey(this.projectKey, runId),
            DiscoveryFire.deriveReportSessionKey(this.projectKey, runId),
        ];
    }
    buildDefaultWorkspaceRegistry() {
        const registry = new WorkspaceProviderRegistry();
        registry.add(new GitWorktreeProvider({
            baseDir: this.paths.worktreesDir,
            onWorktreeCreated: this.onWorktreeCreated,
            onWorktreeRemoved: this.onWorktreeRemoved,
        }));
        registry.add(new SnapshotCopyProvider({
            baseDir: this.paths.snapshotsDir,
            maxBytes: DEFAULT_SNAPSHOT_MAX_BYTES,
        }));
        return registry;
    }
}
export function createAlwaysOnRuntime(options) {
    const readSide = createProjectSessionReadSideBundle(options);
    return new AlwaysOnRuntime({
        ...options,
        sessionCatalog: readSide.catalog,
        sessionTranscriptReader: readSide.transcriptReader,
    });
}
