import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  CanonicalToolCall,
  CanonicalUsage,
  MultimodalConstraints,
} from "../../model/index.js";
import type {
  PermissionContext,
  PermissionDecision,
  PermissionMode,
  PermissionResult,
} from "../../permission/index.js";
import type { AgentRunMode } from "../../agent/protocol/input.js";
import type { PilotDeckToolAuditRecorder } from "../audit/ToolAuditRecorder.js";
import type { PilotDeckElicitationChannel } from "../elicitation/PilotDeckElicitationChannel.js";
import type { PilotDeckUserDialogChannel } from "../dialog/PilotDeckUserDialogChannel.js";
import type { PilotDeckToolInputSchema, PilotDeckToolValidationResult } from "./schema.js";
import type { LspServicePort } from "../../lsp/index.js";
import type { GoalSessionPort } from "../../goal/protocol/types.js";
import type { HookExecutionIdentity } from "../../extension/hooks/protocol/input.js";

/**
 * File-history sink used by `edit_file` / `write_file` to backup files
 * before mutation (C4 §6.4 / F1 trackEdit). Wired in by the agent loop
 * when a `FileHistoryStore` is available; absent for stand-alone tool
 * runtimes (tests, scripted invocations) — affected tools tolerate the
 * missing sink and proceed without backups.
 */
export type PilotDeckToolFileHistorySink = {
  trackEdit(filePath: string, messageId: string): Promise<void>;
  /** Records the file state after a successful PilotDeck write, when supported. */
  markEditCommitted?(filePath: string, messageId: string): Promise<void>;
};

/**
 * Minimal model client surface tools may use to issue secondary model calls
 * (e.g. `agent` subagent prompts, `web_fetch` content extraction). Mirrors
 * `AgentModelRuntime` but lives in the tool protocol to avoid a tool→agent
 * dependency cycle.
 */
export type PilotDeckToolModelClient = {
  stream(request: CanonicalModelRequest, signal?: AbortSignal): AsyncIterable<CanonicalModelEvent>;
};

/**
 * Subagent fork API exposed to the `agent` tool by the AgentLoop. Lives in
 * the tool protocol layer so the tool implementation doesn't reach into
 * `agent/sub/*` directly (which would invert the dependency).
 *
 * `depth` reports the *current* subagent fork depth (0 = top-level agent;
 * each `agent` invocation hands the next-level loop `depth + 1`).
 * `maxSubagentDepth` is the cap (default 1) — the `agent` tool raises
 * `subagent_depth_exceeded` when `depth >= maxSubagentDepth`.
 */
export type PilotDeckSubagentForkApi = {
  depth: number;
  maxSubagentDepth: number;
  listDefinitions(): { id: string; description: string }[];
  isAllowedDefinition(id: string): boolean;
  /** Whether this definition launches as a Gateway-owned background task. */
  isBackgroundDefinition?(id: string): boolean;
  /** Starts a background fork without awaiting its AgentLoop completion. */
  launchBackground?(args: {
    definitionId: string;
    directive: string;
    subagentId: string;
    toolCallId?: string;
    timeoutMs?: number;
    operationDeadline?: string;
  }): Promise<{ taskId: string }>;
  fork(args: {
    definitionId: string;
    directive: string;
    subagentId: string;
    toolCallId?: string;
    abortSignal?: AbortSignal;
    timeoutMs?: number;
    operationDeadline?: string;
  }): Promise<{
    markdown: string;
    usage: CanonicalUsage;
    turns: number;
    durationMs: number;
    parsed?: Record<string, string>;
    /** Host-owned child identity, when the provider created a durable child session. */
    subagentSessionId?: string;
    /** Host-owned relative sidechain transcript location, when durable transcript storage is configured. */
    transcriptRelativePath?: string;
  }>;
};

export type PilotDeckToolKind =
  | "filesystem"
  | "shell"
  | "network"
  | "mcp"
  | "session"
  | "agent"
  | "structured_output"
  | "custom";

export type PilotDeckToolRuntimeCapability =
  | "always_on_run_context"
  | "plan_workflow"
  | "subagent_fork"
  | "user_interaction";

