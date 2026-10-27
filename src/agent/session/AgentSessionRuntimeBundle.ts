import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { InMemoryTranscriptWriter } from "../../session/transcript/InMemoryTranscriptWriter.js";
import { NullContextRuntime } from "../../context/NullContextRuntime.js";
import type { AgentTranscriptWriter } from "../../session/transcript/TranscriptWriter.js";
import { InMemorySessionEventStore } from "../../session/events/InMemorySessionEventStore.js";
import { createDefaultSessionProjectionRegistry } from "../../session/projection/BuiltinSessionProjections.js";
import { SessionProjectionDriver } from "../../session/projection/SessionProjectionDriver.js";
import {
  createAgentProjectSessionStorage,
  type AgentProjectSessionStorage,
  type AgentProjectSessionStorageOptions,
} from "../../session/storage/ProjectSessionStorage.js";
import type { SessionMetadataValue } from "../../session/transcript/TranscriptEntry.js";
import type { AgentTranscriptEntry } from "../../session/transcript/TranscriptEntry.js";
import { AgentRuntimeScope } from "../scope/AgentRuntimeScope.js";
import type { AgentRuntimeConfig } from "../runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../runtime/AgentRuntimeDependencies.js";
import type { AgentSessionState } from "../protocol/state.js";
import { createAgentEventBuffer } from "../protocol/events.js";
import { createDurableModelInvokerPort } from "../modules/llm/durableModelInvokerPort.js";
import { createRouterModelInvokerPort } from "../modules/llm/routerModelInvokerAdapter.js";
import { createDurableToolPort } from "../modules/capability/durableToolPort.js";
import { createToolSchedulerPort } from "../modules/capability/toolSchedulerAdapter.js";
import {
  createDurableContextRuntime,
  unwrapDurableContextRuntime,
} from "../modules/context/durableContextRuntime.js";
import { createDurableElicitationChannel } from "../modules/interaction/durableElicitationChannel.js";
import {
  createDurablePermissionAuditRecorder,
  unwrapDurablePermissionAuditRecorder,
} from "../modules/permission/durablePermissionAudit.js";
import { AgentSessionEventRecorder } from "./AgentSessionEventRecorder.js";
import {
  AgentSessionScopeBundle,
  type AgentSessionScopeBundleDependencies,
} from "./AgentSessionScopeBundle.js";
import { createOneShotSubagentPort } from "../sub/OneShotSubagentPort.js";
import { createAgentTurnContextPort, createLifecycleDispatchPort } from "../runtime/createSidecarAgentTurnCapabilities.js";
import { createHostModelServices } from "../modules/llm/hostModelServices.js";
import type { AgentLoopRuntimeFactory } from "../runtime/AgentLoopRuntimeFactory.js";
import { SessionAgentLoopOperationLedger } from "../modules/transport/sessionOperationLedger.js";
import {
  createSidecarModuleComposition,
  type SidecarModuleComposition,
  type SidecarTransportContext,
} from "../modules/transport/sidecarHostModulePorts.js";
import { composeToolPorts, createRuntimeModulePorts } from "../../composition/runtimePorts.js";
import { readSelectedPortAssembly } from "../../composition/portAssembly.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";
import { createSessionCompactionModelBinding } from "./SessionCompactionModelBinding.js";
import { createSessionMemoryModelBinding } from "./SessionMemoryModelBinding.js";
import { createAuxiliaryAccountingConsumer } from "../modules/llm/auxiliaryInvocationAccounting.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import type { ModelInvocationSettlementPort } from "../../model/protocol/accounting.js";
import { createSessionJudgeAccountingBinding } from "./SessionJudgeAccountingBinding.js";
import { createSessionAuxiliaryModelOwner } from "./SessionAuxiliaryModelOwner.js";
import { readSessionModuleAssemblySnapshot, sessionModuleAssemblySnapshot, type SessionModuleAssemblySnapshot } from "../../session/storage/SessionModuleAssembly.js";

/**
 * Inputs used to compose the host resources consumed by one AgentSession.
 *
 * This is deliberately an application/runtime composition boundary, not an
 * AgentLoop dependency bag. Callers may inject a scope, storage, ports, or
 * providers they already own; host defaults are created only when absent.
 */
