import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import type { RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";
import { resolve } from "node:path";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly } from '../../always-on/runtime/NativeAutomationStorageAssembly.js';
import { bindDomainGatewayAssembly, combineDomainModuleAssemblySnapshots, domainModuleAssemblySnapshot,
  type DomainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import type { SessionConfigOverrides } from "../../always-on/runtime/SessionConfigOverrides.js";
import type { TelemetryClient } from "../../telemetry/index.js";
import type { PilotDeckToolDefinition } from "../../tool/index.js";
import type { CronConfig } from "../config/parseCronConfig.js";
import type {
  CronCreateInput,
  CronCreateResult,
  CronDeleteInput,
  CronDeleteResult,
  CronListInput,
  CronListResult,
  CronRunNowInput,
  CronRunNowResult,
  CronRunRecord,
  CronResultDeliveryHandler,
  CronStopInput,
  CronStopResult,
  CronTask,
  CronUpdateInput,
  CronUpdateResult,
} from "../protocol/types.js";
import { createCronToolDefinitions } from "../tool/createCronToolDefinitions.js";
import { CronRuntime, type CronRuntimeLogger } from "./CronRuntime.js";
import type { CronTurnEventHandler } from "./CronFire.js";
import type { CronControlPort } from "./CronControlPort.js";
import type { CronAgentGatewayPort } from "./CronAgentGatewayPort.js";
import {
  createNativeCronProjectStorageProvider,
  type CronProjectStorageProvider,
} from "./CronProjectStorageProvider.js";

export type CreateCronManagerOptions = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  entityObservationSink?: RuntimeObservationSink;
  config: CronConfig;
  pilotHome: string;
  sessionOverrides?: SessionConfigOverrides;
  now?: () => Date;
  uuid?: () => string;
  logger?: CronRuntimeLogger;
  telemetry?: TelemetryClient;
  onResultDelivery?: CronResultDeliveryHandler;
  onTurnEvent?: CronTurnEventHandler;
  /** Application-selected provider for each project's Cron durable records. */
  cronStorageProvider?: CronProjectStorageProvider;
};

/** Native multi-project CronControlPort provider and lifecycle owner. */
export class CronManager implements CronControlPort {
  readonly moduleAssembly;
  readonly config: CronConfig;

  private readonly pilotHome: string;
  private readonly runtimes = new Map<string, CronRuntime>();
  private readonly starting = new Map<string, Promise<void>>();
  private readonly registered = new Set<string>();
  private readonly activated = new Set<string>();
  private readonly tools: PilotDeckToolDefinition[];
  private readonly cronStorageProvider: CronProjectStorageProvider;
  private readonly storageAssembly: DomainModuleAssemblySnapshot;
  private agentGateway?: CronAgentGatewayPort;
  private gatewayAssembly?: DomainModuleAssemblySnapshot;
  private started = false;
  private stopping = false;
  private stopPromise?: Promise<void>;

