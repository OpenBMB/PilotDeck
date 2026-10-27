import { randomUUID } from "node:crypto";
import { constructionScope, domainModuleAssembly } from "../runtime/DomainModuleAssembly.js";
import { logCaughtError } from "../../composition/catchLogging.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
export class BackgroundSubagentRuntime {
    options;
    moduleAssembly;
    entries = new Map();
    shutdownPromise;
    constructor(options = {}) {
        this.options = options;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "BackgroundSubagentRuntime", implementation: this,
            scope: options.projectId ? { kind: "project", id: options.projectId } : constructionScope(), methods: ["start", "get", "list", "stop", "stopAndWait", "shutdown"], dependencies: [],
            state: [{ entity: "subagent.task", field: "status", kind: "authority", source: "original cooperative callback settlement", revision: "task status", persistenceOwner: "process-local runtime" }], entities: ["subagent.task"],
            lifecycle: { activate: "constructor", ready: "constructor", stopAccepting: "shutdownPromise closes start", drain: "shutdown awaits original callbacks", dispose: "shutdown", rollback: "no external resource acquisition" } });
    }
    start(input) {
        if (this.shutdownPromise)
            throw new Error("Background subagent runtime is shut down.");
        const task = {
            taskId: randomUUID(),
            kind: input.kind ?? "background",
            sessionId: input.sessionId,
            parentTurnId: input.parentTurnId,
            subagentId: input.subagentId,
            subagentType: input.subagentType,
            ...(input.observedSubagentId ? { observedSubagentId: input.observedSubagentId } : {}),
            status: "pending",
            startedAt: new Date(),
        };
        const controller = new AbortController();
        const parent = RuntimeObservation.current();
        const observation = parent && parent.correlation.projectId === this.options.projectId && parent.correlation.sessionId === task.sessionId
            ? parent.child({ turnId: task.parentTurnId }) : this.options.entityObservationSink
            ? new RuntimeObservation({ projectId: this.options.projectId, sessionId: task.sessionId, turnId: task.parentTurnId }, this.options.entityObservationSink)
            : RuntimeObservation.current();
        const observe = (action, phase) => observation?.record("lifecycle", "subagent.task.changed", {
            entityChange: { entity: { type: "subagent.task", id: task.taskId, owner: "background-subagent", scope: "session" }, action, phase },
        });
        observe("admitted", "confirmed");
        const entry = {
            observation,
            task,
            controller,
            done: Promise.resolve(),
        };
        entry.done = Promise.resolve()
            .then(async () => {
            if (controller.signal.aborted) {
                task.status = "cancelled";
                return;
            }
            task.status = "running";
            observe("running", "started");
            await input.run(controller.signal);
            task.status = "completed";
        })
            .catch((error) => {
            const cancelled = controller.signal.aborted || task.status === "cancelled";
            logCaughtError(cancelled ? "background-subagent.cancelled" : "background-subagent.run", error, cancelled ? "debug" : "warn", { sessionId: task.sessionId, parentTurnId: task.parentTurnId, taskId: task.taskId });
            if (task.status !== "cancelled") {
                task.status = controller.signal.aborted ? "unknown" : "failed";
                task.error = error instanceof Error ? error.message : String(error);
            }
        })
            .finally(() => {
            task.endedAt ??= new Date();
            observe(task.status, task.status === "unknown" ? "result_unknown" : task.status === "failed" ? "failed" : "confirmed");
        });
        this.entries.set(task.taskId, entry);
        return structuredClone(task);
    }
    get(taskId) {
        const task = this.entries.get(taskId)?.task;
        return task && structuredClone(task);
    }
    list(filter = {}) {
        const requestedStatuses = filter.status === undefined
            ? undefined
            : Array.isArray(filter.status) ? filter.status : [filter.status];
        return [...this.entries.values()]
            .map((entry) => entry.task)
            .filter((task) => (filter.sessionId === undefined || task.sessionId === filter.sessionId)
            && (filter.kind === undefined || task.kind === filter.kind)
            && (requestedStatuses === undefined || requestedStatuses.includes(task.status)))
            .map(task => structuredClone(task));
    }
    stop(taskId) {
        const entry = this.entries.get(taskId);
        if (!entry || entry.controller.signal.aborted || (entry.task.status !== "pending" && entry.task.status !== "running"))
            return false;
        entry.controller.abort();
        const observation = entry.observation;
        observation?.record("lifecycle", "subagent.task.cancel-requested", { entityChange: {
                entity: { type: "subagent.task", id: taskId, owner: "background-subagent", scope: "session" }, action: "cancel_requested", phase: "started",
            } });
        return true;
    }
    async stopAndWait(taskId) {
        const entry = this.entries.get(taskId);
        if (!entry)
            return false;
        const stopped = this.stop(taskId);
        await entry.done;
        return stopped;
    }
    shutdown() {
        if (this.shutdownPromise)
            return this.shutdownPromise;
        // Close admission before abort listeners can attempt to launch another task.
        let finish;
        this.shutdownPromise = new Promise((resolve) => { finish = resolve; });
        for (const taskId of this.entries.keys())
            this.stop(taskId);
        void Promise.all([...this.entries.values()].map((entry) => entry.done)).then(finish);
        return this.shutdownPromise;
    }
}
