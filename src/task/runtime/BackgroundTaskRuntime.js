import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/**
 * `BackgroundTaskRuntime` — the central registry + spawn / kill orchestrator
 * for C5 background bash tasks (§6.5). Mirrors the legacy upstream
 * LocalShellTask behaviour (T1-T11).
 *
 * Process model:
 *   - `start(spec)` awaits configured snapshot admission, detached child
 *     creation and the running snapshot attempt before returning a task view.
 *     Child exit is a separate wait/cleanup boundary. (T11)
 *   - stdout / stderr are piped into a `TaskOutputStore` (1 MB ring buffer
 *     + optional disk spill). The runtime never blocks on the stream — the
 *     child runs free until either it exits or `stop` is called.
 *   - `stop(taskId)` issues SIGTERM and, after `graceMs` (default 5000),
 *     escalates to SIGKILL.
 *   - `killForAgent(agentId)` and `killAll()` provide the SessionRouter
 *     hooks the cron-PR coordination notes call for (priority window
 *     200-299, see §6.5.5 step 7 of the deferred-feature guide).
 *
 * Platform support: macOS, Linux, and Windows. Windows process trees are
 * stopped with `taskkill /T /F` so shell descendants are not orphaned.
 */
import { randomUUID } from "node:crypto";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { TaskOutputStore } from "../storage/TaskOutputStore.js";
import { createNodeDetachedShellPort, } from "../../tool/execution-world/DetachedShellPort.js";
import { BackgroundTaskCompletionEventBus, } from "./BackgroundTaskCompletionEvents.js";
const DEFAULT_GRACE_MS = 5_000;
const DEFAULT_MAX_TASKS = 32;
const DEFAULT_COMPLETION_PREVIEW_BYTES = 4_000;
export class BackgroundTaskStateUnknownError extends Error {
    constructor(taskId) {
        super(`Task ${taskId} has an unknown restored state and cannot be waited or stopped.`);
        this.name = "BackgroundTaskStateUnknownError";
    }
}
export class BackgroundTaskRuntime {
    moduleAssembly;
    entries = new Map();
    completionEvents;
    state = "active";
    activeStarts = 0;
    startDrainPromise;
    resolveStartDrain;
    disposePromise;
    options;
    constructor(options = {}) {
        if (options.projectId && options.observation?.correlation.projectId && options.projectId !== options.observation.correlation.projectId) {
            throw new Error("Background task observation belongs to another project.");
        }
        const shell = options.shell ?? createNodeDetachedShellPort(options.spawn);
        this.moduleAssembly = domainModuleAssembly({ moduleId: "BackgroundTaskPort", implementation: this,
            scope: options.projectId ? { kind: "project", id: options.projectId } : constructionScope(), methods: ["start", "list", "get", "getOutput", "wait", "stop"],
            dependencies: [{ port: "DetachedShellPort", value: shell, methods: ["start"] }, ...(options.snapshotStore ? [{ port: "BackgroundTaskSnapshotStore", value: options.snapshotStore, methods: ["load", "write", "flush"] }] : [])],
            state: [{ entity: "task", field: "lifecycle", kind: "authority", source: "child exit and restored snapshots", revision: "task status", persistenceOwner: options.snapshotStore ? "injected snapshot store" : "process-local runtime" }], entities: ["task"],
            lifecycle: { activate: "initialize then start", ready: "restorePromise before start", stopAccepting: "dispose sets disposed", drain: "dispose awaits starts and exits", dispose: "killAll and flush snapshot store", rollback: "start failure settles original entry" } });
        if (options.snapshotStore && !options.diskSpillDir) {
            throw new TypeError("Background task durable recovery requires diskSpillDir for output recovery.");
        }
        this.options = {
            now: options.now ?? (() => new Date()),
            shell,
            maxTasks: options.maxTasks ?? DEFAULT_MAX_TASKS,
            diskSpillDir: options.diskSpillDir,
            onCompletion: options.onCompletion,
            completionPreviewBytes: options.completionPreviewBytes ?? DEFAULT_COMPLETION_PREVIEW_BYTES,
            snapshotStore: options.snapshotStore,
            entityObservationSink: options.entityObservationSink,
            projectId: options.projectId ?? options.observation?.correlation.projectId,
            observation: options.observation,
            onDiagnostic: options.onDiagnostic,
        };
        this.completionEvents = new BackgroundTaskCompletionEventBus({
            onSubscriberError: options.onCompletionSubscriberError,
        });
        this.restoreSnapshots();
    }
    /** Subscribe to volatile task settlement events without exposing process internals. */
    subscribeCompletionEvents(handler) {
        if (this.state !== "active") {
            throw new Error(`Cannot subscribe to background task completion events; runtime is ${this.state}.`);
        }
        return this.completionEvents.subscribe(handler);
    }
    list(filter = {}, access) {
        const result = [];
        for (const entry of this.entries.values()) {
            if (!canAccessTask(entry.task, access))
                continue;
            if (filter.agentId && entry.task.agentId !== filter.agentId)
                continue;
            if (filter.kind && entry.task.kind !== filter.kind)
                continue;
            if (filter.status) {
                const wanted = Array.isArray(filter.status) ? filter.status : [filter.status];
                if (!wanted.includes(entry.task.status))
                    continue;
            }
            result.push(structuredClone(entry.task));
        }
        return result;
    }
    get(taskId, access) {
        const task = this.findEntry(taskId, access)?.task;
        return task && structuredClone(task);
    }
    async wait(taskId, options = {}, access) {
        const entry = this.findEntry(taskId, access);
        if (!entry)
            return undefined;
        const startedAt = Date.now();
        if (entry.task.status === "unknown") {
            return {
                task: structuredClone(entry.task),
                timedOut: false,
                outcome: "unknown",
                waitedMs: Date.now() - startedAt,
            };
        }
        const timeoutMs = Math.max(0, Math.floor(options.timeoutMs ?? 0));
        const timeoutPromise = timeoutMs > 0
            ? new Promise((resolve) => {
                setTimeout(() => resolve("timeout"), timeoutMs).unref?.();
            })
            : undefined;
        let abortHandler;
        const abortPromise = options.abortSignal
            ? new Promise((resolve) => {
                if (options.abortSignal?.aborted) {
                    resolve("aborted");
                    return;
                }
                abortHandler = () => resolve("aborted");
                options.abortSignal?.addEventListener("abort", abortHandler, { once: true });
            })
            : undefined;
        const waits = [entry.done];
        if (timeoutPromise)
            waits.push(timeoutPromise);
        if (abortPromise)
            waits.push(abortPromise);
        const result = await keepEventLoopAlive(Promise.race(waits));
        if (abortHandler) {
            options.abortSignal?.removeEventListener("abort", abortHandler);
        }
        const outcome = result === "timeout"
            ? "timeout"
            : result === "aborted"
                ? "aborted"
                : "completed";
        return {
            task: structuredClone(entry.task),
            timedOut: outcome === "timeout" || outcome === "aborted",
            outcome,
            waitedMs: Date.now() - startedAt,
        };
    }
    /**
     * Start the detached command after configured snapshot admission, then await
     * its running snapshot attempt. Exit can settle before this call returns;
     * callers use wait/stop for the separate task and provider cleanup boundary.
     */
    async start(spec) {
        if (this.state !== "active") {
            throw new Error(`Background task runtime is ${this.state}; refusing a new task.`);
        }
        this.activeStarts += 1;
        try {
            return await this.startTask(spec);
        }
        finally {
            this.activeStarts -= 1;
            if (this.activeStarts === 0) {
                this.resolveStartDrain?.();
                this.resolveStartDrain = undefined;
                this.startDrainPromise = undefined;
            }
        }
    }
    async startTask(spec) {
        const activeTaskCount = [...this.entries.values()].filter((entry) => entry.task.status === "pending" || entry.task.status === "running").length;
        if (activeTaskCount >= this.options.maxTasks) {
            throw new Error(`BackgroundTaskRuntime: max tasks (${this.options.maxTasks}) exceeded.`);
        }
        const command = structuredClone(spec);
        const taskId = randomUUID();
        const startedAt = this.options.now();
        const task = {
            taskId,
            type: "local_bash",
            agentId: command.agentId,
            sessionId: command.sessionId,
            kind: command.kind ?? "bash",
            command: command.command,
            cwd: command.cwd,
            status: "pending",
            completionStatusSentInAttachment: false,
            lastReportedTotalLines: 0,
            isBackgrounded: true,
            interrupted: false,
            startedAt,
            outputBytes: 0,
        };
        const output = new TaskOutputStore({
            taskId,
            diskSpillDir: this.options.diskSpillDir,
        });
        let resolveDone;
        const done = new Promise((resolve) => {
            resolveDone = resolve;
        });
        const parent = RuntimeObservation.current();
        const observation = parent && parent.correlation.projectId === this.options.projectId && parent.correlation.sessionId === task.sessionId
            ? parent.child({ sessionId: task.sessionId }) : this.options.observation?.child({ sessionId: task.sessionId });
        let resolveStarting;
        const starting = new Promise((resolve) => { resolveStarting = resolve; });
        const entry = { task, output, done, observation, starting };
        this.entries.set(taskId, entry);
        try {
            try {
                // Configured snapshot admission must acknowledge before child creation.
                await this.persistEntry(entry);
                this.observeTask(entry, "admitted");
            }
            catch (error) {
                logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:300 BackgroundTaskRuntime.startTask", error, { taskId: taskId, sessionId: task.sessionId });
                this.entries.delete(taskId);
                await output.close();
                throw error;
            }
            let child;
            try {
                child = await this.options.shell.start({
                    command: command.command,
                    cwd: command.cwd,
                    env: command.env,
                    onStdout: (chunk) => this.appendOutput(entry, chunk),
                    onStderr: (chunk) => this.appendOutput(entry, chunk),
                    onError: (err) => {
                        logCaughtError("BackgroundTaskRuntime detached shell error", err, { taskId, sessionId: task.sessionId });
                        this.appendOutput(entry, Buffer.from(`error: ${err.message}\n`));
                    },
                });
            }
            catch (err) {
                logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:316 BackgroundTaskRuntime.startTask", err, { taskId: taskId, sessionId: task.sessionId });
                task.status = "failed";
                task.completionStatusSentInAttachment = true;
                task.endedAt = this.options.now();
                const message = err instanceof Error ? err.message : String(err);
                this.appendOutput(entry, Buffer.from(`spawn error: ${message}\n`));
                await this.settleEntry(entry);
                resolveDone();
                return structuredClone(task);
            }
            entry.child = child;
            task.status = "running";
            this.observeTask(entry, "running");
            task.pid = typeof child.pid === "number" ? child.pid : undefined;
            child.exit.then(({ exitCode: code, exitSignal: signal }) => {
                task.endedAt = this.options.now();
                task.exitCode = code ?? null;
                task.outputBytes = output.totalBytes();
                if (task.interrupted || signal === "SIGTERM" || signal === "SIGKILL") {
                    task.status = "cancelled";
                }
                else if (typeof code === "number" && code === 0) {
                    task.status = "completed";
                }
                else {
                    task.status = "failed";
                }
                task.completionStatusSentInAttachment = true;
                void this.settleEntry(entry).finally(resolveDone);
            }, (error) => {
                logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:334 BackgroundTaskRuntime.startTask rejection continuation", error, { taskId: taskId, sessionId: task.sessionId });
                task.endedAt = this.options.now();
                task.exitCode = null;
                task.status = "failed";
                const message = error instanceof Error ? error.message : String(error);
                this.appendOutput(entry, Buffer.from(`exit error: ${message}\n`));
                task.completionStatusSentInAttachment = true;
                void this.settleEntry(entry).finally(resolveDone);
            });
            try {
                // Synchronous provider output may arrive before start() resolves.
                await this.persistEntry(entry, { flushOutput: true });
            }
            catch (error) {
                logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:360 BackgroundTaskRuntime.startTask", error, { taskId: taskId, sessionId: task.sessionId });
                task.interrupted = true;
                this.reportDiagnostic(error);
                try {
                    child.terminate("SIGTERM");
                }
                catch (caughtError) {
                    logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:365 BackgroundTaskRuntime.startTask", caughtError, { taskId: taskId, sessionId: task.sessionId });
                    // The provider may have already reported an exit.
                }
                throw error;
            }
            return structuredClone(task);
        }
        finally {
            entry.starting = undefined;
            resolveStarting();
        }
    }
    /**
     * Stop a task: SIGTERM, wait `graceMs`, then SIGKILL if still alive.
     * Finished tasks retain their result while any provider-owned group drains.
     */
    async stop(taskId, options = {}, access) {
        const entry = this.findEntry(taskId, access);
        if (!entry)
            throw new Error(`Unknown taskId: ${taskId}`);
        if (entry.starting)
            await entry.starting;
        const { task, child, done } = entry;
        if (task.status === "unknown")
            throw new BackgroundTaskStateUnknownError(taskId);
        if (child?.dispose) {
            if (task.status === "running")
                task.interrupted = true;
            // Publish drain ownership before a provider can synchronously reenter stop().
            entry.childDisposal ??= Promise.resolve().then(async () => {
                await child.dispose({ graceMs: options.graceMs ?? DEFAULT_GRACE_MS });
            });
            await entry.childDisposal;
            await done;
            return;
        }
        if (task.status !== "running") {
            if (isTerminalTaskStatus(task.status))
                await done;
            return;
        }
        if (!child)
            return;
        task.interrupted = true;
        if (process.platform === "win32") {
            child.terminate("SIGKILL");
            await waitForDoneOrTimeout(done, options.graceMs ?? DEFAULT_GRACE_MS);
            return;
        }
        try {
            child.terminate("SIGTERM");
        }
        catch (caughtError) {
            logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:396 BackgroundTaskRuntime.stop", caughtError, { taskId: taskId, sessionId: task.sessionId });
            // child already exited
        }
        const graceMs = options.graceMs ?? DEFAULT_GRACE_MS;
        let timer;
        await Promise.race([
            done,
            new Promise((resolve) => {
                timer = setTimeout(() => {
                    try {
                        child.terminate("SIGKILL");
                    }
                    catch (caughtError) {
                        logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:407 BackgroundTaskRuntime.stop", caughtError, { taskId: taskId, sessionId: task.sessionId });
                        // already exited between the timer firing and termination
                    }
                    resolve();
                }, graceMs);
            }),
        ]);
        if (timer)
            clearTimeout(timer);
        await done;
    }
    /** Kill every task created with `agentId`. */
    async killForAgent(agentId) {
        const targets = [...this.entries.values()].filter((e) => e.task.agentId === agentId && (e.task.status === "pending" || e.task.status === "running" || e.settling || e.child?.dispose));
        await this.drainTaskGroups(targets);
    }
    /** Drain running tasks and any retained provider groups on session end. */
    async killAll() {
        const targets = [...this.entries.values()].filter((e) => e.task.status === "pending" || e.task.status === "running" || e.settling || e.child?.dispose);
        await this.drainTaskGroups(targets);
    }
    async drainTaskGroups(targets) {
        await settleTaskCleanup(targets.map((entry) => this.stop(entry.task.taskId)), "Failed to drain background task groups.");
    }
    /**
     * Composition-owner lifecycle: stop admitting tasks, settle starts already
     * accepted by the detached-shell provider, then terminate and drain all
     * running children. Output remains readable until this promise resolves.
     */
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.state = "draining";
        this.disposePromise = (async () => {
            await this.whenStartsDrained();
            const results = await Promise.allSettled([...this.entries.values()].map(async (entry) => {
                if (entry.task.status === "pending" || entry.task.status === "running" || entry.settling || entry.child?.dispose) {
                    // A refused provider drain may still own an active output producer.
                    await this.stop(entry.task.taskId);
                }
                await entry.done;
                await entry.output.close();
            }));
            const errors = results
                .filter((result) => result.status === "rejected")
                .map((result) => result.reason);
            try {
                await this.options.snapshotStore?.flush();
            }
            catch (error) {
                errors.push(error);
            }
            throwTaskCleanupErrors(errors, "Failed to dispose background tasks.");
            this.completionEvents.dispose();
            this.state = "disposed";
        })();
        return this.disposePromise;
    }
    getOutput(taskId, offset, maxBytes, access) {
        const entry = this.findEntry(taskId, access);
        if (!entry)
            throw new Error(`Unknown taskId: ${taskId}`);
        return entry.output.readSlice(offset, maxBytes);
    }
    /** Convenience used in tests: `await runtime.waitFor(taskId)`. */
    async waitFor(taskId) {
        const entry = this.entries.get(taskId);
        if (!entry)
            throw new Error(`Unknown taskId: ${taskId}`);
        await keepEventLoopAlive(entry.done);
        return structuredClone(entry.task);
    }
    whenStartsDrained() {
        if (this.activeStarts === 0)
            return Promise.resolve();
        if (!this.startDrainPromise) {
            this.startDrainPromise = new Promise((resolve) => {
                this.resolveStartDrain = resolve;
            });
        }
        return this.startDrainPromise;
    }
    findEntry(taskId, access) {
        const entry = this.entries.get(taskId);
        return entry && canAccessTask(entry.task, access) ? entry : undefined;
    }
    restoreSnapshots() {
        const store = this.options.snapshotStore;
        if (!store)
            return;
        // Validate every output before recovery publishes observations or writes.
        const restored = store.load().map((snapshot) => {
            const task = restoreTask(snapshot.task);
            const wasUnsettled = task.status === "pending" || task.status === "running";
            if (wasUnsettled) {
                task.status = "unknown";
                task.pid = undefined;
                task.exitCode = undefined;
                task.endedAt = undefined;
                task.completionStatusSentInAttachment = false;
            }
            const output = new TaskOutputStore({
                taskId: task.taskId,
                diskSpillDir: this.options.diskSpillDir,
                restore: { expectedTotalBytes: snapshot.output.totalBytes, confirmedBytes: snapshot.output.confirmedBytes },
            });
            const entry = { task, output, done: Promise.resolve(), observation: this.options.observation?.child({ sessionId: task.sessionId }) };
            return { entry, wasUnsettled };
        });
        for (const { entry, wasUnsettled } of restored) {
            this.entries.set(entry.task.taskId, entry);
            this.observeTask(entry, "restored");
            if (wasUnsettled) {
                // The live runtime never exposes the old running state. Persisting the
                // reconciliation is best effort here; a later successful write keeps
                // future restarts fail-closed even after this process exits quickly.
                void this.persistEntry(entry).catch((error) => { logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:510 BackgroundTaskRuntime.restoreSnapshots", error, { sessionId: entry.task.sessionId, taskId: entry.task.taskId }); return this.reportDiagnostic(error); });
            }
        }
    }
    appendOutput(entry, chunk) {
        entry.output.append(chunk);
        entry.task.outputBytes = entry.output.totalBytes();
        void this.persistEntry(entry).catch((error) => { logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:518 BackgroundTaskRuntime.appendOutput", error, {}); return this.reportDiagnostic(error); });
    }
    async settleEntry(entry) {
        entry.settling = true;
        try {
            await this.publishSettlement(entry);
        }
        finally {
            entry.settling = false;
        }
    }
    async publishSettlement(entry) {
        entry.task.outputBytes = entry.output.totalBytes();
        try {
            await this.persistEntry(entry, { flushOutput: true });
        }
        catch (error) {
            entry.task.completionStatusSentInAttachment = false;
            logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:525 BackgroundTaskRuntime.settleEntry", error, {});
            this.reportDiagnostic(error);
            return;
        }
        this.observeTask(entry, entry.task.status);
        this.notifyCompletion(entry.task, entry.output);
    }
    observeTask(entry, action) {
        const observation = entry.observation ?? (this.options.entityObservationSink
            ? new RuntimeObservation({ projectId: this.options.projectId, sessionId: entry.task.sessionId }, this.options.entityObservationSink)
            : undefined);
        observation?.record("lifecycle", "task.changed", { entityChange: {
                entity: { type: "task", id: entry.task.taskId, owner: "background-task", scope: "session" }, action,
                phase: entry.task.status === "unknown" ? "result_unknown" : entry.task.status === "failed" ? "failed" : entry.task.status === "running" ? "started" : "confirmed",
            } });
    }
    async persistEntry(entry, options = {}) {
        const store = this.options.snapshotStore;
        if (!store)
            return;
        if (options.flushOutput)
            await entry.output.flush();
        entry.task.outputBytes = entry.output.totalBytes();
        await store.write({
            task: persistTask(entry.task),
            output: {
                totalBytes: entry.output.totalBytes(),
                persisted: entry.output.hasDurableOutput(),
                confirmedBytes: entry.output.confirmedBytes(),
            },
        });
    }
    reportDiagnostic(error) {
        try {
            this.options.onDiagnostic?.(error);
        }
        catch (caughtError) {
            logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:552 BackgroundTaskRuntime.reportDiagnostic", caughtError, {});
            // Diagnostic observers cannot change task cleanup or completion state.
        }
    }
    notifyCompletion(task, output) {
        if (!task.endedAt || !isTerminalTaskStatus(task.status))
            return;
        const previewBytes = Math.max(0, this.options.completionPreviewBytes ?? DEFAULT_COMPLETION_PREVIEW_BYTES);
        const totalBytes = output.totalBytes();
        const slice = output.readSlice(Math.max(0, totalBytes - previewBytes), previewBytes);
        const event = {
            taskId: task.taskId,
            sessionId: task.sessionId,
            status: task.status,
            exitCode: task.exitCode,
            outputPreview: slice.content,
            totalBytes,
            startedAt: task.startedAt.toISOString(),
            endedAt: task.endedAt.toISOString(),
        };
        try {
            this.options.onCompletion?.(event);
        }
        catch (caughtError) {
            logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:574 BackgroundTaskRuntime.notifyCompletion", caughtError, { sessionId: task.sessionId, taskId: task.taskId });
            // Completion notifications are best-effort and must never break task cleanup.
        }
        this.completionEvents.emit(event);
    }
}
async function settleTaskCleanup(operations, message) {
    const results = await Promise.allSettled(operations);
    const errors = results
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason);
    throwTaskCleanupErrors(errors, message);
}
function throwTaskCleanupErrors(errors, message) {
    if (errors.length === 1)
        throw errors[0];
    if (errors.length > 1)
        throw new AggregateError(errors, message);
}
async function keepEventLoopAlive(promise) {
    const keepAlive = setInterval(() => undefined, 60_000);
    try {
        return await promise;
    }
    finally {
        clearInterval(keepAlive);
    }
}
async function waitForDoneOrTimeout(done, timeoutMs) {
    let timer;
    await Promise.race([
        done,
        new Promise((resolve) => {
            timer = setTimeout(resolve, timeoutMs);
        }),
    ]);
    if (timer)
        clearTimeout(timer);
}
function canAccessTask(task, access) {
    return access === undefined || task.sessionId === access.sessionId;
}
function isTerminalTaskStatus(status) {
    return status === "completed" || status === "failed" || status === "cancelled";
}
function persistTask(task) {
    const { startedAt, endedAt, ...rest } = task;
    return {
        ...rest,
        startedAt: startedAt.toISOString(),
        ...(endedAt ? { endedAt: endedAt.toISOString() } : {}),
    };
}
function restoreTask(snapshot) {
    const { startedAt, endedAt, ...rest } = snapshot;
    return {
        ...rest,
        startedAt: new Date(startedAt),
        ...(endedAt ? { endedAt: new Date(endedAt) } : {}),
    };
}