export type AgentSessionRuntimeBundleOptions = {
  entityObservation?: RuntimeObservation;
  agentLoopFactory?: AgentLoopRuntimeFactory;
  sessionId: string;
  config: AgentRuntimeConfig;
  dependencies: AgentSessionScopeBundleDependencies;
  transcript?: AgentTranscriptWriter;
  projections?: SessionProjectionDriver;
  storage?: AgentProjectSessionStorage;
  projectStorage?: Omit<AgentProjectSessionStorageOptions, "sessionId" | "now">;
  initialState?: AgentSessionState;
  initialMetadata?: SessionMetadataValue;
  restoredEntries?: readonly AgentTranscriptEntry[];
  /** Transfers an injected scope to the session handle's disposal boundary. */
  ownedScope?: boolean;
  /** Transfers a session-created scoped tool registry to the scope. */
  ownedToolRegistry?: boolean;
  /** Transfers a native reconnect provider to the session scope. */
  ownedInteractionReconnect?: boolean;
  /** Test/diagnostic observation of the actual selected external Port records before cloning. */
  onSelectedPortAssembly?: (records: readonly ModuleAssemblyRecord[]) => void;
};

export type AgentSessionRuntimeResources = {
  getModuleAssemblySnapshot(): SessionModuleAssemblySnapshot;
  storage?: AgentProjectSessionStorage;
  transcript: AgentTranscriptWriter;
  projections?: SessionProjectionDriver;
  scope: AgentRuntimeScope;
  context: AgentRuntimeDependencies["context"];
  dependencies: AgentRuntimeDependencies;
  internalSessionPorts: NonNullable<import("../runtime/AgentLoopRuntimeFactory.js").AgentLoopRuntimeFactoryInput["internalSessionPorts"]>;
  sidecarModules: SidecarModuleComposition;
  eventRecorder: AgentSessionEventRecorder;
  compactionModelBinding: import("./SessionCompactionModelBinding.js").SessionCompactionModelBinding;
  memoryModelBinding: import("./SessionMemoryModelBinding.js").SessionMemoryModelBinding;
  sidecarTransportContext: SidecarTransportContext;
  dispose(): Promise<void>;
};

/**
 * Native provider for the resources surrounding an AgentSession.
 *
 * It owns exactly the resources it creates: a root scope when no scope is
 * injected, the in-memory projection driver it creates, and the supplied or
 * newly-created project storage. Scope-owned services retain their existing
 * ownership flags. AgentLoop execution and session publication remain with
 * createAgentSession.
 */
export class AgentSessionRuntimeBundle {
  private selectedModuleAssemblyRecords: readonly ModuleAssemblyRecord[];
  private storageAssembly?: SessionModuleAssemblySnapshot;
  private assemblyRetired = false;
  get moduleAssemblyRecords(): readonly ModuleAssemblyRecord[] { return this.selectedModuleAssemblyRecords; }
  getModuleAssemblySnapshot(): SessionModuleAssemblySnapshot {
    if (this.assemblyRetired) return sessionModuleAssemblySnapshot([], []);
    return sessionModuleAssemblySnapshot(this.selectedModuleAssemblyRecords, this.storageAssembly?.bindings ?? []);
  }

  constructor(private readonly options: AgentSessionRuntimeBundleOptions) {
    this.selectedModuleAssemblyRecords = validateModuleAssembly(sessionRecordingAssemblyRecords(options));
  }

