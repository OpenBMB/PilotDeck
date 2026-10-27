import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { resolve } from "node:path";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly } from '../../always-on/runtime/NativeAutomationStorageAssembly.js';
import { bindDomainGatewayAssembly, combineDomainModuleAssemblySnapshots, domainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { createCronToolDefinitions } from "../tool/createCronToolDefinitions.js";
import { CronRuntime } from "./CronRuntime.js";
import { createNativeCronProjectStorageProvider, } from "./CronProjectStorageProvider.js";
/** Native multi-project CronControlPort provider and lifecycle owner. */
export class CronManager {
    options;
    moduleAssembly;
    config;
    pilotHome;
    runtimes = new Map();
    starting = new Map();
    registered = new Set();
    activated = new Set();
    tools;
    cronStorageProvider;
    storageAssembly;
    agentGateway;
    gatewayAssembly;
    started = false;
    stopping = false;
    stopPromise;
    constructor(options) {
        this.options = options;
        const provider = options.cronStorageProvider ?? createNativeCronProjectStorageProvider();
        this.moduleAssembly = domainModuleAssembly({ moduleId: "CronManager", implementation: this, scope: constructionScope(), methods: ["createTask", "listTasks", "updateTask", "deleteTask", "stopTask", "runTaskNow", "start", "stop"],
            dependencies: [{ port: "CronProjectStorageProvider", value: provider, methods: ["create", "migrateLegacy", "listProjectKeys", "recordProjectKey"] }], state: [], entities: [],
            lifecycle: { activate: "start", ready: "original projects discovered and started", stopAccepting: "cached stopPromise", drain: "starting then runtimes", dispose: "runtime.stop then maps cleared", rollback: "original runtime owner" } });
        this.config = options.config;
        this.pilotHome = resolve(options.pilotHome);
        this.cronStorageProvider = provider;
        this.storageAssembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this, [{ port: 'CronProjectStorageProvider', value: provider, methods: ['create', 'migrateLegacy', 'listProjectKeys', 'recordProjectKey'] }]), [...(options.moduleAssembly ? [options.moduleAssembly] : []),
            ...(provider.getModuleAssemblySnapshot ? [provider.getModuleAssemblySnapshot()] : [])]);
        this.moduleAssembly = this.storageAssembly.records;
        this.tools = createCronToolDefinitions(this);
    }
    getTools() {
        return this.config.enabled ? [...this.tools] : [];
    }
    getModuleAssemblySnapshot() {
        return combineDomainModuleAssemblySnapshots([
            this.storageAssembly,
            ...(this.gatewayAssembly ? [this.gatewayAssembly] : []),
            ...[...this.runtimes.values()].map(runtime => runtime.getModuleAssemblySnapshot()),
        ]);
    }
    bindAgentGateway(agentGateway, binding) {
        this.assertAccepting();
        if (this.agentGateway) {
            throw new Error("CronManager.bindAgentGateway already called.");
        }
        const records = domainModuleAssembly({ moduleId: "CronManagerGatewayBinding", implementation: this,
            scope: this.moduleAssembly.find(record => record.moduleId === "CronManager").scope, methods: ["bindAgentGateway"],
            dependencies: [{ port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }],
            state: [], entities: [], lifecycle: { activate: "bind once before start", ready: "original facade validated",
                stopAccepting: "manager stop", drain: "project runtime owners", dispose: "facade borrowed", rollback: "no assignment before validation" } });
        const gatewayAssembly = bindDomainGatewayAssembly(records, this, { port: "CronAgentGatewayPort", value: agentGateway, methods: ["submitTurn", "abortTurn", "closeSession"] }, binding?.moduleAssembly);
        combineDomainModuleAssemblySnapshots([this.getModuleAssemblySnapshot(), gatewayAssembly]);
        this.gatewayAssembly = gatewayAssembly;
        this.agentGateway = agentGateway;
    }
    /** @deprecated Use bindAgentGateway; the parameter is intentionally only the turn facade. */
    bindGateway(agentGateway) {
        this.bindAgentGateway(agentGateway);
    }
    async start() {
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
    stop() {
        if (this.stopPromise)
            return this.stopPromise;
        this.stopping = true;
        this.started = false;
        return this.stopPromise = this.drain();
    }
    async drain() {
        const stopped = Promise.allSettled([...this.runtimes.values()].map(runtime => {
            try {
                return runtime.stop();
            }
            catch (error) {
                return Promise.reject(error);
            }
        }));
        await Promise.all([...this.starting.values()].map((pending) => pending.catch((caughtError) => { logCaughtError("src/cron/runtime/CronManager.ts:107 CronManager.stop", caughtError, {}, { logger: this.options.logger }); return undefined; })));
        const results = await stopped;
        this.runtimes.clear();
        this.starting.clear();
        this.registered.clear();
        this.activated.clear();
        const errors = results.filter((result) => result.status === "rejected").map(result => result.reason);
        if (errors.length)
            throw new AggregateError(errors, "Cron project shutdown failed.");
    }
    async createTask(input) {
        const command = structuredClone(input);
        const projectKey = requireProjectKey(command.projectKey);
        const runtime = await this.ensureRuntime(projectKey);
        return runtime.createTask({ ...command, projectKey });
    }
    async listTasks(input = {}) {
        const command = { projectKey: input.projectKey, includeHistory: input.includeHistory, limit: input.limit };
        if (command.projectKey) {
            const runtime = await this.ensureRuntime(command.projectKey);
            return runtime.listTasks(command);
        }
        const tasks = [];
        const runs = [];
        for (const runtime of this.runtimes.values()) {
            // Completion order can differ from startedAt, so truncate only after the global sort.
            const result = await runtime.listTasks(command.includeHistory ? { ...command, limit: Infinity } : command);
            tasks.push(...result.tasks);
            if (result.recentRuns)
                runs.push(...result.recentRuns);
        }
        const result = {
            tasks: tasks.sort((left, right) => (left.nextRunAt ?? "").localeCompare(right.nextRunAt ?? "")),
        };
        if (command.includeHistory) {
            result.recentRuns = runs
                .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
                .slice(0, command.limit ?? 50);
        }
        return result;
    }
    async updateTask(input) {
        const command = structuredClone(input);
        const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
        if (!runtime)
            return { updated: false, reason: "not_found" };
        return runtime.updateTask(command);
    }
    async deleteTask(input) {
        this.assertAccepting();
        const command = { taskId: input.taskId, projectKey: input.projectKey, stopRunning: input.stopRunning };
        const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
        if (!runtime)
            return { deleted: false };
        return runtime.deleteTask(command);
    }
    async stopTask(input) {
        const command = { taskId: input.taskId, runId: input.runId, projectKey: input.projectKey };
        const runtime = await this.resolveStopRuntime(command);
        if (!runtime) {
            return { stopped: false, taskId: command.taskId, runId: command.runId };
        }
        return runtime.stopTask(command);
    }
    async runTaskNow(input) {
        this.assertAccepting();
        const command = { taskId: input.taskId, projectKey: input.projectKey };
        const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);
        if (!runtime)
            return { started: false, reason: "not_found" };
        return runtime.runTaskNow(command);
    }
    /** Public for tests; runs one scheduler tick for one or all loaded projects. */
    async runTickOnce(projectKey) {
        this.assertAccepting();
        if (projectKey) {
            await (await this.ensureRuntime(projectKey)).runTickOnce();
            return;
        }
        for (const runtime of this.runtimes.values()) {
            await runtime.runTickOnce();
        }
    }
    async ensureRuntime(projectKeyInput) {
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
        if (this.agentGateway)
            runtime.bindAgentGateway(this.agentGateway, { moduleAssembly: this.gatewayAssembly });
        this.runtimes.set(projectKey, runtime);
        await this.initializeRuntime(projectKey, runtime);
        return runtime;
    }
    initializeRuntime(projectKey, runtime) {
        const existing = this.starting.get(projectKey);
        if (existing)
            return existing;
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
    activeRunCount() {
        let count = 0;
        for (const runtime of this.runtimes.values()) {
            count += runtime.getPendingRunCount();
        }
        return count;
    }
    async resolveTaskRuntime(taskId, projectKey) {
        this.assertAccepting();
        if (projectKey) {
            const runtime = await this.ensureRuntime(projectKey);
            return (await runtime.listTasks()).tasks.some((task) => task.taskId === taskId)
                ? runtime
                : undefined;
        }
        const matches = [];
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
    async resolveStopRuntime(input) {
        this.assertAccepting();
        if (input.projectKey) {
            return this.ensureRuntime(input.projectKey);
        }
        const matches = [];
        for (const runtime of this.runtimes.values()) {
            const tasks = (await runtime.listTasks()).tasks;
            if (tasks.some((task) => (input.taskId && task.taskId === input.taskId)
                || (input.runId && task.lastRunId === input.runId))) {
                matches.push(runtime);
            }
        }
        if (matches.length > 1) {
            throw new Error(`Cron run identifier is ambiguous across projects: ${input.runId ?? input.taskId}`);
        }
        return matches[0];
    }
    assertAccepting() {
        if (this.stopping)
            throw new Error("Cron manager is draining.");
    }
}
export function createCronManager(options) {
    return new CronManager(options);
}
function requireProjectKey(projectKey) {
    if (!projectKey?.trim()) {
        throw new Error("Cron task creation requires a projectKey.");
    }
    return resolve(projectKey);
}
