import type { SessionProjectionDriver } from "../../session/projection/SessionProjectionDriver.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { domainModuleAssemblySnapshot, type DomainModuleAssemblySnapshot } from "../../agent/runtime/DomainModuleAssembly.js";
import { bindNativeAutomationStorageAssembly } from "../../always-on/runtime/NativeAutomationStorageAssembly.js";
import { requireSessionProjectionValue } from "../../session/projection/SessionProjection.js";
import type { AgentTranscriptWriter } from "../../session/transcript/TranscriptWriter.js";
import type {
  PilotDeckPlanTodoMutationOptions,
  PilotDeckPlanTodoStateHandle,
  PilotDeckPlanTodoStateSnapshot,
  PilotDeckTodoItem,
  PilotDeckTodoUpdate,
} from "../protocol/types.js";
import {
  PLAN_TODO_PROJECTION_NAME,
  mergePlanTodos,
  replacePlanTodos,
} from "../projection/PlanTodoProjection.js";
import type { PlanTodoPort } from "./PlanTodoPort.js";
import {
  buildPlanTodoPromptAddendum,
  planTodoBlockingMessageFor,
} from "./planTodoStateHelpers.js";

export type NativePlanTodoRuntimeOptions = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  sessionId: string;
  transcript: AgentTranscriptWriter;
  projections: SessionProjectionDriver;
  observation?: RuntimeObservation;
};

type PlanTodoMutationQueue = { tail: Promise<void> };

// Runtimes reading the same projection must serialize the full read/merge/write.
const mutationQueues = new WeakMap<SessionProjectionDriver, Map<string, PlanTodoMutationQueue>>();

/** Native provider backed exclusively by the SessionRuntime event projection. */
export class NativePlanTodoRuntime implements PlanTodoPort {
  readonly moduleAssembly;
  private readonly storageAssembly: DomainModuleAssemblySnapshot;
  private readonly handle: PilotDeckPlanTodoStateHandle;
  private readonly mutationQueue: PlanTodoMutationQueue;

  constructor(private readonly options: NativePlanTodoRuntimeOptions) {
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

  forSession(sessionId: string): PilotDeckPlanTodoStateHandle {
    if (sessionId !== this.options.sessionId) {
      throw new Error(`Plan/todo runtime belongs to ${this.options.sessionId}, not ${sessionId}.`);
    }
    return this.handle;
  }

  getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot {
    return this.storageAssembly;
  }

  private snapshot(): PilotDeckPlanTodoStateSnapshot {
    return requireSessionProjectionValue<PilotDeckPlanTodoStateSnapshot>(
      this.options.projections.snapshot([PLAN_TODO_PROJECTION_NAME]),
      PLAN_TODO_PROJECTION_NAME,
    );
  }

  private enqueue<Result>(operation: () => Promise<Result>): Promise<Result> {
    const run = this.mutationQueue.tail.then(operation, operation);
    this.mutationQueue.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  private async markPlanApproved(plan: string, mutation: PilotDeckPlanTodoMutationOptions): Promise<void> {
    await this.options.transcript.recordSessionEvent(this.options.sessionId, requireTurnId(mutation), {
      type: "plan_todo_plan_changed",
      plan: plan.trim() || null,
    });
    this.observe("plan_approved", mutation.turnId);
  }

  private async recordTodoWrite(
    markdown: string,
    todos: PilotDeckTodoItem[],
    mutation: PilotDeckPlanTodoMutationOptions & { reason?: string },
  ): Promise<PilotDeckTodoItem[]> {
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

  private async writeTodos(
    todos: PilotDeckTodoUpdate[],
    mutation: PilotDeckPlanTodoMutationOptions & { markdown?: string; merge?: boolean; reason?: string },
  ): Promise<PilotDeckTodoItem[]> {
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

  private async markToolProgressChanged(
    toolName: string,
    mutation: PilotDeckPlanTodoMutationOptions,
  ): Promise<void> {
    const state = this.snapshot();
    if (!state.approvedPlan || state.requiresInitialization || toolName === "todo_write") return;
    await this.options.transcript.recordSessionEvent(this.options.sessionId, requireTurnId(mutation), {
      type: "plan_todo_progressed",
      toolName,
    });
    this.observe("progressed", mutation.turnId);
  }

  private async recordTodoWriteEvent(
    todos: PilotDeckTodoItem[],
    input: {
      turnId: string;
      mode: "markdown" | "structured";
      merge: boolean;
      markdown?: string;
      reason?: string;
    },
  ): Promise<void> {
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

  private observe(action: string, turnId: string): void {
    (RuntimeObservation.current() ?? this.options.observation)?.child({ sessionId: this.options.sessionId, turnId }).record("mutation", "plan-todo.changed", {
      entityChange: { entity: { type: "plan-todo", id: this.options.sessionId, owner: "session.plan-todo", scope: "session" }, action, phase: "confirmed" },
    });
  }
}

export function createNativePlanTodoRuntime(options: NativePlanTodoRuntimeOptions): NativePlanTodoRuntime {
  return new NativePlanTodoRuntime(options);
}

function requireTurnId(mutation: PilotDeckPlanTodoMutationOptions): string {
  if (!mutation.turnId.trim()) throw new Error("Plan/todo mutation requires a turn id.");
  return mutation.turnId;
}
