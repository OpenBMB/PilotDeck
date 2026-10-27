import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindDomainGatewayAssembly, combineDomainModuleAssemblySnapshots, domainModuleAssemblySnapshot,
  type DomainDependency, type DomainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { validateModuleAssembly } from "../../composition/moduleAssembly.js";
import { bindNativeAutomationStorageAssembly } from '../../always-on/runtime/NativeAutomationStorageAssembly.js';
import { RuntimeObservation, type RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";
import { resolve } from "node:path";
import {
  SessionConfigOverrides,
  UNATTENDED_SESSION_EXCLUDED_TOOLS,
} from "../../always-on/runtime/SessionConfigOverrides.js";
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
  CronStopInput,
  CronStopResult,
  CronTask,
  CronResultDeliveryHandler,
  CronUpdateInput,
  CronUpdateResult,
} from "../protocol/types.js";
import { resolveCronPaths, type CronPaths } from "../storage/CronPaths.js";
import { isValidCronTimezone, resolveCronTimezone } from "../CronTimezone.js";
import { createCronToolDefinitions } from "../tool/createCronToolDefinitions.js";
import { CronFire, type CronActiveRun, type CronTurnEventHandler } from "./CronFire.js";
import { computeNextRunAt, CRON_SCHEDULE_COMPUTATION_VERSION } from "./CronSchedule.js";
import { CronScheduler } from "./CronScheduler.js";
import type { TelemetryClient } from "../../telemetry/index.js";
import type { CronControlPort } from "./CronControlPort.js";
import type { CronAgentGatewayPort } from "./CronAgentGatewayPort.js";
import {
  createNativeCronProjectStorageProvider,
  type CronProjectStorageProvider,
  type CronTaskStorePort,
} from "./CronProjectStorageProvider.js";

export type CronRuntimeLogger = {
  info: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
};

export type CreateCronRuntimeOptions = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  entityObservationSink?: RuntimeObservationSink;
  config: CronConfig;
  pilotHome: string;
  projectKey: string;
  now?: () => Date;
  uuid?: () => string;
  logger?: CronRuntimeLogger;
  /** Compatibility injection for direct tests. Application composition uses cronStorageProvider. */
  store?: CronTaskStorePort;
  /** Application-selected provider for project Cron records and restart discovery. */
  cronStorageProvider?: CronProjectStorageProvider;
  telemetry?: TelemetryClient;
  sessionOverrides?: SessionConfigOverrides;
  activeRunCount?: () => number;
  skipToolCreation?: boolean;
  onResultDelivery?: CronResultDeliveryHandler;
  onTurnEvent?: CronTurnEventHandler;
};

const STDERR_LOGGER: CronRuntimeLogger = {
  info: (message, data) => { logCaughtError(message, data?.error, data, { expected: true }); },
  warn: (message, data) => { logCaughtError(message, data?.error, data); },
};

/** Native project-scoped provider for CronControlPort plus scheduler ownership. */
export class CronRuntime implements CronControlPort {
  readonly moduleAssembly;
  private readonly assemblyDependencies: readonly DomainDependency[];
  private readonly storageAssembly: DomainModuleAssemblySnapshot;
  private gatewayAssembly?: DomainModuleAssemblySnapshot;
  readonly config: CronConfig;
  readonly projectKey: string;
  readonly paths: CronPaths;

  private readonly store: CronTaskStorePort;
  private readonly now: () => Date;
  private readonly uuid: () => string;
  private readonly logger: CronRuntimeLogger;
  private readonly telemetry?: TelemetryClient;
  private readonly onResultDelivery?: CronResultDeliveryHandler;
  private readonly onTurnEvent?: CronTurnEventHandler;
  private readonly sessionOverrides: SessionConfigOverrides;
  private readonly tools: PilotDeckToolDefinition[];
  private readonly activeRuns = new Map<string, CronActiveRun>();
  private readonly pendingControls = new Set<Promise<unknown>>();
  private readonly sharedActiveRunCount?: () => number;
  private agentGateway?: CronAgentGatewayPort;
  private fire?: CronFire;
  private scheduler?: CronScheduler;
  private starting?: Promise<void>;
  private started = false;
  private stopping = false;
  private stopPromise?: Promise<void>;
  private readonly entityObservationSink?: RuntimeObservationSink;

