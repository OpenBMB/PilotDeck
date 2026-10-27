import { createPlanTodoSnapshot, parsePlanTodoSnapshot } from "../../../plan-todo/projection/PlanTodoProjection.js";
import { buildPlanTodoPromptAddendum, clonePlanTodoSnapshot, planTodoBlockingMessageFor, } from "../../../plan-todo/runtime/planTodoStateHelpers.js";
export function createHostPlanTodoPort(callModule, options) {
    const uuid = options.uuid ?? (() => Math.random().toString(36).slice(2));
    const snapshots = new Map();
    const publishedRequests = new Map();
    const handles = new Map();
    let requestSequence = 0;
    const invoke = async (sessionId, turnId, method, payload = {}) => {
        const sequence = ++requestSequence;
        const response = await callModule({
            runId: options.runId,
            operationId: options.operationId,
            ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
            requestId: `plan-todo-${uuid()}-${sequence}`,
            module: "capability",
            payload: {
                operation: "plan_todo",
                method,
                sessionId,
                turnId,
                ...payload,
            },
        });
        if (!response.ok)
            throw moduleFailure(response);
        const snapshot = parsePlanTodoSnapshot(response.payload?.snapshot);
        // A delayed response must not replace a newer validated session projection.
        if (sequence > (publishedRequests.get(sessionId) ?? 0)) {
            snapshots.set(sessionId, snapshot);
            publishedRequests.set(sessionId, sequence);
        }
        return clonePlanTodoSnapshot(snapshot);
    };
    const handleFor = (sessionId) => {
        const existing = handles.get(sessionId);
        if (existing)
            return existing;
        const snapshot = () => clonePlanTodoSnapshot(snapshots.get(sessionId) ?? createPlanTodoSnapshot());
        const handle = {
            getSnapshot: snapshot,
            async markPlanApproved(plan, mutation) {
                await invoke(sessionId, mutation.turnId, "mark_plan_approved", { plan });
            },
            async recordTodoWrite(markdown, todos, mutation) {
                const next = await invoke(sessionId, mutation.turnId, "record_todo_write", {
                    markdown,
                    todos,
                    ...(mutation.reason ? { reason: mutation.reason } : {}),
                });
                return next.todos.map((todo) => ({ ...todo }));
            },
            async writeTodos(todos, mutation) {
                const next = await invoke(sessionId, mutation.turnId, "write_todos", {
                    todos,
                    ...(mutation.markdown !== undefined ? { markdown: mutation.markdown } : {}),
                    ...(mutation.merge ? { merge: true } : {}),
                    ...(mutation.reason ? { reason: mutation.reason } : {}),
                });
                return next.todos.map((todo) => ({ ...todo }));
            },
            async markToolProgressChanged(toolName, mutation) {
                await invoke(sessionId, mutation.turnId, "mark_tool_progress", { toolName });
            },
            buildPromptAddendum: () => buildPlanTodoPromptAddendum(snapshot()),
            blockingMessageFor: (toolName, isReadOnly) => planTodoBlockingMessageFor(snapshot(), toolName, isReadOnly),
        };
        handles.set(sessionId, handle);
        return handle;
    };
    return {
        forSession: handleFor,
        async initialize(sessionId, turnId) {
            await invoke(sessionId, turnId, "read");
        },
        async refresh(sessionId, turnId) {
            await invoke(sessionId, turnId, "read");
        },
    };
}
/** Refresh a sidecar plan/todo cache after the host has executed tools. */
export function createPlanTodoAwareToolPort(delegate, planTodo) {
    return {
        list: () => delegate.list(),
        async executeAll(calls, context, execution) {
            const results = await delegate.executeAll(calls, context, execution);
            await planTodo.refresh(context.sessionId, context.turnId);
            return results;
        },
    };
}
/** Host composition observer for plan/todo projection refresh. */
export function createPlanTodoResultObserver(options) {
    return {
        async onToolResults() {
            await options.planTodo.refresh(options.sessionId, options.turnId);
        },
    };
}
function moduleFailure(response) {
    const error = new Error(String(response.error?.message ?? response.code ?? "Plan/todo module failed."));
    error.code = response.code;
    return error;
}
