import { constructionScope, domainModuleAssembly, domainModuleAssemblySnapshot, combineDomainModuleAssemblySnapshots,
  type DomainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly, readNativeAutomationDependencyAssembly } from "./NativeAutomationStorageAssembly.js";
import type { RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";
import type { SessionCatalogPort } from "../../session/catalog/SessionCatalogPort.js";
import {
  createProjectSessionReadSideBundle,
  type ProjectSessionStorageProvider,
  type SessionTranscriptReaderPort,
} from "../../session/index.js";
import type { DiscoveryFireDependencies } from "./DiscoveryFire.js";
import { createAlwaysOnManager } from "./AlwaysOnManager.js";
import { SessionConfigOverrides } from "./SessionConfigOverrides.js";
import {
  createNativeAlwaysOnProjectStorageProvider,
  type AlwaysOnProjectStorageProvider,
} from "./AlwaysOnProjectStorageProvider.js";
import { defaultAlwaysOnConfig, type AlwaysOnConfig } from "../config/parseAlwaysOnConfig.js";
import type { TelemetryClient } from "../../telemetry/index.js";
import type {
  AlwaysOnControlPort,
  AlwaysOnApplyInput,
  AlwaysOnApplyResult,
  AlwaysOnAbortInput,
  AlwaysOnAbortResult,
  AlwaysOnRerunPlanInput,
  AlwaysOnRerunPlanResult,
} from "../protocol/AlwaysOnControlPort.js";
import type { AlwaysOnAgentGatewayPort } from "./AlwaysOnAgentGatewayPort.js";

export type CreateApplyHandlerDeps = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  entityObservationSink?: RuntimeObservationSink;
  /** Narrow turn facade; a full Gateway structurally satisfies this type. */
  agentGateway: AlwaysOnAgentGatewayPort;
  pilotHome: string;
  sessionOverrides: SessionConfigOverrides;
  onTurnEvent?: DiscoveryFireDependencies["onTurnEvent"];
  alwaysOnConfig?: AlwaysOnConfig;
  telemetry?: TelemetryClient;
  /** Application-selected catalog used by the DiscoveryFire consumer. */
  sessionCatalog: SessionCatalogPort;
  /** Application-selected durable transcript reader used by DiscoveryFire. */
  sessionTranscriptReader: SessionTranscriptReaderPort;
  /** Application-selected provider for this project's Always-On durable records. */
  alwaysOnStorageProvider?: AlwaysOnProjectStorageProvider;
};

/** Native standalone factory options. The factory owns its compatibility default. */
export type CreateStandaloneAlwaysOnControlDeps = Omit<
  CreateApplyHandlerDeps,
  "sessionCatalog" | "sessionTranscriptReader"
> & {
  sessionCatalog?: SessionCatalogPort;
  sessionTranscriptReader?: SessionTranscriptReaderPort;
  /**
   * Durable backend used to derive standalone read-side defaults. Explicit
   * catalog/reader inputs remain higher-priority application overrides.
   */
  storageProvider?: ProjectSessionStorageProvider;
};

export type ApplyHandler = ((input: AlwaysOnApplyInput) => Promise<AlwaysOnApplyResult>) & {
  stop(): Promise<void>;
  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot;
};

export type StandaloneAlwaysOnControl = AlwaysOnControlPort & {
  stop(): Promise<void>;
  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot;
};

/**
 * Adapt persisted-cycle apply to the original manager/runtime owner without
 * starting discovery scheduling. Admission, storage and drain remain there.
 */