  compose(onRollback?: (rollback: Promise<void>) => void): AgentSessionRuntimeResources {
    let ownsScope = false;
    let scope: AgentRuntimeScope | undefined;
    let storage: AgentProjectSessionStorage | undefined;
    let projections: SessionProjectionDriver | undefined;
    let ownsProjections = false;
    let compactionModelBinding: import("./SessionCompactionModelBinding.js").SessionCompactionModelBinding | undefined;
    let judgeAccountingBinding: ReturnType<typeof createSessionJudgeAccountingBinding> | undefined;
    let auxiliaryModelOwner: ReturnType<typeof createSessionAuxiliaryModelOwner> | undefined;
    const memoryModelBinding = this.options.dependencies.memoryModelBinding ?? createSessionMemoryModelBinding();
    try {
      const eventBuf = this.options.dependencies.drainEvents ? undefined : createAgentEventBuffer();
      const emitter = this.options.dependencies.eventEmitter ?? eventBuf?.emitter;
      storage = this.options.storage ?? (
        this.options.projectStorage
          ? createAgentProjectSessionStorage({
              ...this.options.projectStorage,
              sessionId: this.options.sessionId,
              observation: this.options.entityObservation,
              now: this.options.dependencies.now,
            })
          : undefined
      );
      this.storageAssembly = storage && readSessionModuleAssemblySnapshot(storage);
      let transcript = this.options.transcript ?? storage?.transcript;
      projections = this.options.projections
        ?? (storage && transcript === storage.transcript ? storage.projections : undefined);
      if (!transcript) {
        const events = new InMemorySessionEventStore({
          now: this.options.dependencies.now,
          uuid: this.options.dependencies.uuid,
        });
        transcript = new InMemoryTranscriptWriter({ eventStore: events });
        if (!this.options.initialState && !this.options.initialMetadata) {
          projections = new SessionProjectionDriver({
            runtime: events,
            registry: createDefaultSessionProjectionRegistry(),
          });
          ownsProjections = true;
        }
      }
      for (const method of ["recordSessionEvent", "recordAcceptedInput", "recordDurableMessage", "recordTurnResult"] as const) {
        if (typeof transcript[method] !== "function") throw new TypeError(`Transcript writer requires ${method}.`);
      }
      this.selectedModuleAssemblyRecords = sessionModuleAssemblySnapshot([
        ...sessionRecordingAssemblyRecords(this.options, transcript), ...(this.storageAssembly?.records ?? storage?.moduleAssemblyRecords ?? []),
      ], this.storageAssembly?.bindings ?? []).records;
      const eventRecorder = new AgentSessionEventRecorder(transcript, {
        restoredEntries: this.options.restoredEntries,
        uuid: this.options.dependencies.uuid,
      });
      const sidecarOperationLedger = new SessionAgentLoopOperationLedger({
        sessionId: this.options.sessionId,
        transcript,
        restoredEntries: this.options.restoredEntries,
      });
      const sidecarTransportContext: SidecarTransportContext = Object.freeze({
        operationLedger: sidecarOperationLedger,
      });
      const auditRecorder = createDurablePermissionAuditRecorder(
        unwrapDurablePermissionAuditRecorder(this.options.dependencies.auditRecorder),
        eventRecorder,
        { sessionId: this.options.sessionId, observation: this.options.entityObservation },
      );
      const externalPorts = createRuntimeModulePorts(this.options.config.moduleBindings, this.options.sessionId);
      const selectedExternalRecords = [externalPorts.model, externalPorts.tools, externalPorts.context]
        .map((port) => port ? readSelectedPortAssembly(port)?.record : undefined)
        .filter((record): record is ModuleAssemblyRecord => record !== undefined);
      this.options.onSelectedPortAssembly?.(Object.freeze([...selectedExternalRecords]));
      this.selectedModuleAssemblyRecords = sessionModuleAssemblySnapshot([
        ...this.selectedModuleAssemblyRecords,
        ...selectedExternalRecords,
        ...selectedExternalConsumerRecords(this.options.sessionId, selectedExternalRecords),
      ], this.storageAssembly?.bindings ?? []).records;
      const selectedContext = externalPorts.context ?? this.options.dependencies.context ?? new NullContextRuntime();
      const context = selectedContext
        ? createDurableContextRuntime(
            unwrapDurableContextRuntime(selectedContext),
            eventRecorder,
          )
        : undefined;
      const elicitation = this.options.dependencies.elicitation
        ? createDurableElicitationChannel(this.options.dependencies.elicitation, eventRecorder, {
            sessionId: this.options.sessionId,
            observation: this.options.entityObservation,
            uuid: this.options.dependencies.uuid,
          })
        : undefined;
      const sessionScope = new AgentSessionScopeBundle({
        observation: this.options.entityObservation,
        sessionId: this.options.sessionId,
        dependencies: this.options.dependencies,
        context,
        elicitation,
        eventEmitter: emitter,
        ownedScope: this.options.ownedScope,
        ownedToolRegistry: this.options.ownedToolRegistry,
        ownedInteractionReconnect: this.options.ownedInteractionReconnect,
      }).compose();
      scope = sessionScope.scope;
      this.selectedModuleAssemblyRecords = sessionModuleAssemblySnapshot([...this.selectedModuleAssemblyRecords, ...sessionScope.moduleAssemblyRecords],
        this.storageAssembly?.bindings ?? []).records;
      ownsScope = sessionScope.ownsScope;
      const scopedElicitation = scope.services.elicitation ?? elicitation;
      const scopedLifecycle = scope.services.lifecycle ?? this.options.dependencies.lifecycle;
      const suppliedModelPort = externalPorts.model ?? this.options.dependencies.ports?.model;
      const nativeSettlementPort: ModelInvocationSettlementPort | undefined = suppliedModelPort
        || typeof transcript.queryInvocationAccounting !== "function"
        ? undefined
        : {
            record: (identity, accounting) => eventRecorder.recordModelInvocationSettlement(identity, accounting),
            query: (identity) => eventRecorder.queryModelInvocationSettlement(identity),
          };
      if (nativeSettlementPort) {
        judgeAccountingBinding = createSessionJudgeAccountingBinding({
          sessionId: this.options.sessionId,
          settlementPort: nativeSettlementPort,
          resolveConsumer: () => {
            const observation = RuntimeObservation.current();
            if (!observation?.hasDeliveryConsumer()) return undefined;
            return createAuxiliaryAccountingConsumer(() => observation);
          },
        });
      }
      const selectedModelPort = suppliedModelPort ?? createRouterModelInvokerPort(
        this.options.dependencies.router,
        {
          isMainAgent: !this.options.config.isSubagent,
          projectPath: this.options.config.projectRoot ?? this.options.config.cwd,
          fallbackModels: this.options.config.fallbackModels,
          managedModelPolicy: this.options.config.managedModelPolicy,
          consumeAccounting: createAuxiliaryAccountingConsumer(() => RuntimeObservation.current()),
          settlementPort: nativeSettlementPort,
          ...(judgeAccountingBinding ? { judgeAccountingOwnerFactory: judgeAccountingBinding.bind } : {}),
        },
      );
      const modelPort = {
        ...(selectedModelPort.usageMode ? { usageMode: selectedModelPort.usageMode } : {}),
        ...(selectedModelPort.preparedUsageModes ? { preparedUsageModes: selectedModelPort.preparedUsageModes } : {}),
        queryInvocationAccounting: selectedModelPort.queryInvocationAccounting?.bind(selectedModelPort),
        settleInvocation: selectedModelPort.settleInvocation?.bind(selectedModelPort),
        consumeAccounting: selectedModelPort.consumeAccounting?.bind(selectedModelPort),
        prepare: selectedModelPort.prepare.bind(selectedModelPort),
        stream: selectedModelPort.stream.bind(selectedModelPort),
        validateSelection: selectedModelPort.validateSelection?.bind(selectedModelPort)
          ?? ((model: { provider: string; model: string }) => this.options.dependencies.router.validateModelSelection?.(
            model, this.options.config.managedModelPolicy)),
      };
      if (nativeSettlementPort) {
        auxiliaryModelOwner = createSessionAuxiliaryModelOwner({
          sessionId: this.options.sessionId,
          modelPort,
          settlementPort: nativeSettlementPort,
          resolveConsumer: () => {
            const observation = RuntimeObservation.current();
            return observation?.hasDeliveryConsumer()
              ? createAuxiliaryAccountingConsumer(() => observation) : undefined;
          },
        });
      }
      compactionModelBinding = this.options.dependencies.compactionModelBinding
        ?? createSessionCompactionModelBinding();
      compactionModelBinding.bind({
        modelPort,
        consumeAccounting: modelPort.consumeAccounting,
      });
      memoryModelBinding.bind({ modelPort, consumeAccounting: modelPort.consumeAccounting });
      const hostToolPort = this.options.dependencies.ports?.tools ?? createToolSchedulerPort(
        this.options.dependencies.tools.registry,
        sessionScope.scheduler,
      );
      const toolPort = externalPorts.tools
        ? composeToolPorts(externalPorts.tools, hostToolPort)
        : hostToolPort;
      const durableModelPort = createDurableModelInvokerPort(modelPort, eventRecorder);
      const durableToolPort = createDurableToolPort(toolPort, eventRecorder);
      const dependencies: AgentRuntimeDependencies = {
        ...this.options.dependencies,
        agentLoopFactory: this.options.agentLoopFactory ?? this.options.dependencies.agentLoopFactory,
        scope,
        context,
        elicitation: scopedElicitation,
        permission: sessionScope.permission,
        interactionPolicy: scope.services.interactionPolicy ?? sessionScope.interactionPolicy,
        interactionDeadlinePolicy: scope.services.interactionDeadlinePolicy ?? sessionScope.interactionDeadlinePolicy,
        interactionReconnect: scope.services.interactionReconnect ?? sessionScope.interactionReconnect,
        lifecycle: scopedLifecycle,
        ...(scope.services.subagentProvider ?? sessionScope.subagentProvider
          ? { subagentProvider: scope.services.subagentProvider ?? sessionScope.subagentProvider }
          : {}),
        subagentProviders: scope.services.subagentProviders ?? sessionScope.subagentProviders,
        ownedSubagentProvider: sessionScope.ownedSubagentProvider,
        tools: {
          registry: this.options.dependencies.tools.registry,
          scheduler: sessionScope.scheduler,
        },
        ports: {
          ...this.options.dependencies.ports,
          model: {
            ...durableModelPort,
            // Auxiliary summaries must use the pre-durable model port. The
            // main-step recorder is intentionally not exposed as a consumer.
            consumeAccounting: undefined,
          },
          tools: durableToolPort,
        },
        compactionModelBinding,
        memoryModelBinding,
        eventEmitter: emitter,
        drainEvents: this.options.dependencies.drainEvents ?? eventBuf?.drain,
        auditRecorder,
      };
      dependencies.oneShotSubagentPort ??= createOneShotSubagentPort({
        config: this.options.config,
        dependencies,
      });
      const modelServices = createHostModelServices(dependencies, this.options.config.cwd, {
        ...(auxiliaryModelOwner ? { auxiliaryModelOwnerFactory: auxiliaryModelOwner.bind } : {}),
      });
      const sidecarModules = createSidecarModuleComposition({
        model: durableModelPort,
        routing: modelServices.routing,
        metadata: modelServices.metadata,
        budget: modelServices.budget,
        toolExecution: durableToolPort,
        permission: sessionScope.permission,
        ...(context ? { context: createAgentTurnContextPort(context) } : {}),
        ...(scopedLifecycle ? { lifecycle: createLifecycleDispatchPort(scopedLifecycle) } : {}),
        eventEmitter: emitter,
        drainEvents: this.options.dependencies.drainEvents ?? eventBuf?.drain,
        auxiliaryModel: modelServices.auxiliary,
        interaction: {
          elicitation: scopedElicitation,
          userDialog: this.options.dependencies.userDialog,
        },
        planMode: {
          planFileManager: this.options.dependencies.planFileManager,
          planTodoManager: this.options.dependencies.planTodoManager,
        },
        subagent: { oneShot: dependencies.oneShotSubagentPort },
        goal: this.options.dependencies.goalManager,
        toolRuntimeServices: {
          auditRecorder,
          fileHistory: this.options.dependencies.fileHistory,
          fileUpdateNotifier: this.options.dependencies.fileUpdateNotifier,
        },
        clock: { now: this.options.dependencies.now },
      });
      let disposePromise: Promise<void> | undefined;
      const dispose = (): Promise<void> => {
        disposePromise ??= disposeAgentSessionRuntimeResources({
          sessionId: this.options.sessionId,
          storage,
          scope,
          ownsScope,
          projections,
          ownsProjections,
          compactionModelBinding,
          memoryModelBinding,
          judgeAccountingBinding,
          auxiliaryModelOwner,
        }).then(() => { this.assemblyRetired = true; });
        return disposePromise;
      };
      return {
        getModuleAssemblySnapshot: () => this.getModuleAssemblySnapshot(),
        storage,
        transcript,
        projections,
        scope,
        context,
        dependencies,
        // These are the undecorated ports. SopNodeSessions binds them to the
        // child recorder; passing durable parent ports here would write child
        // admissions into the parent recorder before the child turn opens.
        internalSessionPorts: { model: modelPort, tools: toolPort },
        sidecarModules,
        eventRecorder,
        compactionModelBinding,
        memoryModelBinding,
        sidecarTransportContext,
        dispose,
      };
    } catch (error) {
      logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:303 AgentSessionRuntimeBundle.compose", error, { sessionId: this.options.sessionId });
      const rollback = disposeAgentSessionRuntimeResources({
        sessionId: this.options.sessionId,
        storage,
        scope,
        ownsScope,
        projections,
        ownsProjections,
        compactionModelBinding,
        memoryModelBinding,
        judgeAccountingBinding,
        auxiliaryModelOwner,
      }).then(() => { this.assemblyRetired = true; });
      if (onRollback) {
        onRollback(rollback);
      } else {
        void rollback.catch((caughtError: unknown) => { logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:314 AgentSessionRuntimeBundle.compose", caughtError, { sessionId: this.options.sessionId }); return undefined; });
      }
      throw error;
    }
  }
}

async function disposeAgentSessionRuntimeResources(input: {
  sessionId?: string;
  storage?: AgentProjectSessionStorage;
  scope?: AgentRuntimeScope;
  ownsScope: boolean;
  projections?: SessionProjectionDriver;
  ownsProjections: boolean;
  compactionModelBinding?: import("./SessionCompactionModelBinding.js").SessionCompactionModelBinding;
  memoryModelBinding?: import("./SessionMemoryModelBinding.js").SessionMemoryModelBinding;
  judgeAccountingBinding?: ReturnType<typeof createSessionJudgeAccountingBinding>;
  auxiliaryModelOwner?: ReturnType<typeof createSessionAuxiliaryModelOwner>;
}): Promise<void> {
  const memoryErrors: unknown[] = [];
  const auxiliaryDrain = input.auxiliaryModelOwner?.dispose();
  const judgeDrain = input.judgeAccountingBinding?.dispose();
  try { await auxiliaryDrain; }
  catch (error) {
    logCaughtError("AgentSessionRuntimeBundle.dispose auxiliary calls", error, { sessionId: input.sessionId });
    memoryErrors.push(error);
  }
  try { await judgeDrain; }
  catch (error) {
    logCaughtError("AgentSessionRuntimeBundle.dispose judge calls", error, { sessionId: input.sessionId });
    memoryErrors.push(error);
  }
  try {
    // The settlement writer and Context stay alive until admitted memory calls finish.
    await input.memoryModelBinding?.dispose();
  } catch (error) {
    logCaughtError("AgentSessionRuntimeBundle.dispose memory calls", error, { sessionId: input.sessionId });
    memoryErrors.push(error);
  }
  const results = await Promise.allSettled([
    async () => { await input.storage?.dispose(); },
    async () => { if (input.ownsScope) await input.scope?.dispose(); },
    async () => { if (input.ownsProjections) input.projections?.dispose(); },
  ].map(dispose => dispose()));
  const errors = [...memoryErrors, ...results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => {
      logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:365 resource disposal", result.reason, { sessionId: input.sessionId });
      return result.reason;
    })];
  try {
    // The cell is retired only after the session-owned Context/loop resources
    // have drained, so an admitted auxiliary call cannot race disposal.
    input.compactionModelBinding?.dispose();
  } catch (error) {
    logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:377 disposeAgentSessionRuntimeResources.compactionBinding", error, { sessionId: input.sessionId });
    errors.push(error);
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, "Failed to dispose agent session runtime resources.");
  }
}