  constructor(options: CreateCronRuntimeOptions) {
    const provider = options.cronStorageProvider ?? createNativeCronProjectStorageProvider();
    const producers = combineDomainModuleAssemblySnapshots([
      ...(options.moduleAssembly ? [options.moduleAssembly] : []),
      ...(!options.store && provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : []),
    ]);
    if (!options.store && typeof provider.create !== "function") throw new TypeError("CronProjectStorageProvider requires method create.");
    this.entityObservationSink = options.entityObservationSink;
    this.config = options.config;
    this.projectKey = resolve(options.projectKey);
    const storage = options.store
      ? {
          paths: resolveCronPaths({ pilotHome: options.pilotHome, projectKey: this.projectKey }),
          taskStore: options.store,
        }
      : provider.create({
          pilotHome: options.pilotHome,
          projectKey: this.projectKey,
        });
    this.paths = storage.paths;
    this.store = storage.taskStore;
    this.assemblyDependencies = [...(options.store ? [] : [{ port: "CronProjectStorageProvider", value: provider, methods: ["create"] }]),
      { port: "CronTaskStorePort", value: this.store, methods: ["listTasks", "putTask", "updateTask", "deleteTask", "appendRun", "listRuns", "appendRunEvent"] }];
    const assembly = domainModuleAssembly({ moduleId: "CronControlPort", implementation: this, scope: { kind: "project", id: this.projectKey }, methods: ["createTask", "listTasks", "updateTask", "deleteTask", "stopTask", "runTaskNow", "start", "stop"],
      dependencies: this.assemblyDependencies,
      state: [{ entity: "cron.task", field: "schedule and status", kind: "authority", source: "CronTaskStorePort", revision: "task revision", persistenceOwner: "project storage provider" }], entities: ["cron.task", "cron.run"],
      lifecycle: { activate: "bindAgentGateway then start", ready: "recover interrupted runs", stopAccepting: "stop sets stopping and closes fire", drain: "scheduler stop then original fire promises", dispose: "close task sessions after drain", rollback: "storage provider owns partial acquisition" } });
    const selectedStore = assembly.find(record => record.contract === "CronTaskStorePort")!;
    const hasExecutionLock = typeof this.store.withTaskExecutionLock === "function";
    this.moduleAssembly = validateModuleAssembly(assembly.map(record => record === selectedStore ? {
      ...record, provides: record.provides.map(port => ({ ...port,
        methods: [...port.methods, ...(hasExecutionLock ? ["withTaskExecutionLock"] : [])],
        capabilities: hasExecutionLock ? ["withTaskExecutionLock"] : [],
      })),
    } : record.moduleId === "CronControlPort" ? { ...record, optionalCapabilities: [{
      providerId: selectedStore.instanceId, port: "CronTaskStorePort", capability: "withTaskExecutionLock",
      defaultBehavior: "Without execution ownership locking, local execution continues but running tasks are retained on cleanup and startup recovery cannot establish cross-process ownership. No multiwriter execution guarantee.",
    }] } : record));
    this.storageAssembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this, this.assemblyDependencies),
      [producers,
        ...('moduleAssembly' in storage && storage.moduleAssembly ? [storage.moduleAssembly] : [])]);
    this.moduleAssembly = this.storageAssembly.records;
    this.now = options.now ?? (() => new Date());
    this.uuid = options.uuid ?? randomUUID;
    this.logger = options.logger ?? STDERR_LOGGER;
    this.telemetry = options.telemetry;
    this.onResultDelivery = options.onResultDelivery;
    this.onTurnEvent = options.onTurnEvent;
    this.sessionOverrides = options.sessionOverrides ?? new SessionConfigOverrides();
    this.sharedActiveRunCount = options.activeRunCount;
    this.tools = options.skipToolCreation ? [] : createCronToolDefinitions(this);
  }

  getTools(): PilotDeckToolDefinition[] {
    if (!this.config.enabled) return [];
    return [...this.tools];
  }

  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot {
    return combineDomainModuleAssemblySnapshots([this.storageAssembly,
      ...(this.gatewayAssembly ? [this.gatewayAssembly] : [])]);
  }

  bindAgentGateway(agentGateway: CronAgentGatewayPort, binding?: { moduleAssembly?: DomainModuleAssemblySnapshot }): void {
    const records = domainModuleAssembly({ moduleId: "CronAgentGatewayBinding", implementation: this, scope: { kind: "project", id: this.projectKey }, methods: ["bindAgentGateway"],
      dependencies: [{ port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }], state: [], entities: [],
      lifecycle: { activate: "bind once", ready: "gateway methods validated before fire/scheduler", stopAccepting: "runtime.stop", drain: "fire.drain", dispose: "gateway remains borrowed", rollback: "no assignment before validation" } });
    if (this.agentGateway) {
      throw new Error("CronRuntime.bindAgentGateway already called.");
    }
    const gatewayAssembly = bindDomainGatewayAssembly(records, this,
      { port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }, binding?.moduleAssembly);
    combineDomainModuleAssemblySnapshots([this.getModuleAssemblySnapshot(), gatewayAssembly]);
    this.gatewayAssembly = gatewayAssembly;
    this.agentGateway = agentGateway;
    this.fire = new CronFire({
      entityObservationSink: this.entityObservationSink,
      gateway: agentGateway,
      store: this.store,
      now: this.now,
      logger: this.logger,
      registerActiveRun: (run) => this.registerActiveRun(run),
      unregisterActiveRun: (runId) => this.unregisterActiveRun(runId),
      getActiveRun: (runId) => this.activeRuns.get(runId),
      runTimeoutMs: this.config.runTimeoutMinutes * 60_000,
      defaultTimezone: this.config.timezone,
      releaseTaskSession: (task) => this.releaseTaskSession(task),
      onResultDelivery: this.onResultDelivery,
      onTurnEvent: this.onTurnEvent,
      onPhaseEvent: (event) => {
        this.telemetry?.trackFeatureLoopStage({
          module: "cron_job",
          loopStage: "module_event",
          outcome: event.phase === "cron_failed" ? "failed" : "success",
          sessionId: event.runId,
          metadata: {
            phase: event.phase,
            runId: event.runId,
            taskId: event.taskId,
            title: event.title,
          },
        });
        if (event.error) {
          this.telemetry?.trackError(event.error.message, {
            module: "cron_job",
            loopStage: "loop_end",
            errorCategory: "loop_error",
            code: event.error.code,
            sessionId: event.runId,
            metadata: {
              taskId: event.taskId,
              phase: event.phase,
            },
          });
        }
      },
    });
    this.scheduler = new CronScheduler({
      config: this.config,
      store: this.store,
      fire: this.fire,
      uuid: this.uuid,
      now: this.now,
      logger: this.logger,
      activeRunCount: () => this.sharedActiveRunCount?.() ?? this.getPendingRunCount(),
    });
  }

  /** @deprecated Use bindAgentGateway; the parameter is intentionally only the turn facade. */
  bindGateway(agentGateway: CronAgentGatewayPort): void {
    this.bindAgentGateway(agentGateway);
  }

  start(): Promise<void> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining."));
    if (this.starting) return this.starting;
    if (this.started) return Promise.resolve();
    this.starting = Promise.resolve().then(() => this.initialize()).finally(() => {
      this.starting = undefined;
    });
    return this.starting;
  }

  private async initialize(): Promise<void> {
    this.assertAccepting();
    this.getModuleAssemblySnapshot();
    if (!this.config.enabled) {
      this.logger.info("cron disabled in config; runtime is a no-op.");
      return;
    }
    if (!this.scheduler) {
      throw new Error("CronRuntime.start called before bindGateway.");
    }
    await this.migrateLegacyTaskSessions();
    this.assertAccepting();
    await this.recoverInterruptedRuns();
    this.assertAccepting();
    await this.prepareTaskSessions();
    this.assertAccepting();
    await this.scheduler.start();
    this.assertAccepting();
    this.started = true;
    this.logger.info("cron runtime started", { projectKey: this.projectKey });
  }

  stop(): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.stopping = true;
    this.fire?.stopAccepting();
    this.stopPromise = this.finishStop();
    return this.stopPromise;
  }

  private async finishStop(): Promise<void> {
    const failures: unknown[] = [];
    const settle = async (operation: () => unknown): Promise<void> => {
      try {
        await operation();
      } catch (error) {
        failures.push(error);
      }
    };
    const schedulerStop = settle(() => this.scheduler?.stop());
    if (this.agentGateway) {
      const activeRuns = [...this.activeRuns.values()];
      for (const active of activeRuns) {
        active.stopRequested = true;
      }
      await Promise.all(
        activeRuns.map((active) =>
          Promise.resolve().then(() => this.agentGateway!
            .abortTurn({ sessionKey: active.sessionKey, runId: active.runId, reason: "system:cron_shutdown" }))
            .catch((caughtError: unknown) => { logCaughtError("src/cron/runtime/CronRuntime.ts:206 CronRuntime.stop", caughtError, {  }, { logger: this.logger }); return undefined; }),
        ),
      );
    }
    await schedulerStop;
    await settle(() => this.fire?.drain());
    await this.starting?.catch(() => undefined);
    await Promise.allSettled([...this.pendingControls]);
    await settle(async () => {
      const tasks = await this.store.listTasks();
      const releases = await Promise.allSettled(tasks.map((task) => this.withTaskExecutionLock(task.taskId, async () => {
        const current = (await this.store.listTasks()).find(current => current.taskId === task.taskId);
        // The native execution lock excludes live owners even if terminal persistence failed.
        if (current && (current.status !== "running" || this.store.withTaskExecutionLock)) {
          await this.releaseTaskSession(current);
        }
      })));
      for (const result of releases) {
        if (result.status === "rejected") failures.push(result.reason);
      }
    });
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Cron runtime shutdown failed.");
  }

  getActiveRunCount(): number {
    return this.activeRuns.size;
  }

  getPendingRunCount(): number {
    return this.fire?.getPendingRunCount() ?? 0;
  }

  createTask(input: CronCreateInput): Promise<CronCreateResult> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = structuredClone(input);
      return this.trackControl(() => this.createTaskAt(command, this.now()));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async createTaskAt(input: CronCreateInput, now: Date): Promise<CronCreateResult> {
    this.assertAccepting();
    if (!this.config.enabled) {
      throw new Error("Cron is disabled. Enable it in pilotdeck.yaml to create tasks.");
    }
    const taskId = this.uuid();
    const sessionKey = buildCronSessionKey(taskId);
    const schedule = normalizeSchedule(input, this.config.timezone, now);
    const timezone = schedule.type === "cron"
      ? schedule.timezone
      : input.timezone ?? this.config.timezone;
    const nextRunAt = computeNextRunAt(schedule, now, timezone);
    if (!nextRunAt) {
      throw new Error("Cron schedule does not produce a valid future run time.");
    }
    if (schedule.type === "once" && nextRunAt.getTime() < now.getTime()) {
      throw new Error("One-time Cron tasks must be scheduled in the future.");
    }
    const task: CronTask = {
      schemaVersion: 1,
      taskId,
      message: input.message,
      schedule,
      status: "scheduled",
      sessionKey,
      channelKey: "cron",
      originSessionKey: input.sessionKey,
      originChannelKey: input.channelKey,
      // Session-scoped callers should pass the originating project explicitly.
      // Keep the runtime root only as a compatibility fallback for direct callers.
      projectKey: input.projectKey ?? this.projectKey,
      mode: input.mode,
      timezone,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      nextRunAt: nextRunAt.toISOString(),
      revision: 0,
      scheduleComputationVersion: schedule.type === "cron" ? CRON_SCHEDULE_COMPUTATION_VERSION : undefined,
    };
    this.registerTaskSession(task);
    try {
      await this.store.putTask(task);
    } catch (error) {
      logCaughtError("src/cron/runtime/CronRuntime.ts:262 CronRuntime.createTask", error, { sessionKey: sessionKey, taskId: taskId, projectKey: input.projectKey }, { logger: this.logger });
      await this.releaseTaskSession(task);
      throw error;
    }
    try {
      this.telemetry?.trackFeatureLoopStage({
        module: "cron_job",
        loopStage: "module_event",
        outcome: "success",
        sessionId: sessionKey,
        metadata: {
          phase: "task_created",
          taskId,
          scheduleType: schedule.type,
        },
      });
    } catch (error) {
      logCaughtError("cron.task-created-observer", error, { taskId, sessionKey }, { logger: this.logger });
    }
    this.scheduler?.poke();
    this.observeTask(task, "created");
    return { task };
  }

  async listTasks(input: CronListInput = {}): Promise<CronListResult> {
    const { includeHistory, limit } = input;
    const tasks = await this.store.listTasks();
    const result: CronListResult = { tasks };
    if (includeHistory) {
      result.recentRuns = await this.store.listRuns(limit ?? 50);
    }
    return result;
  }

  updateTask(input: CronUpdateInput): Promise<CronUpdateResult> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = structuredClone(input);
      return this.trackControl(() => this.updateTaskInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async updateTaskInternal(input: CronUpdateInput): Promise<CronUpdateResult> {
    this.assertAccepting();
    if (!this.config.enabled) {
      throw new Error("Cron is disabled. Enable it in pilotdeck.yaml to update tasks.");
    }
    if (typeof input.projectKey !== "string" || !input.projectKey.trim() || !this.matchesProject(input.projectKey)) {
      return { updated: false, reason: "not_found" };
    }
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) {
      throw new Error("Cron task expectedRevision must be a non-negative integer.");
    }
    if (typeof input.message !== "string" || !input.message.trim()) {
      throw new Error("Cron task message is required.");
    }
    if (input.timezone !== undefined && (typeof input.timezone !== "string" || !isValidCronTimezone(input.timezone))) {
      throw new Error(`Invalid Cron timezone: ${input.timezone}`);
    }

    const now = this.now();
    const schedule = normalizeSchedule(input, this.config.timezone, now);
    const timezone = schedule.type === "cron"
      ? schedule.timezone
      : input.timezone ?? this.config.timezone;
    const nextRunAt = computeNextRunAt(schedule, now, timezone);
    if (!nextRunAt) {
      throw new Error("Cron schedule does not produce a valid future run time.");
    }
    if (schedule.type === "once" && nextRunAt.getTime() < now.getTime()) {
      throw new Error("One-time Cron tasks must be scheduled in the future.");
    }

    let reason: Extract<CronUpdateResult, { updated: false }>["reason"] | undefined;
    const updated = await this.store.updateTask(input.taskId, (current) => {
      const currentProjectKey = current.projectKey?.trim() ? resolve(current.projectKey) : this.projectKey;
      if (currentProjectKey !== this.projectKey || currentProjectKey !== resolve(input.projectKey)) {
        reason = "not_found";
        return current;
      }
      if (current.status !== "scheduled") {
        reason = "running";
        return current;
      }
      if ((current.revision ?? 0) !== input.expectedRevision) {
        reason = "conflict";
        return current;
      }
      return {
        ...current,
        message: input.message,
        schedule,
        timezone,
        nextRunAt: nextRunAt.toISOString(),
        updatedAt: now.toISOString(),
        revision: (current.revision ?? 0) + 1,
        scheduleComputationVersion: schedule.type === "cron" ? CRON_SCHEDULE_COMPUTATION_VERSION : undefined,
      };
    });

    if (!updated) return { updated: false, reason: "not_found" };
    if (reason) return { updated: false, reason };
    this.scheduler?.poke();
    this.observeTask(updated, "updated");
    return { updated: true, task: updated };
  }

  deleteTask(input: CronDeleteInput): Promise<CronDeleteResult> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = { taskId: input.taskId, projectKey: input.projectKey, stopRunning: input.stopRunning };
      return this.trackControl(() => this.deleteTaskInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async deleteTaskInternal(input: CronDeleteInput): Promise<CronDeleteResult> {
    this.assertAccepting();
    let stoppedRunId: string | undefined;
    if (input.stopRunning) {
      const stopped = await this.stopTaskInternal({ taskId: input.taskId });
      stoppedRunId = stopped.runId;
    }
    const deleted = await this.store.deleteTask(input.taskId);
    if (deleted) {
      await this.releaseTaskSessionById(input.taskId);
    }
    this.scheduler?.poke();
    return { deleted, stoppedRunId };
  }

  stopTask(input: CronStopInput): Promise<CronStopResult> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = { taskId: input.taskId, runId: input.runId, projectKey: input.projectKey };
      return this.trackControl(() => this.stopTaskInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async stopTaskInternal(input: CronStopInput): Promise<CronStopResult> {
    this.assertAccepting();
    const active = this.findActiveRun(input);
    if (!active || !this.agentGateway) {
      return { stopped: false, taskId: input.taskId, runId: input.runId };
    }
    active.stopRequested = true;
    await this.agentGateway.abortTurn({ sessionKey: active.sessionKey, runId: active.runId });
    await this.fire?.waitFor(active.runId);
    let deletedOneTimeTask = false;
    if (active.scheduleType === "once") {
      deletedOneTimeTask = !(await this.store.listTasks()).some(task => task.taskId === active.taskId);
    }
    this.scheduler?.poke();
    return {
      stopped: true,
      taskId: active.taskId,
      runId: active.runId,
      deletedOneTimeTask,
    };
  }

  runTaskNow(input: CronRunNowInput): Promise<CronRunNowResult> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    try {
      const command = { taskId: input.taskId, projectKey: input.projectKey };
      return this.trackControl(() => this.runTaskNowInternal(command));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private async runTaskNowInternal(input: CronRunNowInput): Promise<CronRunNowResult> {
    this.assertAccepting();
    const tasks = await this.store.listTasks();
    const task = tasks.find((t) => t.taskId === input.taskId);
    if (!task) return { started: false, reason: "not_found" };
    if (task.status !== "scheduled") return { started: false, reason: "already_running", taskId: task.taskId };

    const now = this.now();
    const created = await this.createTaskAt({
      message: task.message,
      schedule: { type: "once", runAt: now.toISOString() },
      projectKey: task.projectKey,
      sessionKey: task.originSessionKey,
      channelKey: task.originChannelKey,
      mode: task.mode,
    }, now);
    return { started: true, taskId: created.task.taskId };
  }

  runTickOnce(): Promise<void> {
    this.assertAccepting();
    if (!this.config.enabled) return Promise.resolve();
    if (!this.scheduler) {
      throw new Error("CronRuntime.runTickOnce called before bindGateway.");
    }
    return this.scheduler.runTickOnce();
  }

  private registerActiveRun(run: CronActiveRun): void {
    this.activeRuns.set(run.runId, run);
  }

  private assertAccepting(): void {
    if (this.stopping) throw new Error("Cron runtime is draining or stopped.");
  }

  private trackControl<T>(action: () => Promise<T>): Promise<T> {
    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));
    const pending = Promise.resolve().then(action);
    this.pendingControls.add(pending);
    void pending.then(() => this.pendingControls.delete(pending), () => this.pendingControls.delete(pending));
    return pending;
  }

  private observeTask(task: CronTask, action: string): void {
    const observation = this.entityObservationSink ? new RuntimeObservation({ projectId: this.projectKey, sessionId: task.sessionKey }, this.entityObservationSink) : RuntimeObservation.current();
    observation?.record("mutation", "cron.task.changed", { entityChange: {
      entity: { type: "cron.task", id: task.taskId, owner: "cron", scope: "project" }, action, phase: task.status === "result_unknown" ? "result_unknown" : "confirmed", afterRevision: task.revision,
    } });
  }

  private unregisterActiveRun(runId: string): CronActiveRun | undefined {
    const run = this.activeRuns.get(runId);
    this.activeRuns.delete(runId);
    return run;
  }

  private findActiveRun(input: CronStopInput): CronActiveRun | undefined {
    for (const run of this.activeRuns.values()) {
      if (input.runId && run.runId !== input.runId) {
        continue;
      }
      if (input.taskId && run.taskId !== input.taskId) {
        continue;
      }
      if (!input.runId && !input.taskId) {
        continue;
      }
      return run;
    }
    return undefined;
  }

  private matchesProject(projectKey: string): boolean {
    return resolve(projectKey) === this.projectKey;
  }

  private async migrateLegacyTaskSessions(): Promise<void> {
    const tasks = await this.store.listTasks();
    let migratedCount = 0;
    for (const task of tasks) {
      const nextSessionKey = buildCronSessionKey(task.taskId);
      if (task.sessionKey === nextSessionKey && task.channelKey === "cron") {
        continue;
      }
      await this.withTaskExecutionLock(task.taskId, async () => {
        let prior: CronTask | undefined;
        await this.store.updateTask(task.taskId, current => {
          if (current.status === "running"
            || (current.sessionKey === nextSessionKey && current.channelKey === "cron")) return current;
          prior = current;
          return { ...current, sessionKey: nextSessionKey, channelKey: "cron",
            revision: (current.revision ?? 0) + 1, updatedAt: this.now().toISOString() };
        });
        if (!prior) return;
        migratedCount += 1;
        this.sessionOverrides.delete(prior.sessionKey);
        await this.agentGateway
          ?.closeSession({ sessionKey: prior.sessionKey, reason: "cron/legacy-session-migrated" })
          .catch((caughtError: unknown) => { logCaughtError("cron.legacy-session-close", caughtError, { taskId: task.taskId }, { logger: this.logger }); });
      });
    }
    if (migratedCount > 0) {
      this.logger.info("cron runtime migrated legacy task sessions", { migratedCount });
    }
  }

  private registerTaskSession(task: CronTask): void {
    this.sessionOverrides.set(task.sessionKey, {
      permissionMode: "bypassPermissions",
      bypassAvailable: true,
      canPrompt: false,
      excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS],
    });
  }

  private async prepareTaskSessions(): Promise<void> {
    const tasks = await this.store.listTasks();
    for (const task of tasks) {
      this.assertAccepting();
      await this.withTaskExecutionLock(task.taskId, async () => {
        const current = (await this.store.listTasks()).find(current => current.taskId === task.taskId);
        if (!current || current.status === "running") return;
        this.registerTaskSession(current);
        await this.agentGateway
          ?.closeSession({ sessionKey: current.sessionKey, reason: "cron/unattended-policy-refresh" })
          .catch((caughtError: unknown) => { logCaughtError("cron.prepare-task-session", caughtError, { taskId: task.taskId }, { logger: this.logger }); });
      });
    }
  }

  private async releaseTaskSession(task: CronTask): Promise<void> {
    this.sessionOverrides.delete(task.sessionKey);
    await this.agentGateway
      ?.closeSession({ sessionKey: task.sessionKey, reason: "cron/task-finished" })
      .catch((caughtError: unknown) => { logCaughtError("src/cron/runtime/CronRuntime.ts:489 CronRuntime.releaseTaskSession", caughtError, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.logger }); return undefined; });
  }

  private async releaseTaskSessionById(taskId: string): Promise<void> {
    const sessionKey = buildCronSessionKey(taskId);
    this.sessionOverrides.delete(sessionKey);
    await this.agentGateway
      ?.closeSession({ sessionKey, reason: "cron/task-removed" })
      .catch((caughtError: unknown) => { logCaughtError("src/cron/runtime/CronRuntime.ts:497 CronRuntime.releaseTaskSessionById", caughtError, { sessionKey: sessionKey, taskId: taskId }, { logger: this.logger }); return undefined; });
  }

  private async recoverInterruptedRuns(): Promise<void> {
    const now = this.now();
    const tasks = await this.store.listTasks();
    let recoveredCount = 0;

    for (const snapshot of tasks) {
      if (snapshot.status !== "running") continue;
      await this.withTaskExecutionLock(snapshot.taskId, async () => {
        const task = (await this.store.listTasks()).find(task => task.taskId === snapshot.taskId);
        if (!task || task.status !== "running") return;
        recoveredCount += 1;
        const terminalRun = (await this.store.listRuns(Number.MAX_SAFE_INTEGER))
          .find(run => run.runId === task.lastRunId && run.finishedAt && run.outcome);
        if (task.lastRunId && !terminalRun) {
          const startedAt = Number.isNaN(new Date(task.updatedAt).getTime())
            ? now.toISOString()
            : task.updatedAt;
          await this.store.appendRun({
            schemaVersion: 1,
            runId: task.lastRunId,
            taskId: task.taskId,
            sessionKey: task.sessionKey,
            projectKey: task.projectKey,
            startedAt,
            finishedAt: now.toISOString(),
            outcome: "result_unknown",
            error: {
              code: "cron_run_interrupted",
              message: "Cron run was interrupted before the runtime restarted.",
            },
          });
        }

        const prior = (await this.store.listRuns(Number.MAX_SAFE_INTEGER)).find(run => run.runId === task.lastRunId);
        if (!prior || prior.outcome === "result_unknown") {
          await this.store.updateTask(task.taskId, current => matchesRecoverySnapshot(current, task)
            ? { ...current, status: "result_unknown", updatedAt: now.toISOString() }
            : current);
          return;
        }
        if (task.schedule.type === "once") {
          let deleted = false;
          await this.store.updateTask(task.taskId, current => {
            if (!matchesRecoverySnapshot(current, task)) return current;
            deleted = true;
            return undefined;
          });
          if (deleted) await this.releaseTaskSession(task);
          return;
        }

        const timezone = resolveCronTimezone(
          task.schedule.timezone,
          task.timezone,
          this.config.timezone,
        );
        const schedule = { ...task.schedule, timezone };
        await this.store.updateTask(task.taskId, current => matchesRecoverySnapshot(current, task) ? {
          ...current,
          schedule,
          timezone,
          status: "scheduled",
          nextRunAt: computeNextRunAt(schedule, now, timezone)?.toISOString(),
          revision: (task.revision ?? 0) + 1,
          scheduleComputationVersion: CRON_SCHEDULE_COMPUTATION_VERSION,
          updatedAt: now.toISOString(),
        } : current);
      });
    }

    if (recoveredCount > 0) {
      this.logger.warn("cron runtime recovered interrupted runs", { recoveredCount });
    }
  }

  private async withTaskExecutionLock(taskId: string, operation: () => Promise<void>): Promise<void> {
    if (this.store.withTaskExecutionLock) {
      await this.store.withTaskExecutionLock(taskId, operation);
    } else {
      await operation();
    }
  }
}