export type PilotDeckToolResultContent =
  | { type: "text"; text: string }
  | { type: "json"; value: unknown }
  | { type: "image"; mimeType: string; data: string; bytes?: number; detail?: "auto" | "low" | "high" }
  | { type: "pdf"; mimeType: "application/pdf"; data: string; bytes: number; pages?: number }
  | { type: "file"; path: string; mimeType?: string; description?: string };

export type PilotDeckReadFileStateEntry = {
  mtimeMs: number;
  kind: "text" | "image" | "pdf" | "notebook";
  offset?: number;
  limit?: number;
  pages?: string;
};

export type PilotDeckReadFileStateMap = Map<string, PilotDeckReadFileStateEntry>;

export type PilotDeckWriteSnapshotEntry = {
  absolutePath: string;
  mtimeMs: number;
  contentHash: string;
  /** Set when the snapshot was seeded by a ranged read (offset/limit). */
  offset?: number;
  /** Set when the snapshot was seeded by a ranged read (offset/limit). */
  limit?: number;
};

export type PilotDeckWriteSnapshotMap = Map<string, PilotDeckWriteSnapshotEntry>;

export type PilotDeckFileUpdateNotification = {
  absolutePath: string;
  relativePath: string;
  root: string;
  content: string;
  previousContent: string | null;
};

export type PilotDeckFileUpdateNotifier = {
  didChange?(update: PilotDeckFileUpdateNotification): Promise<void> | void;
  didSave?(update: PilotDeckFileUpdateNotification): Promise<void> | void;
};

export type PilotDeckToolSupplementalMessage = {
  role: "user";
  content: PilotDeckToolResultContent[];
  isMeta?: boolean;
};

export type PilotDeckToolExecutionOutput<Output = unknown> = {
  content: PilotDeckToolResultContent[];
  supplementalMessages?: PilotDeckToolSupplementalMessage[];
  data?: Output;
  metadata?: Record<string, unknown>;
};

export type PilotDeckToolAvailability =
  | { ok: true }
  | { ok: false; code: "setup_required" | "unavailable" | "failed_check"; reason: string };

export type PilotDeckToolAvailabilityContext = {
  cwd: string;
  env?: NodeJS.ProcessEnv;
};

/**
 * Tool progress event emitted via `PilotDeckToolRuntimeContext.progress`.
 * The sink is fire-and-forget — progress events MUST NOT replace the final
 * `tool_result`, MUST NOT enter the durable transcript, and MAY be dropped
 * by the caller without affecting tool correctness.
 */
export type PilotDeckToolProgressEvent = {
  type: "tool_progress";
  sessionId: string;
  turnId: string;
  toolCallId: string;
  toolName: string;
  /** Short human-friendly progress message (e.g. "stdout: ..."). */
  message: string;
  /** Optional payload (chunk text, byte counts, partial output, etc.). */
  metadata?: Record<string, unknown>;
  createdAt: string;
};

export type PilotDeckToolProgressSink = (event: PilotDeckToolProgressEvent) => void;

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
  recordTodoWrite(
    markdown: string,
    todos: PilotDeckTodoItem[],
    options: PilotDeckPlanTodoMutationOptions & { reason?: string },
  ): Promise<PilotDeckTodoItem[]>;
  writeTodos(
    todos: PilotDeckTodoUpdate[],
    options: PilotDeckPlanTodoMutationOptions & { markdown?: string; merge?: boolean; reason?: string },
  ): Promise<PilotDeckTodoItem[]>;
  markToolProgressChanged(toolName: string, options: PilotDeckPlanTodoMutationOptions): Promise<void>;
  buildPromptAddendum(): string | undefined;
  blockingMessageFor(toolName: string, isReadOnly: boolean): string | undefined;
};

