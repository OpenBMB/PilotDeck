import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { cloneWorkflowDefinition, validateWorkflowDefinition } from "./WorkflowDefinition.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
const TERMINAL = new Set(["completed", "failed", "cancelled", "unknown"]);
export class WorkflowRunBindingError extends Error {
    constructor(message) {
        super(message);
        this.name = "WorkflowRunBindingError";
    }
}
export class WorkflowRun {
    options;
    moduleAssembly;
    definition;
    steps;
    status = "created";
    abortController = new AbortController();
    execution;
    startPromise;
    cancelPromise;
    settlement;
    eventTail = Promise.resolve();
    activeStepId;
    deadlineAt;
    admittedInput;
    deadlineTimer;
    deadlineRequested = false;
    disposed = false;
    disposePromise;
    pauseRequested = false;
    cancelRequested = false;
    constructor(options, restoredEvents = []) {
        this.options = options;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "WorkflowRunHandle", implementation: this, scope: { kind: "operation", id: options.runId }, methods: ["start", "getSnapshot", "cancel", "dispose", "pause", "resume"],
            dependencies: [{ port: "WorkflowEventStore", value: options.eventStore, methods: ["create", "append", "read"] }, { port: "WorkflowExecutionAdapter", value: options.adapter, methods: ["execute"] }],
            state: [{ entity: "workflow.run", field: "state", kind: "projection", source: "committed WorkflowEventStore events", revision: "event sequence", persistenceOwner: "injected event store" }], entities: ["workflow.run", "workflow.step"],
            lifecycle: { activate: "create or restore", ready: "durable binding confirmed", stopAccepting: "dispose marks disposed", drain: "shared disposePromise awaits original execution", dispose: "cancel, drain, clear deadline", rollback: "uncommitted create is not published" } });
        this.definition = cloneWorkflowDefinition(options.definition);
        this.admittedInput = structuredClone(options.input);
        this.deadlineAt = normalizeDeadline(options.deadlineAt);
        this.steps = this.definition.steps.map((step) => ({ id: step.id, status: "pending" }));
        this.applyEvents(restoredEvents);
    }
    static async create(options) {
        validateWorkflowDefinition(options.definition);
        const run = new WorkflowRun(options);
        const created = await options.eventStore.create({
            runId: options.runId,
            ownerId: options.ownerId,
            type: "run_created",
            definition: cloneWorkflowDefinition(options.definition),
            input: structuredClone(run.admittedInput),
            ...(run.deadlineAt === undefined ? {} : { deadlineAt: run.deadlineAt }),
        });
        run.notify(created);
        return run;
    }
    static async restore(options) {
        const events = await options.eventStore.read(options.runId);
        if (events.length === 0)
            throw new Error(`Workflow run ${options.runId} has no durable events.`);
        if (events.some((event) => event.ownerId !== options.ownerId)) {
            throw new Error(`Workflow run ${options.runId} belongs to a different owner.`);
        }
        const created = events.find((event) => event.type === "run_created");
        if (!created?.definition || !("input" in created)) {
            throw new WorkflowRunBindingError(`Workflow run ${options.runId} has no durable definition and input binding.`);
        }
        const definition = cloneWorkflowDefinition(created.definition);
        const input = structuredClone(created.input);
        const deadlineAt = created.deadlineAt;
        if (options.definition && !sameValue(options.definition, definition)) {
            throw new WorkflowRunBindingError(`Workflow run ${options.runId} definition does not match its durable binding.`);
        }
        if (Object.hasOwn(options, "input") && !sameValue(options.input, input)) {
            throw new WorkflowRunBindingError(`Workflow run ${options.runId} input does not match its durable binding.`);
        }
        const run = new WorkflowRun({ ...options, definition, input, ...(deadlineAt === undefined ? {} : { deadlineAt }) }, events);
        await run.recoverInterruptedExecution();
        return run;
    }
    getSnapshot() {
        return {
            runId: this.options.runId,
            ownerId: this.options.ownerId,
            status: this.status,
            definitionId: this.definition.id,
            definitionVersion: this.definition.version,
            input: structuredClone(this.admittedInput),
            ...(this.deadlineAt === undefined ? {} : { deadlineAt: this.deadlineAt }),
            steps: this.steps.map((step) => ({
                id: step.id,
                status: step.status,
                ...(step.output === undefined ? {} : { output: structuredClone(step.output) }),
                ...(step.error ? { error: { ...step.error } } : {}),
            })),
        };
    }
    start() {
        if (this.disposed || TERMINAL.has(this.status) || this.cancelRequested)
            return this.cancelPromise ?? Promise.resolve();
        if (this.startPromise)
            return this.startPromise;
        if (this.status === "running" || this.status === "cancelling")
            return this.execution ?? Promise.resolve();
        const wasPaused = this.status === "paused";
        this.pauseRequested = false;
        const start = (async () => {
            try {
                await this.append(wasPaused ? "run_resumed" : "run_started");
                if (this.cancelRequested) {
                    await this.settle("cancelled");
                    return;
                }
                this.status = "running";
                this.armDeadline();
                this.execution = this.executeLoop();
                await this.execution;
            }
            catch (error) {
                logCaughtError("src/workflow/runtime/WorkflowRun.ts:147 WorkflowRun.start.start", error, { runId: this.options.runId });
                this.markUnknownAfterPersistenceFailure(error);
                throw error;
            }
        })();
        this.startPromise = start;
        void start.finally(() => {
            if (this.startPromise === start)
                this.startPromise = undefined;
        }).catch((caughtError) => { logCaughtError("src/workflow/runtime/WorkflowRun.ts:153 WorkflowRun.start", caughtError, { runId: this.options.runId }); return undefined; });
        return start;
    }
    pause() {
        if (this.disposed || this.status !== "running")
            return Promise.resolve();
        this.pauseRequested = true;
        return Promise.resolve();
    }
    resume() {
        return this.start();
    }
    dispose() {
        if (this.disposePromise)
            return this.disposePromise;
        this.disposed = true;
        this.disposePromise = (async () => {
            const failures = [];
            const settle = async (operation) => {
                try {
                    await operation();
                }
                catch (error) {
                    failures.push(error);
                }
            };
            try {
                if (!TERMINAL.has(this.status))
                    await settle(() => this.cancel());
                await settle(() => this.execution);
                await settle(() => this.startPromise);
            }
            finally {
                if (this.deadlineTimer)
                    clearTimeout(this.deadlineTimer);
            }
            if (failures.length)
                throw failures[0];
        })();
        return this.disposePromise;
    }
    cancel() {
        if (TERMINAL.has(this.status) || this.settlement)
            return this.settlement ?? Promise.resolve();
        if (this.cancelPromise)
            return this.cancelPromise;
        this.cancelRequested = true;
        this.cancelPromise = (async () => {
            try {
                await this.append("run_cancel_requested");
                this.status = "cancelling";
                this.abortController.abort("workflow_cancelled");
                if (this.startPromise && !this.execution)
                    await this.startPromise;
                if (this.execution)
                    return;
                await this.settle("cancelled");
            }
            catch (error) {
                logCaughtError("src/workflow/runtime/WorkflowRun.ts:192 WorkflowRun.cancel", error, { runId: this.options.runId });
                this.markUnknownAfterPersistenceFailure(error);
                throw error;
            }
        })();
        return this.cancelPromise;
    }
    async executeLoop() {
        try {
            while (this.status === "running" || this.status === "cancelling") {
                if (this.deadlineRequested) {
                    await this.settle("failed", "WORKFLOW_DEADLINE_EXCEEDED", "Workflow deadline exceeded.");
                    return;
                }
                if (this.cancelRequested || this.abortController.signal.aborted) {
                    await this.settle("cancelled");
                    return;
                }
                const next = this.nextStep();
                if (!next) {
                    if (this.steps.every((step) => step.status === "completed"))
                        await this.settle("completed");
                    return;
                }
                await this.append("step_started", next);
                const stepState = this.steps.find((step) => step.id === next.id);
                stepState.status = "running";
                this.activeStepId = next.id;
                let result;
                try {
                    result = await this.options.adapter.execute(next, this.executionContext());
                }
                catch (error) {
                    logCaughtError("src/workflow/runtime/WorkflowRun.ts:223 WorkflowRun.executeLoop", error, { runId: this.options.runId });
                    const unknown = !!error && typeof error === "object" && "code" in error && (error.code === "result_unknown" || error.code === "RESULT_UNKNOWN");
                    result = { outcome: unknown ? "unknown" : "failed", code: unknown ? "result_unknown" : "WORKFLOW_STEP_ERROR", message: error instanceof Error ? error.message : String(error) };
                }
                if (result.outcome === "completed") {
                    const output = structuredClone(result.output);
                    stepState.status = "completed";
                    stepState.output = output;
                    await this.append("step_completed", next, output);
                    this.activeStepId = undefined;
                }
                else if (result.outcome === "unknown") {
                    stepState.status = "unknown";
                    stepState.error = { code: result.code, message: result.message };
                    await this.append("step_unknown", next, undefined, result.code, result.message);
                    this.activeStepId = undefined;
                    await this.settle("unknown", result.code, result.message);
                    return;
                }
                else {
                    stepState.status = "failed";
                    stepState.error = { code: result.code, message: result.message };
                    await this.append("step_failed", next, undefined, result.code, result.message);
                    this.activeStepId = undefined;
                    await this.settle("failed", result.code, result.message);
                    return;
                }
                // Settle the admitted step before stopping successors on cancellation/deadline.
                if (this.deadlineRequested) {
                    await this.settle("failed", "WORKFLOW_DEADLINE_EXCEEDED", "Workflow deadline exceeded.");
                    return;
                }
                if (this.cancelRequested || this.abortController.signal.aborted) {
                    await this.settle("cancelled");
                    return;
                }
                if (this.pauseRequested) {
                    this.pauseRequested = false;
                    await this.append("run_paused");
                    this.status = "paused";
                    return;
                }
            }
        }
        catch (error) {
            logCaughtError("src/workflow/runtime/WorkflowRun.ts:261 WorkflowRun.executeLoop", error, { runId: this.options.runId });
            this.markUnknownAfterPersistenceFailure(error);
            throw error;
        }
    }
    nextStep() {
        const completed = new Set(this.steps.filter((step) => step.status === "completed").map((step) => step.id));
        return this.definition.steps.find((step) => {
            const state = this.steps.find((candidate) => candidate.id === step.id);
            return state.status === "pending" && (step.dependsOn ?? []).every((dependency) => completed.has(dependency));
        });
    }
    executionContext() {
        return {
            runId: this.options.runId,
            ownerId: this.options.ownerId,
            workflow: this.definition,
            input: structuredClone(this.admittedInput),
            completed: new Map(this.steps.filter((step) => step.status === "completed").map((step) => [step.id, structuredClone(step.output)])),
            signal: this.abortController.signal,
        };
    }
    settle(status, code, message) {
        if (this.settlement)
            return this.settlement;
        if (TERMINAL.has(this.status))
            return Promise.resolve();
        this.settlement = this.append(`run_${status}`, undefined, undefined, code, message).then(() => {
            this.status = status;
            if (this.deadlineTimer)
                clearTimeout(this.deadlineTimer);
        });
        return this.settlement;
    }
    append(type, step, output, code, message) {
        const append = this.eventTail.then(async () => {
            const committed = await this.options.eventStore.append({
                runId: this.options.runId,
                ownerId: this.options.ownerId,
                type,
                ...(step ? { stepId: step.id } : {}),
                ...(output === undefined ? {} : { output }),
                ...(code ? { code } : {}),
                ...(message ? { message } : {}),
            });
            this.notify(committed);
        });
        // Preserve event ordering while allowing a caller to observe an append failure.
        this.eventTail = append.catch((caughtError) => { logCaughtError("src/workflow/runtime/WorkflowRun.ts:310 WorkflowRun.append", caughtError, { runId: this.options.runId }); return undefined; });
        return append;
    }
    notify(event) {
        (RuntimeObservation.current() ?? this.options.observation)?.child({ runId: event.runId }).record("lifecycle", "workflow.changed", { entityChange: {
                entity: { type: event.stepId ? "workflow.step" : "workflow.run", id: event.stepId ? `${event.runId}:${event.stepId}` : event.runId, owner: event.ownerId, scope: "operation" },
                action: event.type, phase: event.type.endsWith("unknown") ? "result_unknown" : event.type.endsWith("failed") ? "failed" : event.type.endsWith("started") ? "started" : "confirmed",
            } });
        const observer = this.options.eventObserver;
        if (!observer)
            return;
        try {
            void Promise.resolve(observer(structuredClone(event))).catch((caughtError) => { logCaughtError("src/workflow/runtime/WorkflowRun.ts:318 WorkflowRun.notify", caughtError, { runId: this.options.runId }); return undefined; });
        }
        catch (caughtError) {
            logCaughtError("src/workflow/runtime/WorkflowRun.ts:319 WorkflowRun.notify", caughtError, { runId: this.options.runId });
            // Observers are live projections and must never affect durable state.
        }
    }
    async recoverInterruptedExecution() {
        if (TERMINAL.has(this.status) || (this.status !== "running" && this.status !== "cancelling"))
            return;
        for (const step of this.steps.filter((candidate) => candidate.status === "running")) {
            await this.append("step_unknown", { id: step.id }, undefined, "WORKFLOW_INTERRUPTED", "Workflow process ended before the step settled.");
            step.status = "unknown";
            step.error = { code: "WORKFLOW_INTERRUPTED", message: "Workflow process ended before the step settled." };
        }
        await this.settle("unknown", "WORKFLOW_INTERRUPTED", "Workflow process ended before the run settled.");
    }
    armDeadline() {
        if (this.deadlineAt === undefined || this.deadlineTimer || TERMINAL.has(this.status))
            return;
        const delay = Math.max(0, this.deadlineAt - Date.now());
        this.deadlineTimer = setTimeout(() => {
            this.deadlineRequested = true;
            this.abortController.abort("workflow_deadline_exceeded");
        }, delay);
        if (delay === 0)
            this.deadlineRequested = true;
    }
    markUnknownAfterPersistenceFailure(error) {
        if (TERMINAL.has(this.status))
            return;
        const message = error instanceof Error ? error.message : String(error);
        const activeStep = this.activeStepId ? this.steps.find((step) => step.id === this.activeStepId) : undefined;
        if (activeStep) {
            activeStep.status = "unknown";
            activeStep.error = { code: "WORKFLOW_EVENT_STORE_FAILURE", message };
        }
        this.status = "unknown";
    }
    applyEvents(events) {
        for (const event of events) {
            if (event.type === "run_started" || event.type === "run_resumed")
                this.status = "running";
            else if (event.type === "run_paused")
                this.status = "paused";
            else if (event.type === "run_cancel_requested") {
                this.status = "cancelling";
                this.cancelRequested = true;
            }
            else if (event.type.startsWith("run_"))
                this.status = event.type.slice(4);
            if (!event.stepId)
                continue;
            const step = this.steps.find((candidate) => candidate.id === event.stepId);
            if (!step)
                continue;
            if (event.type === "step_started")
                step.status = "running";
            else if (event.type === "step_completed") {
                step.status = "completed";
                step.output = structuredClone(event.output);
            }
            else if (event.type === "step_failed" || event.type === "step_unknown") {
                step.status = event.type === "step_failed" ? "failed" : "unknown";
                step.error = { code: event.code ?? "WORKFLOW_STEP_ERROR", message: event.message ?? "Workflow step did not complete." };
            }
        }
    }
}
function normalizeDeadline(value) {
    if (value === undefined)
        return undefined;
    const deadline = value instanceof Date ? value.getTime() : value;
    if (!Number.isFinite(deadline) || deadline < 0)
        throw new TypeError("Workflow deadlineAt must be a finite epoch timestamp.");
    return deadline;
}
function sameValue(left, right) {
    if (Object.is(left, right))
        return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object")
        return false;
    if (Array.isArray(left) || Array.isArray(right)) {
        return Array.isArray(left) && Array.isArray(right)
            && left.length === right.length
            && left.every((value, index) => sameValue(value, right[index]));
    }
    const leftRecord = left;
    const rightRecord = right;
    const leftKeys = Object.keys(leftRecord).sort();
    const rightKeys = Object.keys(rightRecord).sort();
    return leftKeys.length === rightKeys.length
        && leftKeys.every((key, index) => key === rightKeys[index] && sameValue(leftRecord[key], rightRecord[key]));
}
