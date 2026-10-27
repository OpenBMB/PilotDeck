/** Canonical session plan/todo domain types. Tool adapters re-export these shapes. */
export type PilotDeckTodoItem = {
  id?: string;
  content: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority?: string;
};

export type PilotDeckTodoUpdate = {
  id?: string;
  content?: string;
  status?: PilotDeckTodoItem["status"];
  priority?: string;
};

export type PilotDeckTodoDiagnostics = {
  writeCount: number;
  todoCount: number;
  activeCount: number;
  completedCount: number;
  cancelledCount: number;
  largeRewriteCount: number;
  deletedOpenItemCount: number;
  completedWithoutActiveCount: number;
  lastWrite?: {
    mode: "markdown" | "structured";
    merge: boolean;
    reason?: string;
    addedCount: number;
    removedCount: number;
    changedCount: number;
    deletedOpenItemCount: number;
    largeRewrite: boolean;
    allCompleted: boolean;
  };
};

export type PilotDeckTodoWriteHistoryEntry = {
  createdAt: string;
  mode: "markdown" | "structured";
  merge: boolean;
  reason?: string;
  markdown?: string;
  todos: PilotDeckTodoItem[];
  diagnostics: PilotDeckTodoDiagnostics;
};

export type PilotDeckPlanTodoStateSnapshot = {
  approvedPlan?: string;
  requiresInitialization: boolean;
  toolCallsSinceLastTodoWrite: number;
  lastMarkdown?: string;
  todos: PilotDeckTodoItem[];
  activeTodos: PilotDeckTodoItem[];
  todoHistory: PilotDeckTodoWriteHistoryEntry[];
  todoDiagnostics: PilotDeckTodoDiagnostics;
};

export type PilotDeckPlanTodoMutationOptions = {
  /** The active turn that owns this durable session mutation. */
  turnId: string;
};

export type PilotDeckPlanTodoStateHandle = {
  getSnapshot(): PilotDeckPlanTodoStateSnapshot;
  markPlanApproved(plan: string, options: PilotDeckPlanTodoMutationOptions): Promise<void>;
  recordTodoWrite(markdown: string, todos: PilotDeckTodoItem[], options: PilotDeckPlanTodoMutationOptions & { reason?: string }): Promise<PilotDeckTodoItem[]>;
  writeTodos(todos: PilotDeckTodoUpdate[], options: PilotDeckPlanTodoMutationOptions & { markdown?: string; merge?: boolean; reason?: string }): Promise<PilotDeckTodoItem[]>;
  markToolProgressChanged(toolName: string, options: PilotDeckPlanTodoMutationOptions): Promise<void>;
  buildPromptAddendum(): string | undefined;
  blockingMessageFor(toolName: string, isReadOnly: boolean): string | undefined;
};