export type PilotDeckToolRuntimeContext = {
  sessionId: string;
  turnId: string;
  /** Trusted host parent for natural tool hooks; never populated from tool input. */
  execution?: HookExecutionIdentity;
  cwd: string;
  abortSignal?: AbortSignal;
  subagentTimeoutMs?: number;
  /** Absolute deadline inherited from the trusted parent operation. */
  operationDeadline?: string;
  /** The tool call ID assigned by the model for the current invocation. */
  currentToolCallId?: string;
  /**
   * Optional model/provider-specific aliases for emitted tool names. These are
   * used only when the emitted name is not already registered.
   */
  toolAliases?: Record<string, string>;
  permissionMode: PermissionMode;
  permissionContext: PermissionContext;
  /**
   * Allows `ask_user_question` to use an explicitly wired elicitation channel
   * even when generic permission prompts are disabled. Defaults to false.
   */
  canElicit?: boolean;
  auditRecorder?: PilotDeckToolAuditRecorder;
  /**
   * The final allow decision for the current tool call, populated by
   * ToolRuntime after permission checks pass and before tool execution.
   * Direct tool invocations leave this unset.
   */
  currentPermissionDecision?: Extract<PermissionDecision, { type: "allow" }>;
  now?: () => Date;
  env?: NodeJS.ProcessEnv;
  maxResultBytes?: number;
  runMode?: AgentRunMode;
  /**
   * Optional streaming progress sink. Tools that produce incremental output
   * (e.g. `bash` stdout/stderr chunks) can call this to emit progress events
   * before the final result lands. Absent by default; callers opt in by
   * supplying a sink.
   */
  progress?: PilotDeckToolProgressSink;
  /**
   * Optional model client for tools that need to issue secondary model calls
   * (e.g. `agent` subagent prompts, `web_fetch` content extraction). Absent
   * when the caller didn't provide one — affected tools must report
   * `unsupported_tool` with a clear hint instead of failing silently.
   */
  model?: PilotDeckToolModelClient;
  /**
   * Optional user-elicitation channel used by `ask_user_question` and any
   * tool that requests a synchronous user answer. The host (Gateway / TUI /
   * CLI / Feishu) wires this in. Absent when no UI is connected; affected
   * tools must report `unsupported_tool`.
   */
  elicitation?: PilotDeckElicitationChannel;
  /**
   * Optional Gateway-owned free-form input dialog channel. It is only wired
   * for SDK sessions that opt into the corresponding dialog kind.
   */
  userDialog?: PilotDeckUserDialogChannel;
  /**
   * Optional file-history sink (C4). When provided, `edit_file` /
   * `write_file` call `trackEdit(filePath, messageId)` *before* mutating,
   * so a later `pilotdeck rewind` can restore the prior content. Absent
   * for stand-alone runtimes; tools tolerate the absence by simply
   * skipping backup capture (intentional — never block the edit on
   * snapshot infrastructure).
   */
  fileHistory?: PilotDeckToolFileHistorySink;
  /**
   * Optional opaque "message id" the file-history sink uses to group
   * snapshots. Set by the agent loop per user turn (typically the user
   * message UUID). When `fileHistory` is set but `messageId` is missing,
   * tools fall back to `turnId` so trackEdit still runs.
   */
  messageId?: string;
  /**
   * Subagent fork depth (C2 §6.2 / S?). Top-level agent runs at depth 0;
   * subagent forks pass `depth + 1`. The `agent` tool throws
   * `subagent_depth_exceeded` when invoked at `depth >= maxSubagentDepth`
   * (default 1, blocking nested forks). Absent → treated as 0.
   */
  subagentDepth?: number;
  /**
   * Subagent fork API (C2 §6.2). Wired in by the AgentLoop when the parent
   * supports forking; absent for stand-alone tool runtimes (tests). When
   * absent, the `agent` tool falls back to the legacy single-shot model
   * call so unit tests still work.
   */
  subagent?: PilotDeckSubagentForkApi;
  /**
   * Plan directory handle for plan-mode tools (`enter_plan_mode` /
   * `exit_plan_mode`). When plan mode is active the model may create and
   * edit markdown files under this directory, then submit one explicitly
   * via `exit_plan_mode(plan_file_path)`. Absent when PlanFileManager is
   * not configured (e.g. headless / test runtimes).
   */
  planDirectory?: {
    path: string;
    resolve(filePath: string): string | undefined;
    read(filePath: string): string | undefined;
  };
  /**
   * Optional session-scoped todo state used by plan execution flows. The
   * `todo_write` tool records checklist updates here; the runtime can enforce
   * that side-effecting tools do not run before the checklist is initialized
   * or refreshed after progress changes.
   */
  planTodo?: PilotDeckPlanTodoStateHandle;
  /**
   * Multimodal constraints of the model driving this agent session.
   * Absent when the model config doesn't declare multimodal capabilities
   * (text-only). Tools use this to decide whether to return rich content
   * (e.g. base64 images) or a text-only fallback description.
   */
  modelMultimodal?: MultimodalConstraints;
  /**
   * Current max output tokens for this session's model. Surfaced in
   * validation error hints so the model can reason about output budget
   * when planning multi-step writes.
   */
  maxOutputTokens?: number;
  /**
   * True when the model's response was truncated due to output token limit
   * (finishReason === "length"). Tools use this to produce accurate error
   * messages — e.g. distinguishing "parameter missing because output was
   * truncated" from "model failed to provide required parameter".
   */
  outputTruncated?: boolean;
  /**
   * Optional recursive tool executor used by higher-level tools such as
   * `execute_code` to dispatch nested tool calls through the same ToolRuntime
   * permission, lifecycle, audit, and result-limiting path as normal model
   * tool calls. Hosts that execute tools directly may omit this; dependent
   * tools report `unsupported_tool` instead of bypassing safety checks.
   */
  executeTool?: (
    call: PilotDeckToolCall,
    contextPatch?: Partial<PilotDeckToolRuntimeContext>,
  ) => Promise<import("./result.js").PilotDeckToolResult>;
  /**
   * Optional session-scoped cache for read_file de-duplication. The agent loop
   * keeps the map stable across turns so repeated reads of an unchanged file
   * can return a lightweight stub instead of re-injecting the full payload.
   */
  readFileState?: PilotDeckReadFileStateMap;
  /**
   * Session-scoped exact file paths that read_file may read even when they are
   * outside the workspace. Used for registered IM attachments only.
   */
  allowedReadFiles?: string[];
  /**
   * Optional session-scoped map of full-text reads that may authorize
   * subsequent write_file overwrites. Only complete text reads populate this.
   */
  writeSnapshots?: PilotDeckWriteSnapshotMap;
  /**
   * Optional sink that propagates successful file writes to host integrations
   * such as LSP bridges or editor diff views.
   */
  fileUpdateNotifier?: PilotDeckFileUpdateNotifier;
  /** Optional project-scoped LSP capability consumed by the `lsp` tool. */
  lsp?: LspServicePort;
  /** Optional session-scoped durable goal capability consumed by goal tools. */
  goal?: GoalSessionPort;
};