export function createApplyHandler(
  deps: CreateApplyHandlerDeps,
): ApplyHandler {
  const provider = deps.alwaysOnStorageProvider ?? createNativeAlwaysOnProjectStorageProvider();
  const producers = combineDomainModuleAssemblySnapshots([
    ...(deps.moduleAssembly ? [deps.moduleAssembly] : []),
    ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
    ...readNativeAutomationDependencyAssembly({ port: 'SessionCatalogPort', value: deps.sessionCatalog, methods: ['list'] }),
    ...readNativeAutomationDependencyAssembly({ port: 'SessionTranscriptReaderPort', value: deps.sessionTranscriptReader, methods: ['read', 'readUserPromptDigest'] }),
  ]);
  const manager = createAlwaysOnManager({ ...deps, alwaysOnStorageProvider: provider, config: deps.alwaysOnConfig ?? defaultAlwaysOnConfig(),
    applyOnly: true, moduleAssembly: producers, skipToolCreation: true });
  manager.bindAgentGateway(deps.agentGateway, deps.moduleAssembly ? { moduleAssembly: deps.moduleAssembly } : undefined);
  const apply = (input: AlwaysOnApplyInput): Promise<AlwaysOnApplyResult> => {
    const operation = manager.applyCycle(input);
    return operation.then(result => {
      if (result.error?.code === "not_ready") throw new Error("Standalone Always-On apply is draining or stopped.");
      return result;
    });
  };
  return Object.assign(apply, {
    getModuleAssemblySnapshot: () => manager.getModuleAssemblySnapshot(),
    stop: () => manager.stop(),
  });
}

/**
 * Native fallback provider when Always-On discovery is disabled. It can still
 * apply a persisted work cycle, but has no scheduler-owned plan rerun state.
 */
export function createStandaloneAlwaysOnControl(
  deps: CreateStandaloneAlwaysOnControlDeps,
): StandaloneAlwaysOnControl {
  const readSide = createProjectSessionReadSideBundle(deps);
  const provider = deps.alwaysOnStorageProvider ?? createNativeAlwaysOnProjectStorageProvider();
  let applyCycle: ApplyHandler;
  let assembly: DomainModuleAssemblySnapshot;
  const control: StandaloneAlwaysOnControl = {
    applyCycle: input => applyCycle(input),
    stop: () => applyCycle.stop(),
    getModuleAssemblySnapshot: () => combineDomainModuleAssemblySnapshots([assembly, applyCycle.getModuleAssemblySnapshot()]),
    async abortRun(input: AlwaysOnAbortInput): Promise<AlwaysOnAbortResult> {
      return {
        aborted: false,
        sessionKey: input.sessionKey,
        error: {
          code: "not_configured",
          message: "Always-On abort requires an enabled Always-On runtime.",
        },
      };
    },
    async rerunPlan(_input: AlwaysOnRerunPlanInput): Promise<AlwaysOnRerunPlanResult> {
      return {
        runId: "",
        error: {
          code: "not_configured",
          message: "Always-On plan rerun requires an enabled Always-On runtime.",
        },
      };
    },
  };
  const dependencies = [
    { port: "AlwaysOnProjectStorageProvider", value: provider, methods: ["create"] },
    { port: "SessionCatalogPort", value: readSide.catalog, methods: ["list"] },
    { port: "SessionTranscriptReaderPort", value: readSide.transcriptReader, methods: ["read", "readUserPromptDigest"] },
    { port: "AlwaysOnAgentGatewayPort", value: deps.agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] },
  ];
  const records = domainModuleAssembly({ moduleId: "AlwaysOnControlPort", implementation: control, scope: constructionScope(),
    methods: ["applyCycle", "abortRun", "rerunPlan", "stop"], dependencies, state: [], entities: ["always-on.phase"],
    lifecycle: { activate: "Apply-only adapter delegates to AlwaysOnManager; scheduler is not started", ready: "Selected dependency graph validated before admission",
      stopAccepting: "Original manager/runtime stopping guards", drain: "Original runtime control promises and DiscoveryFire event drain",
      dispose: "Original manager stop promise; borrowed Gateway/read-side not disposed", rollback: "Original runtime/provider errors propagate; no adapter cleanup owner" } });
  assembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(records, control, dependencies), [
    ...(deps.moduleAssembly ? [deps.moduleAssembly] : []),
    ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
    readSide.getModuleAssemblySnapshot(),
  ]);
  applyCycle = createApplyHandler({ ...deps, moduleAssembly: assembly, alwaysOnStorageProvider: provider,
    sessionCatalog: readSide.catalog, sessionTranscriptReader: readSide.transcriptReader });
  return control;
}