function selectedExternalConsumerRecords(sessionId: string,
  providers: readonly ModuleAssemblyRecord[]): ModuleAssemblyRecord[] {
  if (providers.length === 0) return [];
  return [{
    moduleId: "session.external-port-consumer", instanceId: "session:external-port-consumer",
    contract: "host.session-selected-ports", contractVersion: "1", implementationId: "AgentSessionRuntimeBundle",
    scope: { kind: "session", id: sessionId }, instancePolicy: "single", owner: "AgentSessionRuntimeBundle",
    provides: [],
    requires: providers.flatMap(provider => provider.provides.map(port => ({
      providerId: provider.instanceId, port: port.port, version: port.version, methods: [...port.methods],
    }))),
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: [{ entity: "session.selected-ports", field: "bindings", kind: "ephemeral",
      source: "Exact createRuntimeModulePorts outputs before durable wrappers", revision: "Selected Port instanceId",
      persistenceOwner: "Original domain providers; no additional history" }],
    lifecycle: {
      activate: "Validate original selected provider records and consumer edges before scope composition.",
      ready: "Local structural composition only; each selected adapter checks its existing remote manifest on first dispatch.",
      stopAccepting: "Original Session Handle stops new turns before disposal.",
      drain: "Original Session/turn lifecycle drains admitted calls; metadata starts no work.",
      dispose: "Existing runtime resources disposal retains original provider ownership; this record allocates none.",
      rollback: "Existing compose rollback releases acquired storage and scope; dependency records acquire no resources.",
    },
    observation: { tracking: "incomplete", producer: "AgentSessionRuntimeBundle", entities: [],
      queryScope: "Exact selected Ports for this Session only.",
      gaps: "Remote dependency/capability declarations and activation-ready receipts are unavailable here; structural methods do not imply capabilities." },
  }];
}