function matchesRecoverySnapshot(current: CronTask, snapshot: CronTask): boolean {
  return current.status === "running" && current.lastRunId === snapshot.lastRunId
    && (current.revision ?? 0) === (snapshot.revision ?? 0);
}

export function createCronRuntime(options: CreateCronRuntimeOptions): CronRuntime {
  return new CronRuntime(options);
}

type CronScheduleInput = Pick<CronCreateInput, "schedule" | "timezone">
  | Pick<CronUpdateInput, "schedule" | "timezone">;

function normalizeSchedule(input: CronScheduleInput, configTimezone: string, now: Date): CronTask["schedule"] {
  if (input.schedule.type === "once") {
    return { type: "once", runAt: input.schedule.runAt };
  }
  if (input.schedule.type === "delay") {
    const runAt = computeNextRunAt(input.schedule, now);
    if (!runAt) {
      throw new Error("Cron delay schedule must use a positive finite amount.");
    }
    return { type: "once", runAt: runAt.toISOString() };
  }
  if (input.schedule.type !== "cron") {
    throw new Error("Unsupported Cron schedule type.");
  }
  const requestedTimezone = input.schedule.timezone ?? input.timezone;
  if (requestedTimezone && !isValidCronTimezone(requestedTimezone)) {
    throw new Error(`Invalid Cron timezone: ${requestedTimezone}`);
  }
  const timezone = resolveCronTimezone(
    requestedTimezone,
    undefined,
    configTimezone,
  );
  return {
    type: "cron",
    expression: input.schedule.expression,
    timezone,
  };
}

function buildCronSessionKey(taskId: string): string {
  return `cron:${taskId}`;
}