export type PilotDeckToolDefinition<Input = unknown, Output = unknown> = {
  /** Host module factory; a confined session never executes an unbound extension closure. */
  bindExecutionWorld?(world: import("../execution-world/ExecutionWorldBundle.js").ExecutionWorldBundle): PilotDeckToolDefinition<Input, Output>;
  name: string;
  aliases?: string[];
  title?: string;
  description: string;
  kind: PilotDeckToolKind;
  /** Runtime services that must be present before this tool can enter a scoped registry view. */
  requiredRuntimeCapabilities?: readonly PilotDeckToolRuntimeCapability[];
  inputSchema: PilotDeckToolInputSchema;
  outputSchema?: Record<string, unknown>;
  maxResultBytes?: number;
  shouldDefer?: boolean;
  alwaysLoad?: boolean;
  searchHint?: string;
  isReadOnly(input: Input): boolean;
  isConcurrencySafe(input: Input): boolean;
  isDestructive?(input: Input): boolean;
  requiresUserInteraction?(input: Input): boolean;
  isOpenWorld?(input: Input): boolean;
  validateInput?(input: Input, context: PilotDeckToolRuntimeContext): Promise<PilotDeckToolValidationResult>;
  checkAvailability?(context: PilotDeckToolAvailabilityContext): PilotDeckToolAvailability | Promise<PilotDeckToolAvailability>;
  checkPermissions?(input: Input, context: PilotDeckToolRuntimeContext): Promise<PermissionResult>;
  execute(input: Input, context: PilotDeckToolRuntimeContext): Promise<PilotDeckToolExecutionOutput<Output>>;
};

export type PilotDeckToolCall = CanonicalToolCall;