function sessionRecordingAssemblyRecords(options: AgentSessionRuntimeBundleOptions,
  selectedTranscript = options.transcript): ModuleAssemblyRecord[] {
  const transcriptId = "session:transcript";
  const base = {
    scope: { kind: "session" as const, id: options.sessionId },
    contractVersion: "1", instancePolicy: "single" as const,
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    owner: "AgentSessionRuntimeBundle",
    observation: {
      tracking: "runtime-record" as const, producer: "SessionEntitySource/RuntimeObservation", entities: ["session.commit", "session.metadata"],
      queryScope: "authorized session/turn/operation", gaps: "Only original saved facts are durable; lifecycle without sink and old history retain gaps.",
    },
  };
  return [{
    ...base, moduleId: "M04", instanceId: transcriptId,
    contract: "host.transcript-writer", implementationId: options.transcript
      ? "caller-owned-transcript-port" : options.storage || options.projectStorage ? "project-storage-transcript" : "InMemoryTranscriptWriter",
    provides: [{ port: "transcript", version: "1", methods: ["recordSessionEvent", "recordAcceptedInput", "recordDurableMessage", "recordTurnResult",
      ...["recordSessionMetadata", "recordFileHistorySnapshot", "queryCommitEntries", "queryInvocationAccounting", "close"]
        .filter(method => selectedTranscript && typeof Reflect.get(selectedTranscript, method) === "function")],
      capabilities: ["recordSessionMetadata", "recordFileHistorySnapshot", "queryCommitEntries", "queryInvocationAccounting", "close"]
        .filter(method => selectedTranscript && typeof Reflect.get(selectedTranscript, method) === "function") }],
    requires: [],
    state: [{ entity: "session.transcript", field: "events", kind: "authority", source: "Host Transcript", revision: "entryId/sequence", persistenceOwner: "selected transcript backend" }],
    lifecycle: {
      activate: "Select the exact writer before recorder construction.", ready: "Caller restores and validates durable history before publication.",
      stopAccepting: "Handle admission stops before session disposal.", drain: "TurnRunner closes its transcript after active turns drain.",
      dispose: "Project storage releases its subscriptions; injected ownership follows the existing writer contract.",
      rollback: "The original resources disposer releases only acquired resources.",
    },
  }, {
    ...base, moduleId: "M18", instanceId: "session:metadata",
    contract: "host.session-metadata", implementationId: "SessionMetadataStore",
    provides: [{ port: "metadata", version: "1", methods: ["record", "reappendTail", "getSnapshot"], capabilities: ["serialized-tail"] }],
    requires: [{ providerId: transcriptId, port: "transcript", version: "1", methods: ["recordSessionEvent"] }],
    optionalCapabilities: [{ providerId: transcriptId, port: "transcript", capability: "recordSessionMetadata",
      defaultBehavior: "Metadata commands explicitly reject if the selected writer lacks metadata append; replay queries remain read-only." }],
    state: [{ entity: "session.metadata", field: "snapshot", kind: "projection", source: "session_metadata entries", revision: "serialized owner tail", persistenceOwner: "Host Transcript" }],
    lifecycle: {
      activate: "Create metadata owner after transcript selection.", ready: "Seed from the validated replay projection.",
      stopAccepting: "TurnRunner invalidates background title saving at session disposal.",
      drain: "Transcript closure waits for admitted writes.", dispose: "Session disposal owns the title and metadata lifecycle.",
      rollback: "Session rollback precedes original resources disposal.",
    },
  }];
}