  constructor(private readonly options: CreateCronManagerOptions) {
    const provider = options.cronStorageProvider ?? createNativeCronProjectStorageProvider();
    this.moduleAssembly = domainModuleAssembly({ moduleId: "CronManager", implementation: this, scope: constructionScope(), methods: ["createTask", "listTasks", "updateTask", "deleteTask", "stopTask", "runTaskNow", "start", "stop"],
      dependencies: [{ port: "CronProjectStorageProvider", value: provider, methods: ["create", "migrateLegacy", "listProjectKeys", "recordProjectKey"] }], state: [], entities: [],
      lifecycle: { activate: "start", ready: "original projects discovered and started", stopAccepting: "cached stopPromise", drain: "starting then runtimes", dispose: "runtime.stop then maps cleared", rollback: "original runtime owner" } });
    this.config = options.config;
    this.pilotHome = resolve(options.pilotHome);
    this.cronStorageProvider = provider;
    this.storageAssembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this,
      [{ port: 'CronProjectStorageProvider', value: provider, methods: ['create', 'migrateLegacy', 'listProjectKeys', 'recordProjectKey'] }]),
      [...(options.moduleAssembly ? [options.moduleAssembly] : []),
        ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : [])]);
    this.moduleAssembly = this.storageAssembly.records;
    this.tools = createCronToolDefinitions(this);
  }

  getTools(): PilotDeckToolDefinition[] {
    return this.config.enabled ? [...this.tools] : [];
  }

  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot {
    return combineDomainModuleAssemblySnapshots([
      this.storageAssembly,
      ...(this.gatewayAssembly ? [this.gatewayAssembly] : []),
      ...[...this.runtimes.values()].map(runtime => runtime.getModuleAssemblySnapshot()),
    ]);
  }

  bindAgentGateway(agentGateway: CronAgentGatewayPort, binding?: { moduleAssembly?: DomainModuleAssemblySnapshot }): void {
    this.assertAccepting();
    if (this.agentGateway) {
      throw new Error("CronManager.bindAgentGateway already called.");
    }
    const records = domainModuleAssembly({ moduleId: "CronManagerGatewayBinding", implementation: this,
      scope: this.moduleAssembly.find(record => record.moduleId === "CronManager")!.scope, methods: ["bindAgentGateway"],
      dependencies: [{ port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }],
      state: [], entities: [], lifecycle: { activate: "bind once before start", ready: "original facade validated",
        stopAccepting: "manager stop", drain: "project runtime owners", dispose: "facade borrowed", rollback: "no assignment before validation" } });
    const gatewayAssembly = bindDomainGatewayAssembly(records, this,
      { port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }, binding?.moduleAssembly);
    combineDomainModuleAssemblySnapshots([this.getModuleAssemblySnapshot(), gatewayAssembly]);
    this.gatewayAssembly = gatewayAssembly;
    this.agentGateway = agentGateway;
  }

  /** @deprecated Use bindAgentGateway; the parameter is intentionally only the turn facade. */
  bindGateway(agentGateway: CronAgentGatewayPort): void {
    this.bindAgentGateway(agentGateway);
  }

  async start(): Promise<void> {
    this.assertAccepting();
    this.getModuleAssemblySnapshot();
    if (!this.config.enabled) {
      this.options.logger?.info("cron disabled in config; manager is a no-op.");
      return;
    }
    if (!this.agentGateway) {
      throw new Error("CronManager.start called before bindAgentGateway.");
    }
    await this.cronStorageProvider.migrateLegacy({
      pilotHome: this.pilotHome,
      logger: this.options.logger,
    });
    this.started = true;
    const projectKeys = await this.cronStorageProvider.listProjectKeys({
      pilotHome: this.pilotHome,
      logger: this.options.logger,
    });
    for (const projectKey of projectKeys) {
      await this.ensureRuntime(projectKey);
    }
    this.options.logger?.info("cron manager started", { projectCount: this.runtimes.size });
  }

  stop(): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.stopping = true;
    this.started = false;
    return this.stopPromise = this.drain();
  }

  private async drain(): Promise<void> {
    const stopped = Promise.allSettled([...this.runtimes.values()].map(runtime => {
      try { return runtime.stop(); } catch (error) { return Promise.reject(error); }
    }));
    await Promise.all([...this.starting.values()].map((pending) => pending.catch((caughtError: unknown) => { logCaughtError("src/cron/runtime/CronManager.ts:107 CronManager.stop", caughtError, {  }, { logger: this.options.logger }); return undefined; })));
    const results = await stopped;
    this.runtimes.clear();
    this.starting.clear();
    this.registered.clear();
    this.activated.clear();
    const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason);
    if (errors.length) throw new AggregateError(errors, "Cron project shutdown failed.");
  }

  async createTask(input: CronCreateInput): Promise<CronCreateResult> {
    const command = structuredClone(input);
    const projectKey = requireProjectKey(command.projectKey);
    const runtime = await this.ensureRuntime(projectKey);
    return runtime.createTask({ ...command, projectKey });
  }

  async listTasks(input: CronListInput = {}): Promise<CronListResult> {
    const command = { projectKey: input.projectKey, includeHistory: input.includeHistory, limit: input.limit };
    if (command.projectKey) {
      const runtime = await this.ensureRuntime(command.projectKey);
      return runtime.listTasks(command);
    }
    const tasks: CronTask[] = [];
    const runs: CronRunRecord[] = [];
    for (const runtime of this.runtimes.values()) {
      // Completion order can differ from startedAt, so truncate only after the global sort.
      const result = await runtime.listTasks(command.includeHistory ? { ...command, limit: Infinity } : command);
      tasks.push(...result.tasks);
      if (result.recentRuns) runs.push(...result.recentRuns);
    }
    const result: CronListResult = {
      tasks: tasks.sort((left, right) => (left.nextRunAt ?? "").localeCompare(right.nextRunAt ?? "")),
    };
    if (command.includeHistory) {
      result.recentRuns = runs
        .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
        .slice(0, command.limit ?? 50);
    }
    return result;
  }

  async updateTask(input: CronUpdateInput): Promise<CronUpdateResult> {
    const command = structuredClone(input);
    const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
    if (!runtime) return { updated: false, reason: "not_found" };
    return runtime.updateTask(command);
  }

  async deleteTask(input: CronDeleteInput): Promise<CronDeleteResult> {
    this.assertAccepting();
    const command = { taskId: input.taskId, projectKey: input.projectKey, stopRunning: input.stopRunning };
    const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
    if (!runtime) return { deleted: false };
    return runtime.deleteTask(command);
  }

  async stopTask(input: CronStopInput): Promise<CronStopResult> {
    const command = { taskId: input.taskId, runId: input.runId, projectKey: input.projectKey };
    const runtime = await this.resolveStopRuntime(command);
    if (!runtime) {
      return { stopped: false, taskId: command.taskId, runId: command.runId };
    }
    return runtime.stopTask(command);
  }

  async runTaskNow(input: CronRunNowInput): Promise<CronRunNowResult> {
    this.assertAccepting();
    const command = { taskId: input.taskId, projectKey: input.projectKey };
    const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
    if (!runtime) return { started: false, reason: "not_found" };
    return runtime.runTaskNow(command);
  }

  /** Public for tests; runs one scheduler tick for one or all loaded projects. */
  async runTickOnce(projectKey?: string): Promise<void> {
    this.assertAccepting();
    if (projectKey) {
      await (await this.ensureRuntime(projectKey)).runTickOnce();
      return;
    }
    for (const runtime of this.runtimes.values()) {
      await runtime.runTickOnce();
    }
  }

  private async ensureRuntime(projectKeyInput: string): Promise<CronRuntime> {
    this.assertAccepting();
    const projectKey = resolve(projectKeyInput);
    const existing = this.runtimes.get(projectKey);
    if (existing) {
      await this.initializeRuntime(projectKey, existing);
      return existing;
    }

    const runtime = new CronRuntime({
      entityObservationSink: this.options.entityObservationSink,
      config: this.config,
      pilotHome: this.pilotHome,
      projectKey,
      sessionOverrides: this.options.sessionOverrides,
      now: this.options.now,
      uuid: this.options.uuid,
      logger: this.options.logger,
      telemetry: this.options.telemetry,
      onResultDelivery: this.options.onResultDelivery,
      onTurnEvent: this.options.onTurnEvent,
      activeRunCount: () => this.activeRunCount(),
      cronStorageProvider: this.cronStorageProvider,
      moduleAssembly: this.options.moduleAssembly,
      skipToolCreation: true,
    });
    if (this.agentGateway) runtime.bindAgentGateway(this.agentGateway, { moduleAssembly: this.gatewayAssembly });
    this.runtimes.set(projectKey, runtime);
    await this.initializeRuntime(projectKey, runtime);
    return runtime;
  }

  private initializeRuntime(projectKey: string, runtime: CronRuntime): Promise<void> {
    const existing = this.starting.get(projectKey);
    if (existing) return existing;
    // Publish the whole registration/activation attempt before invoking the provider.
    const pending = Promise.resolve().then(async () => {
      this.getModuleAssemblySnapshot();
      if (!this.registered.has(projectKey)) {
        await this.cronStorageProvider.recordProjectKey({ pilotHome: this.pilotHome, projectKey });
        this.registered.add(projectKey);
      }
      this.assertAccepting();
      if (this.started && !this.activated.has(projectKey)) {
        await runtime.start();
        this.activated.add(projectKey);
      }
    }).finally(() => this.starting.delete(projectKey));
    this.starting.set(projectKey, pending);
    return pending;
  }

  private activeRunCount(): number {
    let count = 0;
    for (const runtime of this.runtimes.values()) {
      count += runtime.getPendingRunCount();
    }
    return count;
  }

  private async resolveTaskRuntime(
    taskId: string,
    projectKey?: string,
  ): Promise<CronRuntime | undefined> {
    this.assertAccepting();
    if (projectKey) {
      const runtime = await this.ensureRuntime(projectKey);
      return (await runtime.listTasks()).tasks.some((task) => task.taskId === taskId)
        ? runtime
        : undefined;
    }
    const matches: CronRuntime[] = [];
    for (const runtime of this.runtimes.values()) {
      if ((await runtime.listTasks()).tasks.some((task) => task.taskId === taskId)) {
        matches.push(runtime);
      }
    }
    if (matches.length > 1) {
      throw new Error(`Cron task id is ambiguous across projects: ${taskId}`);
    }
    return matches[0];
  }

  private async resolveStopRuntime(input: CronStopInput): Promise<CronRuntime | undefined> {
    this.assertAccepting();
    if (input.projectKey) {
      return this.ensureRuntime(input.projectKey);
    }
    const matches: CronRuntime[] = [];
    for (const runtime of this.runtimes.values()) {
      const tasks = (await runtime.listTasks()).tasks;
      if (tasks.some((task) =>
        (input.taskId && task.taskId === input.taskId)
        || (input.runId && task.lastRunId === input.runId))) {
        matches.push(runtime);
      }
    }
    if (matches.length > 1) {
      throw new Error(`Cron run identifier is ambiguous across projects: ${input.runId ?? input.taskId}`);
    }
    return matches[0];
  }

  private assertAccepting(): void {
    if (this.stopping) throw new Error("Cron manager is draining.");
  }
}

export function createCronManager(options: CreateCronManagerOptions): CronManager {
  return new CronManager(options);
}

function requireProjectKey(projectKey: string | undefined): string {
  if (!projectKey?.trim()) {
    throw new Error("Cron task creation requires a projectKey.");
  }
  return resolve(projectKey);
}
