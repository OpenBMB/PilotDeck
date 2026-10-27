import type { PilotDeckToolDefinition } from "../../tool/index.js";
import { resolve } from "node:path";
import type { RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly } from "./NativeAutomationStorageAssembly.js";
import { bindDomainGatewayAssembly, combineDomainModuleAssemblySnapshots, domainModuleAssemblySnapshot,
  type DomainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import type { SessionCatalogPort } from "../../session/catalog/SessionCatalogPort.js";
import {
  createProjectSessionReadSideBundle,
  type ProjectSessionStorageProvider,
  type SessionTranscriptReaderPort,
} from "../../session/index.js";
import type { AlwaysOnConfig } from "../config/parseAlwaysOnConfig.js";
import type { CreateAlwaysOnDiscoveryPlanToolOptions } from "../tool/AlwaysOnDiscoveryPlanTool.js";
import { createAlwaysOnDiscoveryPlanTool } from "../tool/AlwaysOnDiscoveryPlanTool.js";
import { createAlwaysOnReportTool } from "../tool/AlwaysOnReportTool.js";
import { createAlwaysOnWorkspaceTool } from "../tool/AlwaysOnWorkspaceTool.js";
import { createAlwaysOnChatHistoryTool } from "../tool/AlwaysOnChatHistoryTool.js";
import { AlwaysOnRunContextRegistry } from "./AlwaysOnRunContextRegistry.js";
import type { DiscoveryFireDependencies } from "./DiscoveryFire.js";
import {
  AlwaysOnRuntime,
  type AlwaysOnRuntimeLogger,
} from "./AlwaysOnRuntime.js";
import { SessionConfigOverrides } from "./SessionConfigOverrides.js";
import type { AlwaysOnProjectStorageProvider } from "./AlwaysOnProjectStorageProvider.js";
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

export type CreateAlwaysOnManagerOptions = {
  /** Lazily compose project runtimes for persisted-cycle apply without discovery scheduling. */
  applyOnly?: boolean;
  skipToolCreation?: boolean;
  moduleAssembly?: DomainModuleAssemblySnapshot;
  entityObservationSink?: RuntimeObservationSink;
  config: AlwaysOnConfig;
  pilotHome: string;
  sessionOverrides?: SessionConfigOverrides;
  now?: () => Date;
  uuid?: () => string;
  logger?: AlwaysOnRuntimeLogger;
  toolContractOptions?: CreateAlwaysOnDiscoveryPlanToolOptions["contract"];
  onWorktreeCreated?: (runId: string, cwd: string) => void;
  onWorktreeRemoved?: (cwd: string) => void;
  onTurnEvent?: DiscoveryFireDependencies["onTurnEvent"];
  telemetry?: TelemetryClient;
  /** Read-only durable-session catalog selected by application composition. */
  sessionCatalog?: SessionCatalogPort;
  /** Read-only durable transcript reader selected by application composition. */
  sessionTranscriptReader?: SessionTranscriptReaderPort;
  /**
   * Durable backend used to derive the default catalog and transcript reader.
   * Explicit read-side ports remain higher-priority application overrides.
   */
  storageProvider?: ProjectSessionStorageProvider;
  /** Application-selected provider for each enabled project's Always-On records. */
  alwaysOnStorageProvider?: AlwaysOnProjectStorageProvider;
};

type ResolvedAlwaysOnManagerOptions = Omit<CreateAlwaysOnManagerOptions, "sessionCatalog"> & {
  sessionCatalog: SessionCatalogPort;
  sessionTranscriptReader: SessionTranscriptReaderPort;
};

/**
 * Multi-project coordinator for Always-On.
 *
 * Creates one `AlwaysOnRuntime` per enabled project in the config while
 * sharing a single `AlwaysOnRunContextRegistry`, `SessionConfigOverrides`,
 * and tool set.  This ensures tool lookups by session-key work across all
 * projects and the gateway only sees one set of tool definitions.
 */
export class AlwaysOnManager implements AlwaysOnControlPort {
  readonly moduleAssembly;
  private readonly storageAssembly: DomainModuleAssemblySnapshot;
  private readonly runtimes: AlwaysOnRuntime[] = [];
  private readonly runContexts = new AlwaysOnRunContextRegistry();
  private readonly sessionOverrides: SessionConfigOverrides;
  private readonly sessionCatalog: SessionCatalogPort;
  private readonly sessionTranscriptReader: SessionTranscriptReaderPort;
  private readonly tools: PilotDeckToolDefinition[];
  private readonly logger: AlwaysOnRuntimeLogger;
  private gatewayAssembly?: DomainModuleAssemblySnapshot;
  private boundGateway?: AlwaysOnAgentGatewayPort;
  private stopping = false;
  private stopPromise?: Promise<void>;

  constructor(private readonly options: ResolvedAlwaysOnManagerOptions) {
    this.moduleAssembly = domainModuleAssembly({ moduleId: "AlwaysOnManager", implementation: this, scope: constructionScope(), methods: ["applyCycle", "rerunPlan", "abortRun", "start", "stop"],
      dependencies: [{ port: "SessionCatalogPort", value: options.sessionCatalog, methods: ["list"] }, { port: "SessionTranscriptReaderPort", value: options.sessionTranscriptReader, methods: ["read", "readUserPromptDigest"] }], state: [], entities: [],
      lifecycle: { activate: "constructor composes project runtimes; start activates", ready: "original runtimes ready", stopAccepting: "original runtime stopping guards", drain: "runtime.stop", dispose: "original project runtime owners", rollback: "original factory ownership" } });
    this.storageAssembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this, [
      { port: "SessionCatalogPort", value: options.sessionCatalog, methods: ["list"] },
      { port: "SessionTranscriptReaderPort", value: options.sessionTranscriptReader, methods: ["read", "readUserPromptDigest"] },
    ]), options.moduleAssembly ? [options.moduleAssembly] : []);
    this.moduleAssembly = this.storageAssembly.records;
    const now = options.now ?? (() => new Date());
    const uuid = options.uuid;
    this.sessionOverrides = options.sessionOverrides ?? new SessionConfigOverrides();
    this.sessionCatalog = options.sessionCatalog;
    this.sessionTranscriptReader = options.sessionTranscriptReader;
    this.logger = options.logger ?? { info: () => undefined, warn: () => undefined };

    this.tools = options.skipToolCreation ? [] : [
      createAlwaysOnDiscoveryPlanTool({
        runContexts: this.runContexts,
        contract: options.toolContractOptions,
        now,
        uuid,
      }),
      createAlwaysOnReportTool({
        runContexts: this.runContexts,
        now,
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

    for (const [projectKey, project] of Object.entries(options.config.projects)) {
      if (options.applyOnly) break;
      if (!project.enabled) continue;
      this.runtimes.push(
        new AlwaysOnRuntime({
          entityObservationSink: options.entityObservationSink,
          config: options.config,
          pilotHome: options.pilotHome,
          projectKey,
          now: options.now,
          uuid: options.uuid,
          logger: options.logger,
          onWorktreeCreated: options.onWorktreeCreated,
          onWorktreeRemoved: options.onWorktreeRemoved,
          onTurnEvent: options.onTurnEvent,
          telemetry: options.telemetry,
          runContexts: this.runContexts,
          sessionOverrides: this.sessionOverrides,
          sessionCatalog: this.sessionCatalog,
          sessionTranscriptReader: this.sessionTranscriptReader,
          alwaysOnStorageProvider: options.alwaysOnStorageProvider,
          moduleAssembly: options.moduleAssembly,
          skipToolCreation: true,
        }),
      );
    }
  }

  getTools(): PilotDeckToolDefinition[] {
    return [...this.tools];
  }

  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot {
    return combineDomainModuleAssemblySnapshots([
      this.storageAssembly, ...(this.gatewayAssembly ? [this.gatewayAssembly] : []),
      ...this.runtimes.map(runtime => runtime.getModuleAssemblySnapshot()),
    ]);
  }

  getSessionOverrides(): SessionConfigOverrides {
    return this.sessionOverrides;
  }

  /**
   * Bind the gateway and an optional `isProjectBusy` callback that the
   * scheduler uses to evaluate the `agent_busy` gate from real data.
   */
  bindAgentGateway(
    agentGateway: AlwaysOnAgentGatewayPort,
    hooks?: { isProjectBusy?: (projectKey: string) => boolean; moduleAssembly?: DomainModuleAssemblySnapshot },
  ): void {
    if (this.stopping) throw new Error("Always-On manager is draining.");
    if (this.gatewayAssembly) throw new Error("AlwaysOnManager.bindAgentGateway already called.");
    const records = domainModuleAssembly({ moduleId: "AlwaysOnManagerGatewayBinding", implementation: this,
      scope: this.moduleAssembly.find(record => record.moduleId === "AlwaysOnManager")!.scope, methods: ["bindAgentGateway"],
      dependencies: [{ port: "AlwaysOnAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }],
      state: [], entities: [], lifecycle: { activate: "bind once before start", ready: "original facade validated",
        stopAccepting: "manager stop", drain: "project runtime owners", dispose: "facade borrowed", rollback: "no assignment before validation" } });
    const gatewayAssembly = bindDomainGatewayAssembly(records, this,
      { port: "AlwaysOnAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }, hooks?.moduleAssembly);
    combineDomainModuleAssemblySnapshots([this.getModuleAssemblySnapshot(), gatewayAssembly]);
    this.gatewayAssembly = gatewayAssembly;
    this.boundGateway = agentGateway;
    const isProjectBusy = hooks?.isProjectBusy;
    for (const runtime of this.runtimes) {
      const projectKey = runtime.projectKey;
      runtime.bindAgentGateway(agentGateway, {
        moduleAssembly: this.gatewayAssembly,
        isSessionInFlight: isProjectBusy
          ? () => isProjectBusy(projectKey)
          : undefined,
      });
    }
  }

  /** @deprecated Use bindAgentGateway; the parameter is intentionally only the turn facade. */
  bindGateway(
    agentGateway: AlwaysOnAgentGatewayPort,
    hooks?: { isProjectBusy?: (projectKey: string) => boolean },
  ): void {
    this.bindAgentGateway(agentGateway, hooks);
  }

  async start(): Promise<void> {
    if (this.stopping) throw new Error("Always-On manager is draining.");
    this.getModuleAssemblySnapshot();
    if (this.options.applyOnly) return;
    for (const runtime of this.runtimes) {
      if (this.stopping) throw new Error("Always-On manager is draining.");
      await runtime.start();
    }
    if (this.runtimes.length === 0) {
      this.logger.info("always-on manager: no enabled projects; nothing to start.");
    }
  }

  stop(): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.stopping = true;
    // Seal every original runtime before waiting for any project's drain.
    const pending = this.runtimes.map(runtime => runtime.stop());
    this.stopPromise = Promise.allSettled(pending).then(results => {
      const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected")
        .flatMap(result => result.reason instanceof AggregateError ? result.reason.errors : [result.reason]);
      if (errors.length) throw new AggregateError(errors, "Always-On projects failed to stop.");
      if (this.options.applyOnly) this.runtimes.splice(0);
    });
    return this.stopPromise;
  }

  async rerunPlan(input: AlwaysOnRerunPlanInput): Promise<AlwaysOnRerunPlanResult> {
    if (this.stopping) return { runId: "", error: { code: "not_ready", message: "Always-On manager is draining." } };
    const runtime = this.runtimes.find((r) => r.projectKey === input.projectKey);
    if (!runtime) {
      return { runId: "", error: { code: "project_not_found", message: `No Always-On runtime for project ${input.projectKey}` } };
    }
    return runtime.rerunPlan(input);
  }

  async applyCycle(input: AlwaysOnApplyInput): Promise<AlwaysOnApplyResult> {
    if (this.stopping) return { sessionKey: "", error: { code: "not_ready", message: "Always-On manager is draining." } };
    const projectKey = this.options.applyOnly ? resolve(input.projectKey) : input.projectKey;
    let runtime = this.runtimes.find((r) => r.projectKey === projectKey);
    if (!runtime && this.options.applyOnly) {
      if (!this.boundGateway) return { sessionKey: "", error: { code: "not_ready", message: "Always-On manager is not bound." } };
      runtime = new AlwaysOnRuntime({ ...this.options, projectKey,
        runContexts: this.runContexts, sessionOverrides: this.sessionOverrides, skipToolCreation: true });
      runtime.bindAgentGateway(this.boundGateway, { moduleAssembly: this.gatewayAssembly });
      this.runtimes.push(runtime);
    }
    if (!runtime) {
      return { sessionKey: "", error: { code: "project_not_found", message: `No Always-On runtime for project ${input.projectKey}` } };
    }
    return runtime.applyCycle({
      projectKey: input.projectKey,
      workCycleId: input.workCycleId,
      projectName: input.projectName,
    });
  }

  async abortRun(input: AlwaysOnAbortInput): Promise<AlwaysOnAbortResult> {
    const command = {
      projectKey: input.projectKey,
      sessionKey: input.sessionKey,
      reason: input.reason,
    };
    if (this.stopping) return { aborted: false, sessionKey: command.sessionKey, error: { code: "not_ready", message: "Always-On manager is draining." } };
    const runtime = this.runtimes.find((entry) => entry.projectKey === command.projectKey);
    if (!runtime) {
      return {
        aborted: false,
        sessionKey: command.sessionKey,
        error: { code: "project_not_found", message: `No Always-On runtime for project ${command.projectKey}` },
      };
    }
    return runtime.abortRun(command);
  }
}

export function createAlwaysOnManager(
  options: CreateAlwaysOnManagerOptions,
): AlwaysOnManager {
  const readSide = createProjectSessionReadSideBundle(options);
  return new AlwaysOnManager({
    ...options,
    sessionCatalog: readSide.catalog,
    sessionTranscriptReader: readSide.transcriptReader,
  });
}
