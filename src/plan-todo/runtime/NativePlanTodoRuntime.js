import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { domainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly } from "../../always-on/runtime/NativeAutomationStorageAssembly.js";
import { requireSessionProjectionValue } from "../../session/projection/SessionProjection.js";
import { PLAN_TODO_PROJECTION_NAME, mergePlanTodos, replacePlanTodos, } from "../projection/PlanTodoProjection.js";
import { buildPlanTodoPromptAddendum, planTodoBlockingMessageFor, } from "./planTodoStateHelpers.js";
// Runtimes reading the same projection must serialize the full read/merge/write.
const mutationQueues = new WeakMap();
/** Native provider backed exclusively by the SessionRuntime event projection. */
export class NativePlanTodoRuntime {
    options;
    moduleAssembly;
    storageAssembly;
    handle;
    mutationQueue;
    constructor(options) {
        this.options = options;
        let sessionQueues = mutationQueues.get(options.projections);
        if (!sessionQueues) {
            sessionQueues = new Map();
            mutationQueues.set(options.projections, sessionQueues);
        }
        let mutationQueue = sessionQueues.get(options.sessionId);
        if (!mutationQueue) {
            mutationQueue = { tail: Promise.resolve() };
            sessionQueues.set(options.sessionId, mutationQueue);
        }
        this.mutationQueue = mutationQueue;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "PlanTodoPort", implementation: this, scope: { kind: "session", id: options.sessionId }, methods: ["forSession"],
            dependencies: [{ port: "AgentTranscriptWriter", value: options.transcript, methods: ["recordSessionEvent"] }, { port: "SessionProjectionDriver", value: options.projections, methods: ["snapshot"] }],
            state: [{ entity: "plan-todo", field: "snapshot", kind: "projection", source: "plan_todo events", revision: "session event order", persistenceOwner: "shared session transcript" }], entities: ["plan-todo"],
            lifecycle: { activate: "constructor", ready: "session projection already bound", stopAccepting: "session owner closes tool admission", drain: "shared projection/session mutation queue awaited by admitted mutations", dispose: "no owned resources; transcript borrowed", rollback: "no resource acquired" } });
        this.storageAssembly = bindNativeAutomationStorageAssembly(domainModuleAssemblySnapshot(this.moduleAssembly, this, [
            { port: "AgentTranscriptWriter", value: options.transcript, methods: ["recordSessionEvent"] },
            { port: "SessionProjectionDriver", value: options.projections, methods: ["snapshot"] },
        ]), options.moduleAssembly ? [options.moduleAssembly] : []);
        this.moduleAssembly = this.storageAssembly.records;
        this.handle = {
            getSnapshot: () => this.snapshot(),
            markPlanApproved: (plan, mutation) => {
                const command = { turnId: mutation.turnId };
                return this.enqueue(() => this.markPlanApproved(plan, command));
            },
            recordTodoWrite: (markdown, todos, mutation) => {
                const entries = todos.map(todo => ({ ...todo }));
                const command = { turnId: mutation.turnId, reason: mutation.reason };
                return this.enqueue(() => this.recordTodoWrite(markdown, entries, command));
            },
            writeTodos: (todos, mutation) => {
                const entries = todos.map(todo => ({ ...todo }));
                const command = { turnId: mutation.turnId, markdown: mutation.markdown, merge: mutation.merge, reason: mutation.reason };
                return this.enqueue(() => this.writeTodos(entries, command));
            },
            markToolProgressChanged: (toolName, mutation) => {
                const command = { turnId: mutation.turnId };
                return this.enqueue(() => this.markToolProgressChanged(toolName, command));
            },
            buildPromptAddendum: () => buildPlanTodoPromptAddendum(this.snapshot()),
            blockingMessageFor: (toolName, isReadOnly) => planTodoBlockingMessageFor(this.snapshot(), toolName, isReadOnly),
        };
    }
    forSession(sessionId) {
        if (sessionId !== this.options.sessionId) {
            throw new Error(`Plan/todo runtime belongs to ${this.options.sessionId}, not ${sessionId}.`);
        }
        return this.handle;
    }
    getModuleAssemblySnapshot() {
        return this.storageAssembly;
    }
    snapshot() {
        return requireSessionProjectionValue(this.options.projections.snapshot([PLAN_TODO_PROJECTION_NAME]), PLAN_TODO_PROJECTION_NAME);
    }
    enqueue(operation) {
        const run = this.mutationQueue.tail.then(operation, operation);
        this.mutationQueue.tail = run.then(() => undefined, () => undefined);
        return run;
    }
    async markPlanApproved(plan, mutation) {
        await this.options.transcript.recordSessionEvent(this.options.sessionId, requireTurnId(mutation), {
            type: "plan_todo_plan_changed",
            plan: plan.trim() || null,
        });
        this.observe("plan_approved", mutation.turnId);
    }
    async recordTodoWrite(markdown, todos, mutation) {
        const normalized = replacePlanTodos(todos);
        await this.recordTodoWriteEvent(normalized, {
            turnId: requireTurnId(mutation),
            mode: "markdown",
            merge: false,
            markdown,
            reason: mutation.reason,
        });
        return normalized;
    }
    async writeTodos(todos, mutation) {
        const nextTodos = mutation.merge ? mergePlanTodos(this.snapshot().todos, todos) : replacePlanTodos(todos);
        await this.recordTodoWriteEvent(nextTodos, {
            turnId: requireTurnId(mutation),
            mode: "structured",
            merge: Boolean(mutation.merge),
            markdown: mutation.markdown,
            reason: mutation.reason,
        });
        return nextTodos;
    }
    async markToolProgressChanged(toolName, mutation) {
        const state = this.snapshot();
        if (!state.approvedPlan || state.requiresInitialization || toolName === "todo_write")
            return;
        await this.options.transcript.recordSessionEvent(this.options.sessionId, requireTurnId(mutation), {
            type: "plan_todo_progressed",
            toolName,
        });
        this.observe("progressed", mutation.turnId);
    }
    async recordTodoWriteEvent(todos, input) {
        await this.options.transcript.recordSessionEvent(this.options.sessionId, input.turnId, {
            type: "plan_todo_written",
            mode: input.mode,
            merge: input.merge,
            ...(input.markdown !== undefined ? { markdown: input.markdown } : {}),
            ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
            todos: todos.map((todo) => ({ ...todo })),
        });
        this.observe("todos_written", input.turnId);
    }
    observe(action, turnId) {
        (RuntimeObservation.current() ?? this.options.observation)?.child({ sessionId: this.options.sessionId, turnId }).record("mutation", "plan-todo.changed", {
            entityChange: { entity: { type: "plan-todo", id: this.options.sessionId, owner: "session.plan-todo", scope: "session" }, action, phase: "confirmed" },
        });
    }
}
export function createNativePlanTodoRuntime(options) {
    return new NativePlanTodoRuntime(options);
}
function requireTurnId(mutation) {
    if (!mutation.turnId.trim())
        throw new Error("Plan/todo mutation requires a turn id.");
    return mutation.turnId;
}
