import type { TimelinePosition, StreamBoundary } from "../../model/protocol/timeline.js";
import type { AgentTurnResult } from "../../agent/index.js";
import type { AgentStatusMessageInput } from "../../session/transcript/TranscriptWriter.js";
import type { AgentRunMode } from "../../agent/protocol/input.js";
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
  CronUpdateInput,
  CronUpdateResult,
} from "../../cron/protocol/types.js";
import type { CronControlPort } from "../../cron/runtime/CronControlPort.js";
import type {
  AlwaysOnApplyInput,
  AlwaysOnApplyResult,
  AlwaysOnAbortInput,
  AlwaysOnAbortResult,
  AlwaysOnRerunPlanInput,
  AlwaysOnRerunPlanResult,
} from "../../always-on/protocol/AlwaysOnControlPort.js";
import type { CanonicalMessage, CanonicalUsage } from "../../model/index.js";
import type { TelemetryExecutionKind, TelemetryModule } from "../../telemetry/index.js";
import type { SessionInfo as ProjectSessionInfo } from "../../session/index.js";
import type {
  PilotDeckElicitationAnswer,
  PilotDeckElicitationQuestion,
} from "../../tool/elicitation/PilotDeckElicitationChannel.js";
import type { FormDialogSchema } from "../../tool/dialog/FormDialogSchema.js";
import type {
  WebListProjectsResult as WebUiListProjectsResult,
  WebProjectSummary as WebUiProjectSummary,
  WebReadSessionMessagesInput as WebUiReadSessionMessagesInput,
  WebReadSessionMessagesResult as WebUiReadSessionMessagesResult,
  WebReadSubagentMessagesInput as WebUiReadSubagentMessagesInput,
  WebReadSubagentMessagesResult as WebUiReadSubagentMessagesResult,
  WebForkSessionInput as WebUiForkSessionInput,
  WebForkSessionResult as WebUiForkSessionResult,
  WebReplaceLastTurnInput as WebUiReplaceLastTurnInput,
  WebReplaceLastTurnResult as WebUiReplaceLastTurnResult,
  WebFinalizeLastTurnReplacementInput as WebUiFinalizeLastTurnReplacementInput,
  WebFinalizeLastTurnReplacementResult as WebUiFinalizeLastTurnReplacementResult,
} from "../../web/client/protocol.js";
import type {
  SkillCreateInput,
  SkillCreateResult,
  SkillDeleteInput,
  SkillDeleteResult,
  SkillImportInput,
  SkillImportResult,
  SkillAddressInput,
  SkillReadResult,
  SkillScanInput,
  SkillScanResult,
  SkillValidateInput,
  SkillValidationResult,
  SkillWriteInput,
  SkillWriteResult,
  SkillsListInput,
  SkillsListResult,
} from "../../extension/skills/types.js";
import type { InteractionConnectionBinding, InteractionReconnectResult } from "../../interaction/index.js";
import type {
  StaffDeckSopResumeResult,
  StaffDeckSopStatusSnapshot,
} from "../../sop/staffdeck/types.js";

export type GatewayChannelKey =
  | "cli" | "tui" | "feishu" | "weixin" | "qq" | "web" | "test"
  | "telegram" | "discord" | "slack" | "matrix" | "mattermost"
  | "signal" | "whatsapp" | "bluebubbles"
  | "dingtalk" | "wecom" | "wecom_callback"
  | "email" | "sms" | "homeassistant"
  | "api_server" | "webhook"
  | (string & {});

export type GatewayMode = "default" | "plan" | "bypassPermissions";

export type GatewaySopStatusInput = {
  sessionKey: string;
  projectKey?: string;
  /** Transient normal SD approver credential; authenticated at the host root, never persisted. */
  approverAuthorization?: string;
};

export type GatewaySopStatusResult = StaffDeckSopStatusSnapshot | null;

export type GatewaySopExecutionInput = {
  projectKey?: string;
  operation: "run_sop" | "sop_status" | "sop_result" | "sop_wait" | "sop_cancel" | "sop_retry" | "sop_events" | "sop_resume_execution";
  input: Record<string, unknown>;
  approverAuthorization?: string;
};

export type GatewaySopResumeInput = GatewaySopStatusInput & {
  requestId: string;
  waitId: string;
  source: "human" | "external_task";
  message: string;
  expectedRevision?: number;
  slotUpdates?: Record<string, unknown>;
};

export type GatewaySopResumeResult = StaffDeckSopResumeResult;

export type ChannelAttachment = {
  type: "file" | "image" | "text" | "unknown";
  name?: string;
  path?: string;
  mimeType?: string;
  content?: string;
  bytes?: number;
  metadata?: Record<string, unknown>;
};

export type GatewayTrustedContextMessage = {
  text: string;
  source: string;
  purpose: "material_context" | "skill_context" | "application_context";
  scope: "turn";
};

/** Host-owned authorization boundary for trusted context; shape validation is not authentication. */
export type GatewayTrustedContextAuthorizer = {
  authorize(input: {
    sessionKey: string;
    projectKey?: string;
    channelKey: GatewayChannelKey;
    context: GatewayTrustedContextMessage;
  }): Promise<{ principal: string; source: string }>;
};

/** Host-owned authorization boundary for native transcript projections. */
export type GatewayNativeArchiveOperation = "manifest" | "entries" | "artifact";
export type GatewayNativeArchiveAuthorizationInput = {
  operation: GatewayNativeArchiveOperation;
  sessionKey: string;
  projectKey?: string;
  artifactName?: string;
};
export type GatewayNativeArchiveAuthorizer = {
  authorize(input: GatewayNativeArchiveAuthorizationInput): void | Promise<void>;
};

export type GatewayOutboundAttachment = {
  type: "file" | "image" | "text" | "unknown";
  name?: string;
  path?: string;
  mimeType?: string;
  content?: string;
  bytes?: number;
  source: "tool_result" | "media_reference" | "local_path";
  metadata?: Record<string, unknown>;
};

export type TurnUsage = CanonicalUsage;

export type GatewaySubmitTurnInput = {
  sessionKey: string;
  channelKey: GatewayChannelKey;
  message: string;
  projectKey?: string;
  /** Override the agent session's working directory for this session. */
  workspaceCwd?: string;
  attachments?: ChannelAttachment[];
  uploadedAttachments?: UploadedAttachmentRef[];
  /** Gateway-verified context projected into this turn only. */
  trustedContext?: GatewayTrustedContextMessage[];
  /** A one-turn model override. Persisted session preferences are managed separately. */
  modelOverride?: ExplicitModelSelection;
  /** Submitted choice: used for this turn and recorded with accepted input; never updates the Web global preference. */
  modelSelection?: SessionModelSelection;
  runMode?: AgentRunMode;
  mode?: GatewayMode;
  /** The user's actual permission preference before plan-mode override. */
  basePermissionMode?: GatewayMode;
  /** Allow model-visible plan mode tools for this turn. Defaults to true only for explicit plan-mode turns. */
  allowPlanModeTools?: boolean;
  /**
   * Whether the submitting host can answer mid-turn user prompts such as
   * permission requests or ask_user_question elicitation. Headless CLI runs
   * set this false so the agent avoids tools that would otherwise hang.
   */
  canPrompt?: boolean;
  /**
   * Whether the submitting SDK can answer native `ask_user_question`
   * elicitation independently of permission prompts. Omitted by every
   * non-SDK caller and therefore defaults to the historical behaviour.
   */
  canElicit?: boolean;
  runId?: string;
  maxTurns?: number;
  /** Hard wall-clock limit for this turn. The gateway aborts and closes the session when exceeded. */
  timeoutMs?: number;
  /** SDK tool surface filters applied when creating the session runtime. */
  allowedTools?: string[];
  disallowedTools?: string[];
  /** Optional Claude-like permission adapter; native modes remain unchanged. */
  sdkPermissionMode?: "acceptEdits" | "dontAsk";
  /**
   * SDK-only session inputs. Gateway owns their lifetime and applies them
   * before it creates an AgentSession; AgentLoop never reads this envelope.
   */
  sdkSessionConfig?: GatewaySessionSdkConfig;
  telemetry?: {
    ownerModule?: TelemetryModule;
    executionKind?: TelemetryExecutionKind;
    phase?: string;
  };
  /**
   * Channel-specific synthetic messages appended to the turn input.
   * These are stored in the transcript with `metadata.synthetic: true`
   * so they are visible to the model but hidden from the Web UI.
   */
  syntheticMessages?: Array<{ text: string; purpose?: string }>;
  /** @internal server-side binding used to scope reconnectable interaction requests. */
  interactionBinding?: InteractionConnectionBinding;
};

export type GatewayRunRefInput = { sessionKey: string; runId: string; projectKey?: string };
export type GatewayRunRecord = {
  sessionKey: string;
  projectKey?: string;
  runId: string;
  state: "accepted" | "running" | "completed" | "failed" | "aborted" | "interrupted";
  revision: number;
  lastSeq: number;
  acceptedAt: string;
  updatedAt: string;
  result?: GatewayEvent;
};
export type GatewayRunEventsInput = GatewayRunRefInput & { afterSeq?: number; limit?: number };
export type GatewayRunEventsResult = { events: Array<{ seq: number; event: GatewayEvent }>; nextSeq?: number; gap?: boolean };

export type GatewayReconnectInteractionInput = {
  sessionKey: string;
  previousBinding?: InteractionConnectionBinding;
  /** Filled by the WS adapter; direct callers may provide it explicitly. */
  nextBinding?: InteractionConnectionBinding;
};

export type GatewayReconnectInteractionResult = InteractionReconnectResult;

export type GatewayDisconnectInteractionInput = {
  sessionKey: string;
  binding: InteractionConnectionBinding;
};

export type GatewayDisconnectInteractionResult = {
  disconnected: boolean;
  preserveTurn: boolean;
};

/** Restrictive, session-local tool visibility policy owned by the Gateway. */
export type GatewayToolSandboxPolicy = {
  type?: "tool_policy";
  filesystem?: "read_only" | "deny";
  network?: "deny";
  process?: "deny";
};

export type GatewaySessionSandboxPolicy = GatewayToolSandboxPolicy;

/** Gateway-only metadata for native, plugin, or MCP tools withheld from the initial model schema. */
export type GatewayDeferredTool = { name: string; searchHint?: string };

export type GatewaySessionSdkConfig = {
  /**
   * Creates a Gateway-owned ephemeral session. Its transcript and runtime
   * artifacts never use project session storage and it cannot be resumed.
   */
  persistSession?: false;
  /** Replaces the assembled PilotDeck system prompt for this SDK session. */
  systemPrompt?: string;
  /** Addendum appended after PilotDeck's normal assembled system prompt. */
  appendSystemPrompt?: string;
  /** Applied only while this SDK session is in native plan mode. */
  planModeInstructions?: string;
  /** Claude-like session adapter mode; native permission mode stays unchanged. */
  permissionMode?: "acceptEdits" | "dontAsk";
  /** Single-hop aliases resolved by the existing AgentLoop tool lookup. */
  toolAliases?: Record<string, string>;
  /**
   * Canonical session tool names withheld until the Gateway-owned
   * `search_tools` catalog matches them. This only controls model visibility.
   */
  deferredTools?: GatewayDeferredTool[];
  /** Additional absolute roots accepted by the existing PermissionContext. */
  additionalWorkingDirectories?: string[];
  /**
   * SDK-only structured-output contract. The gateway scopes the schema to
   * the existing `structured_output` tool and asks the existing AgentLoop to
   * stop after that tool returns. It is not a provider-specific JSON mode.
   */
  outputFormat?: { type: "json_schema"; schema: Record<string, unknown> };
  /** SDK-defined subagent presets applied only to this session's existing agent tool. */
  agents?: Record<string, GatewaySdkAgentDefinition>;
  /**
   * Gateway-resolved skill visibility for this session. An explicit list only
   * filters the prompt projection and read_skill access; it never mutates the
   * project PluginRuntime.
   */
  skills?: string[] | "all";
  /**
   * Gateway-local plugin directories applied only to this SDK session. The
   * Gateway loads and owns their lifecycle; they do not alter project plugin
   * discovery or another session's extension surface.
   */
  plugins?: Array<{ type: "local"; path: string }>;
  /**
   * Serializable bridge configuration for SDK-owned hook callbacks. Callback
   * functions stay in the SDK process; the Gateway turns these entries into
   * ordinary native HTTP hooks before constructing the AgentSession.
   */
  hooks?: {
    url: string;
    headers?: Record<string, string>;
    events: Partial<Record<string, Array<{ matcher?: string; timeout?: number }>>>;
  };
  /** Include hook execution lifecycle events in the SDK stream. */
  includeHookEvents?: boolean;
  /** Include transient native tool progress in the SDK stream for this session. */
  agentProgressSummaries?: boolean;
  /** Surface child-agent text as typed SDK stream events, without transcript mutation. */
  forwardSubagentText?: boolean;
  /** Request one Gateway-owned post-turn prompt suggestion for successful turns. */
  promptSuggestions?: boolean;
  /** Restrictive model-visible tool policy; never an OS/container sandbox. */
  sandbox?: GatewaySessionSandboxPolicy;
  /** Dialog kinds enabled by the SDK callback for this session. */
  userDialogKinds?: Array<"input" | "select" | "confirm" | "form">;
  /** Selected Gateway-owned output style name for this SDK session. */
  outputStyle?: string;
  /**
   * Gateway-model-catalog reference used after a pre-content retryable model
   * failure. Gateway resolves and owns this session-scoped fallback; the SDK
   * never selects a provider itself.
   */
  fallbackModel?: string;
  /**
   * Gateway-owned restrictive policy tier supplied by an embedding SDK.
   * It cannot grant access or persist configuration; deny/ask entries are
   * compiled to native PermissionRule values only for this session.
   */
  managedPermissions?: {
    deny: string[];
    ask: string[];
    defaultMode?: "plan";
    /** Restrictive policy may disable prompts but cannot enable them. */
    canPrompt?: false;
  };
  /**
   * Restrictive model-visible tool policy supplied by the SDK session. It is
   * applied after native, extension, and MCP discovery; it can only remove
   * tool definitions and never grants permission or starts a handler.
   */
  managedTools?: {
    allow: string[];
    deny: string[];
  };
  /**
   * Restrictive provider/model selector policy for this SDK session. It can
   * only reject the Gateway's resolved primary, fallback, or subagent model;
   * provider configuration and credentials remain host-owned.
   */
  managedModels?: {
    allow: string[];
    deny: string[];
  };
  /**
   * Gateway-owned, non-secret session overlay. The SDK never resolves paths
   * or writes a settings file: the Gateway validates these values and may
   * additionally resolve the selected host-local source layers.
   */
  settings?: {
    agent?: {
      model?: string | null;
      fallbackModel?: string | null;
      maxContextTokens?: number;
      maxOutputTokens?: number;
      thinking?: { enabled: boolean; budgetTokens?: number };
      subagents?: { default?: string | null; timeoutMs?: number; maxDepth?: number };
    };
  };
  /** Selects Gateway-owned sources; order is fixed by the Gateway policy. */
  settingSources?: Array<"managed" | "user" | "project" | "local">;
};

export type GatewayOutputStyle = {
  name: string;
  description?: string;
  plugin?: string;
  source?: "builtin" | "global" | "project";
};
export type GatewayOutputStylesListInput = { projectKey?: string; sessionKey?: string };
export type GatewayOutputStylesListResult = { styles: GatewayOutputStyle[]; selected?: string };
export type GatewaySetOutputStyleInput = { sessionKey: string; projectKey?: string; name: string | null };
export type GatewaySetOutputStyleResult = { applied: boolean; selected?: string };
export type GatewayReloadOutputStylesInput = { projectKey?: string };
export type GatewayReloadOutputStylesResult = { reloaded: boolean; changed: string[]; reason?: "unsupported" };
export type GatewayUsageSnapshotInput = { sessionKey?: string; projectKey?: string };
export type GatewayUsageSnapshotResult = {
  scope: "session" | "project";
  sessionId?: string;
  /** Missing means the server has not declared snapshot availability. */
  availability?: "available" | "unavailable";
  aggregate?: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCost: number;
    totalBaselineCost: number;
    totalSavedCost: number;
    perScenario: Record<string, number>;
    perModel: Record<string, number>;
    perProvider: Record<string, number>;
    perTier: Record<string, number>;
    perRole: Record<string, number>;
    /** Number of requests grouped by the provenance of their cost amount. */
    costSources: Partial<Record<"provider_reported" | "configured_price" | "built_in_estimate" | "fallback_estimate" | "legacy_unknown" | "unknown", number>>;
    /** Missing means completeness is unknown; numeric amounts are known subtotals. */
    completeness?: { unknownUsageCount: number; unknownCostCount: number; legacyUnknownCount: number };
  };
  requests?: Array<{
    turnId?: string;
    provider: string;
    model: string;
    role?: "main" | "subagent";
    usage: Record<string, unknown>;
    usageSource?: "provider" | "estimated" | "unknown";
    cost?: { input: number; output: number; cacheRead: number; total: number };
    costSource?: "provider_reported" | "configured_price" | "built_in_estimate" | "fallback_estimate" | "legacy_unknown" | "unknown";
    startedAt: string;
    endedAt: string;
  }>;
};

export type GatewayModelUsageRole = {
  totalRequests: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  totalCost: number;
  /** Number of requests grouped by the provenance of their cost amount. */
  costSources: Partial<Record<"provider_reported" | "configured_price" | "built_in_estimate" | "fallback_estimate" | "legacy_unknown" | "unknown", number>>;
  /** Missing means completeness is unknown; totalCost is a known subtotal. */
  completeness?: { unknownUsageCount: number; unknownCostCount: number; legacyUnknownCount: number };
};

/** Gateway-owned per-model accounting. Costs use the same native/provider pricing path as Router stats. */
export type GatewayModelUsage = GatewayModelUsageRole & {
  provider: string;
  model: string;
  roles: Partial<Record<"main" | "subagent", GatewayModelUsageRole>>;
};

export type GatewayModelUsageSnapshotInput = GatewayUsageSnapshotInput;
export type GatewayModelUsageSnapshotResult = {
  scope: "session" | "project";
  sessionId?: string;
  /** Empty models with unavailable does not mean known zero usage. */
  availability?: "available" | "unavailable";
  models: GatewayModelUsage[];
};

/** Existing host agent-tool definition; execution-provider/workflow selection is unavailable. */
export type GatewaySdkAgentDefinition = {
  description: string;
  prompt: string;
  /** Start the existing agent-tool fork as a Gateway-owned detached task. */
  background?: boolean;
  /** Gateway-local model catalog reference; resolved before AgentSession construction. */
  model?: string;
  tools?: string[];
  disallowedTools?: string[];
  maxTurns?: number;
  effort?: "low" | "medium" | "high";
  permissionMode?: "default" | "plan" | "bypassPermissions";
  /**
   * MCP servers are started for an individual fork and disposed when it ends.
   * A string references an SDK-session MCP endpoint; the Gateway resolves it
   * into an immutable fork-local endpoint before AgentSession construction.
   */
  mcpServers?: Record<string, GatewayMcpServerConfig> | Array<string | Record<string, GatewayMcpServerConfig>>;
  /** Gateway-resolved, fork-local skill visibility. */
  skills?: string[] | "all";
  /** `disabled` suppresses the project's native memory resolver for this fork. */
  memory?: "inherit" | "disabled";
  /** Static user context prepended to this child fork before its parent directive. */
  initialPrompt?: string;
  /** Named session-scoped AgentDefinition that observes this child run. */
  observer?: string;
  /** Optional postamble appended to the observer's read-only activity digest. */
  observerMessage?: string;
  /** SDK-provided child-only system reminder; never applied to the parent session. */
  criticalSystemReminder_EXPERIMENTAL?: string;
};

export type GatewaySteerTurnInput = {
  sessionKey: string;
  runId: string;
  itemId: string;
  message: string;
  projectKey?: string;
  attachments?: ChannelAttachment[];
  uploadedAttachments?: UploadedAttachmentRef[];
};

export type GatewaySteerTurnResult = {
  accepted: boolean;
  reason?: "no_active_turn" | "turn_mismatch" | "turn_closing" | "cancelled";
};

/**
 * The only deferred-hook effect with a safe native ownership boundary:
 * context is injected through the existing mid-turn steer mailbox. Earlier
 * lifecycle decisions cannot be retroactively changed after a hook defers.
 */
export type GatewayAsyncHookResultOutput = {
  hookSpecificOutput?: {
    hookEventName?: string;
    additionalContext?: string;
  };
};

export type GatewayAsyncHookResultInput = {
  sessionKey: string;
  invocationId: string;
  output: GatewayAsyncHookResultOutput;
};

export type GatewayAsyncHookResult = {
  invocationId: string;
  status: "delivered" | "duplicate" | "expired" | "unknown";
};

export type GatewayCancelSteerInput = {
  sessionKey: string;
  runId: string;
  itemId: string;
};

export type GatewayCancelSteerResult = {
  cancelled: boolean;
  reason?: "no_active_turn" | "turn_mismatch" | "too_late";
};

export type GatewayRecordAgentStatusMessageInput = {
  sessionKey: string;
  turnId: string;
  projectKey?: string;
  status: AgentStatusMessageInput;
};

type GatewayTurnScopedEventMetadata = {
  timeline?: TimelinePosition;
  streamBoundary?: StreamBoundary;
  streamState?: "open" | "closed";
  /**
   * Stable id of the active turn that produced this event. Turn-scoped events
   * carry it so streaming clients can match deltas with lifecycle boundaries.
   */
  runId?: string;
};

export type GatewayEvent = GatewayTurnScopedEventMetadata & (
  | { type: "turn_started"; runId: string }
  | { type: "input_accepted"; runId: string; modelSelection?: SessionModelSelection }
  | { type: "steer_applied"; itemId: string; message: CanonicalMessage }
  | { type: "steer_unapplied"; itemId: string; reason: "turn_ended" }
  | { type: "model_request_started"; model?: string; provider?: string }
  | {
      type: "model_selection_changed";
      provider: string;
      model: string;
      source: "turn" | "session" | "router" | "default";
      reasoning?: number;
      /** @deprecated Provider adapters may ignore temperature. */
      temperature?: number;
      speed?: number;
    }
  | { type: "assistant_block"; blockId: string; kind: "text" | "thinking"; text: string; model?: string }
  | { type: "assistant_stream_end" }
  | { type: "assistant_text_delta"; text: string; model?: string; blockId?: string }
  /** Opt-in post-turn UI guidance; it is not a transcript message. */
  | { type: "prompt_suggestion"; suggestion: string }
  | { type: "assistant_attachment"; attachment: GatewayOutboundAttachment }
  | { type: "file_artifacts"; artifacts: import("../../session/artifacts/FileArtifact.js").FileArtifact[] }
  | { type: "assistant_thinking_delta"; text: string; blockId?: string }
  /** Opt-in child text projection; it is not part of the parent assistant output. */
  | { type: "subagent_text_delta"; subagentId: string; subagentType: string; text: string }
  | { type: "tool_call_started"; toolCallId: string; name: string; argsPreview?: string }
  /** Transient progress from a running tool; never persisted as a tool result. */
  | {
      type: "tool_progress";
      toolCallId: string;
      toolName: string;
      message: string;
      metadata?: Record<string, unknown>;
      createdAt: string;
    }
  | {
      type: "tool_call_finished";
      toolCallId: string;
      ok: boolean;
      resultPreview?: string;
      resultLineCount?: number;
      resultBytes?: number;
      toolName?: string;
      resultPath?: string;
      /**
       * Inline image results — emitted when the tool returns one or more
       * `PilotDeckToolResultContent { type: "image" }` blocks (e.g. `read_file`
       * on a PNG/JPG, or PDF-page rendering). Hosts render these alongside
       * the tool's row so the user sees the picture next to the call site
       * instead of in a stray user-side bubble. Empty when no images were
       * returned. Base64 payloads should already be size-budgeted by the tool.
       */
      images?: Array<{
        mimeType: string;
        data: string;
        bytes?: number;
        detail?: "auto" | "low" | "high";
      }>;
      /**
       * `PilotDeckToolErrorCode` of the underlying failure when `ok === false`.
       * Hosts use this to render type-specific affordances — e.g. the Web UI
       * only surfaces the "Add to Allowed Tools" suggestion for
       * `permission_denied` / `permission_required`, not for execution
       * failures like a non-zero shell exit code.
       */
      errorCode?: string;
      /** Structured data from the tool result (e.g. planFilePath for exit_plan_mode). */
      data?: Record<string, unknown>;
    }
  | { type: "tool_result_detail_available"; toolCallId: string; resultPath?: string; fullText?: string }
  | { type: "permission_request"; requestId: string; toolName: string; toolCallId?: string; payload: unknown }
  /**
   * Native permission resolution after a tool is denied. Unlike
   * `permission_request`, this has no Gateway request id because the
   * permission decision lifecycle has already completed.
   */
  | { type: "permission_denied"; toolName: string; reason: string }
  | { type: "hook_started"; hookName: string; hookEvent: string }
  | {
      type: "hook_response";
      hookName: string;
      hookEvent: string;
      stdout: string;
      stderr: string;
      exitCode?: number;
      outcome: "success" | "blocking" | "non_blocking_error" | "cancelled" | "timeout";
      asyncInvocationId?: string;
      asyncTimeoutMs?: number;
    }
  | {
      type: "hook_async_result";
      invocationId: string;
      hookName: string;
      hookEvent: string;
      status: "delivered" | "expired";
    }
  /**
   * B1 elicitation request: a tool (`ask_user_question`) wants the host
   * channel to render a multiple-choice dialog. The host MUST eventually
   * call `Gateway.respondElicitation({ requestId, answer })` so the
   * waiting tool can resume.
   */
  | {
      type: "elicitation_request";
      requestId: string;
      toolCallId: string;
      toolName: string;
      previewFormat?: "html" | "markdown";
      questions: PilotDeckElicitationQuestion[];
      metadata?: Record<string, unknown>;
    }
  /**
   * Surfaced when the agent loop is aborted while a question is still
   * pending. The host should dismiss the dialog without expecting an
   * answer — `respondElicitation` is no longer required for this id.
   */
  | { type: "elicitation_cancelled"; requestId: string; reason?: string }
  | {
      type: "user_dialog_request";
      wait?: GatewayUserDialogWait;
      requestId: string;
      dialogKind: "input";
      toolCallId: string;
      toolName: string;
      prompt: string;
      placeholder?: string;
      allowEmpty?: boolean;
    }
  | {
      type: "user_dialog_request";
      wait?: GatewayUserDialogWait;
      requestId: string;
      dialogKind: "select";
      toolCallId: string;
      toolName: string;
      prompt: string;
      choices: Array<{ value: string; label?: string; description?: string }>;
      defaultValue?: string;
    }
  | {
      type: "user_dialog_request";
      wait?: GatewayUserDialogWait;
      requestId: string;
      dialogKind: "confirm";
      toolCallId: string;
      toolName: string;
      prompt: string;
      confirmLabel?: string;
      cancelLabel?: string;
      defaultValue?: boolean;
    }
  | {
      type: "user_dialog_request";
      wait?: GatewayUserDialogWait;
      requestId: string;
      dialogKind: "form";
      toolCallId: string;
      toolName: string;
      prompt: string;
      schema: FormDialogSchema;
    }
  | {
      type: "user_dialog_cancelled";
      requestId: string;
      dialogKind: "input" | "select" | "confirm" | "form";
      reason?: string;
    }
  | { type: "structured_output"; payload: unknown }
  | { type: "plan_mode_changed"; mode: GatewayMode | (string & {}) }
  | { type: "config_changed"; changedPaths: string[]; changeClasses: string[] }
  | { type: "worktree_created"; runId: string; cwd: string }
  | { type: "worktree_removed"; cwd: string }
  | {
      type: "context_budget";
      used: number;
      displayUsed?: number;
      budgetUsed?: number;
      /** Local tokenizer estimate retained for diagnostics. */
      localEstimateTokens?: number;
      displayTokens?: number;
      estimateSource?: "estimator" | "usage";
      usageTokens?: number;
      calibrationActualInputTokens?: number;
      calibrationEstimatedInputTokens?: number;
      total: number;
      totalContextTokens?: number;
      maxContextTokens?: number;
      effectiveTotal?: number;
      effectiveContextTokens?: number;
      maxOutputTokens?: number;
      reservedOutputTokens?: number;
      warningRatio?: number;
      blockingRatio?: number;
      ratio: number;
      state: "ok" | "warning" | "blocking";
      source?: "provider" | "calibrated" | "local";
      exact?: boolean;
      estimatorError?: string;
      /** Local-tokenizer request composition; older Gateways omit this. */
      breakdown?: {
        source: "local_estimate";
        total: number;
        system: number;
        tools: number;
        messages: number;
        mcp: number;
        memory: number;
      };
    }
  | {
      type: "turn_completed";
      usage: TurnUsage;
      finishReason: AgentTurnResult["stopReason"] | string;
      /** Host-owned terminal classification; optional for old Gateways. */
      resultType?: AgentTurnResult["type"];
      errors?: AgentTurnResult["errors"];
    }
  | { type: "agent_status"; event: string; detail?: Record<string, unknown> }
  | {
      type: "error";
      message: string;
      code?: string;
      recoverable: boolean;
      userHint?: string;
      providerError?: {
        provider?: string;
        protocol?: string;
        status?: number;
        code?: string;
        message?: string;
        raw?: string;
      };
    }
);

/** Serializable public projection of a still-pending Gateway user dialog. */
export type GatewayUserDialogRequestEvent = Extract<GatewayEvent, { type: "user_dialog_request" }>;
export type GatewayUserDialogWait = {
  id: string;
  owner: "gateway-user-dialog-channel";
  scope: { sessionId: string; projectKey?: string };
  /** Original tool-call identity, not a host operation id. */
  operationId?: string;
  generation: string;
  reason: "user-input";
  inputKind: "input" | "select" | "confirm" | "form";
  recovery: "process-local" | "next-turn-context";
  confirmation: "process-local";
};
export type GatewayUserDialogConfirmation = {
  id: string;
  waitId: string;
  operationId?: string;
  generation: string;
  level: "process-local" | "durable-context";
  accepted: true;
  handoff: "confirmed" | "unavailable";
  consumption: "unavailable";
};
export type GatewayUserDialogResponseReceipt = {
  delivered: boolean;
  recovered?: true;
  reason?: "gateway_restarted";
  confirmation?: GatewayUserDialogConfirmation;
};
/**
 * A dialog preserved long enough to report that the owning Gateway process
 * restarted. The original AgentLoop promise cannot resume. A renderer may
 * submit an answer once; Gateway validates it and stores it as durable user
 * context for a later, newly submitted turn.
 */
export type GatewayRecoveredUserDialog = {
  type: "user_dialog_terminated";
  request: GatewayUserDialogRequestEvent;
  reason: "gateway_restarted";
  terminatedAt: string;
  /** A valid response becomes durable context for a separately submitted turn. */
  recovery?: "next_turn_context";
};

export type GatewayActiveTurnSnapshotInput = {
  sessionKey: string;
  /** Defaults to true. Set false for status-only polling. */
  includeEvents?: boolean;
};

export type GatewayActiveTurnSnapshot = {
  active: boolean;
  sessionKey: string;
  runId?: string;
  /**
   * Volatile replay events for an active turn, or for the short terminal
   * grace window immediately after it completes. Durable transcript history
   * remains the source of truth after that window expires.
   */
  events: GatewayEvent[];
  truncated?: boolean;
  /** The snapshot is a short-lived terminal replay rather than an active turn. */
  terminal?: boolean;
};

export type GatewayMcpServerStatusInput = { projectKey?: string; sessionKey?: string };
export type GatewayMcpServerStatusResult = { servers: Array<{ name: string; status: string; error?: string }> };
/** Gateway-only metadata for MCP tools withheld from the first model schema. */
export type GatewayMcpDeferredTool = GatewayDeferredTool;
export type GatewayMcpServerConfig =
  | { type: "stdio"; command: string; args?: string[]; env?: Record<string, string>; cwd?: string; timeout?: number; deferredTools?: GatewayMcpDeferredTool[] }
  | { type: "streamable_http"; url: string; headers?: Record<string, string>; timeout?: number; deferredTools?: GatewayMcpDeferredTool[] }
  /** Legacy MCP SSE endpoint. New integrations should prefer streamable_http. */
  | { type: "sse"; url: string; headers?: Record<string, string>; timeout?: number; deferredTools?: GatewayMcpDeferredTool[] };
export type GatewaySetMcpServersInput = {
  sessionKey: string;
  projectKey?: string;
  servers: Record<string, GatewayMcpServerConfig>;
};
export type GatewayMcpSetServersResult = {
  added: string[];
  removed: string[];
  errors: Array<{ name: string; error: string }>;
};
export type GatewayMcpServerControlInput = { sessionKey: string; projectKey?: string; serverName: string };
export type GatewayMcpServerToggleInput = GatewayMcpServerControlInput & { enabled: boolean };
/** Session-scoped, tighten-only permission override for one MCP server. */
export type GatewayMcpPermissionModeOverrideInput = GatewayMcpServerControlInput & {
  mode: "default" | "auto" | null;
};
export type GatewayMcpPermissionModeOverrideResult = { warning?: string };
export type GatewayProjectFileReadInput = { projectKey: string; path: string; maxBytes?: number; encoding?: "utf-8" | "base64" };
export type GatewayProjectFileReadResult = { path: string; content: string; encoding: "utf-8" | "base64" };
export type GatewaySetPermissionModeInput = { sessionKey: string; mode: GatewayMode };
/** Session-scoped subset of Claude's flag-layer settings. Values are
 * intentionally opaque at the wire boundary and validated by the Gateway. */
export type GatewayApplyFlagSettingsInput = {
  sessionKey: string;
  projectKey?: string;
  settings: Record<string, unknown>;
};
export type GatewayApplyFlagSettingsResult = {
  applied: string[];
  cleared: string[];
};
/** Persisted, Gateway-hosted local settings.  This is intentionally distinct
 * from session-scoped flag settings: the server owns the local config path. */
export type GatewayUpdateSettingsInput = {
  source: "localSettings";
  settings: Record<string, unknown>;
};
export type GatewayUpdateSettingsResult = {
  applied: string[];
  cleared: string[];
  changedPaths: string[];
};
/** Redacted host-owned configuration snapshot for SDK settings inspection. */
export type GatewayResolvedSettingsSource = {
  kind: "default" | "project" | "env";
  priority: number;
  loadedAt: string;
  path?: string;
  contentHash?: string;
  phase?: "bootstrap" | "merge";
};
export type GatewayResolvedSettingsDiagnostic = {
  code: string;
  severity: "info" | "warning" | "error" | "fatal";
  message: string;
  path?: string;
  source?: Pick<GatewayResolvedSettingsSource, "kind" | "path" | "phase">;
  hint?: string;
  redactedValue?: string;
  recoverable?: boolean;
};
export type GatewayResolvedSettingsResult = {
  schemaVersion: number;
  version: number;
  loadedAt: string;
  contentHash: string;
  /** `config` is redacted by the host before it reaches the Gateway wire. */
  config: Record<string, unknown>;
  sources: GatewayResolvedSettingsSource[];
  diagnostics: GatewayResolvedSettingsDiagnostic[];
};
export type GatewayThinkingConfig = {
  enabled: boolean;
  mode?: "default" | "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  budgetTokens?: number;
};
export type GatewaySetSessionThinkingInput = { sessionKey: string; thinking: GatewayThinkingConfig | null };
export type GatewayRewindFilesInput = {
  sessionKey: string;
  projectKey?: string;
  userMessageId: string;
  dryRun?: boolean;
};
export type GatewayRewindFilesResult = {
  canRewind: boolean;
  error?: string;
  /** Files changed outside the checkpoint-producing PilotDeck turn. */
  conflicts?: string[];
  filesChanged?: string[];
  insertions?: number;
  deletions?: number;
  missing?: string[];
};
/** Stops a PilotDeck background task owned by the requesting SDK session. */
export type GatewayStopBackgroundTaskInput = {
  sessionKey: string;
  taskId: string;
  projectKey?: string;
};
export type GatewayStopBackgroundTaskResult = {
  stopped: boolean;
  status?: "pending" | "running" | "completed" | "failed" | "cancelled";
};
/** Query-level background control. PilotDeck tasks are born detached, so this
 * operation reports whether an eligible foreground task was found. */
export type GatewayBackgroundTasksInput = {
  sessionKey: string;
  taskId?: string;
  projectKey?: string;
};
export type GatewayBackgroundTasksResult = {
  backgrounded: boolean;
  taskIds?: string[];
  reason?: "no_foreground_tasks" | "task_not_found" | "unsupported_task_kind";
};
/** SDK control for restoring an observed native text-file read state. */
export type GatewaySeedReadStateInput = {
  sessionKey: string;
  path: string;
  /** Floored mtime (milliseconds) at the time the client observed the Read. */
  mtime: number;
  projectKey?: string;
  channelKey?: GatewayChannelKey;
  workspaceCwd?: string;
  /** Applied before a lazy session is created, when supplied by the SDK. */
  sdkSessionConfig?: GatewaySessionSdkConfig;
};
export type GatewaySeedReadStateResult = { applied: boolean };
export type GatewaySupportedAgentsResult = {
  agents: Array<{
    name: string;
    description: string;
    tools: string[];
    readOnly: boolean;
    effort?: "low" | "medium" | "high";
  }>;
};

export type GatewayElicitationResponseInput = {
  sessionKey: string;
  requestId: string;
  answer: PilotDeckElicitationAnswer;
  /** @internal server-side connection binding for stale-response rejection. */
  interactionBinding?: InteractionConnectionBinding;
};

export type GatewayUserDialogResponseInput = {
  sessionKey: string;
  projectKey?: string;
  requestId: string;
  wait?: GatewayUserDialogWait;
  /** Opaque live-dialog lease obtained from user_dialog_claim. */
  leaseId?: string;
  result:
    | { behavior: "answered"; value: unknown }
    | { behavior: "cancelled"; reason?: string };
};

/** Lists live dialogs plus terminal records recovered from a prior Gateway process. */
export type GatewayListUserDialogsInput = { sessionKey: string; projectKey?: string };
/** Expiry metadata is observable, but the bearer lease id never appears in list output. */
export type GatewayLiveUserDialog = GatewayUserDialogRequestEvent & {
  lease?: { expiresAt: string };
};
export type GatewayListUserDialogsResult = { dialogs: Array<GatewayLiveUserDialog | GatewayRecoveredUserDialog> };

/** Atomically reserves one live user dialog for a renderer. */
export type GatewayUserDialogClaimInput = {
  sessionKey: string;
  projectKey?: string;
  requestId: string;
  /** Requested duration, constrained by the Gateway to 1 second through 5 minutes. */
  ttlMs?: number;
  /** Matching lease id renews a claim without exposing it through list(). */
  leaseId?: string;
};
export type GatewayUserDialogClaimResult =
  | { claimed: true; leaseId: string; expiresAt: string }
  | { claimed: false; reason: "claimed" | "not_pending"; expiresAt?: string };

/** Releases a renderer lease without answering or cancelling the dialog. */
export type GatewayUserDialogReleaseInput = {
  sessionKey: string;
  projectKey?: string;
  requestId: string;
  leaseId: string;
};
export type GatewayUserDialogReleaseResult = { released: boolean };

/**
 * Web-facing permission decision input. Mirrors the elicitation
 * round-trip pattern: the agent (via `GatewayPermissionBus`) emits a
 * `permission_request` event during a turn; the host UI eventually calls
 * `Gateway.permissionDecide({ requestId, decision })` to unblock the
 * waiting tool.
 *
 * `delivered: false` is returned when the requestId is unknown (already
 * cancelled, decided, or session ended).
 */
export type GatewayPermissionDecisionInput = {
  sessionKey: string;
  requestId: string;
  decision: "allow" | "deny";
  /** Persist the decision as an `allow_session` rule when true. */
  remember?: boolean;
  /** Optional free-form reason; surfaced in audit/transcript. */
  reason?: string;
  /** @internal server-side connection binding for stale-response rejection. */
  interactionBinding?: InteractionConnectionBinding;
};

/** Gateway-owned pending permission prompt, safe for an application renderer. */
export type GatewayPermissionRequest = {
  requestId: string;
  toolCallId: string;
  toolName: string;
  payload?: unknown;
};

/** Reads the authoritative live prompt set. A reconnect must list before responding. */
export type GatewayListPermissionsInput = { sessionKey: string; projectKey?: string };
export type GatewayListPermissionsResult = { requests: GatewayPermissionRequest[] };

export type GatewayMemoryListInput = { projectKey: string; sessionKey?: string };
export type GatewayMemoryListResult = { items: unknown[] };
export type GatewayMemoryWipeInput = { projectKey: string; sessionKey?: string; scope: "session" | "project" };
export type GatewayMemoryWipeResult = { wiped: boolean; scope: "session" | "project" };
export type GatewaySnapshotListInput = { projectKey: string; sessionKey?: string; cursor?: string; limit?: number };
export type GatewaySnapshotListResult = { items: unknown[]; nextCursor?: string };
export type GatewaySnapshotGetInput = { projectKey: string; snapshotId: string };
export type GatewaySnapshotGetResult = { snapshot: unknown };
export type GatewaySnapshotRestoreInput = { projectKey: string; snapshotId: string; targetProjectKey?: string };
export type GatewaySnapshotRestoreResult = { restored: boolean; workspaceKey?: string };
export type GatewayManagerResourceInput = { projectKey?: string; sessionKey?: string };
export type GatewayManagerResourceResult = { items: unknown[] };

export type GatewaySessionPermissionGrantInput = {
  sessionKey: string;
  entry: string;
};

export type WebReadSessionMessagesInput = WebUiReadSessionMessagesInput;
export type WebReadSessionMessagesResult = WebUiReadSessionMessagesResult;
export type WebReadSubagentMessagesInput = WebUiReadSubagentMessagesInput;
export type WebReadSubagentMessagesResult = WebUiReadSubagentMessagesResult;
export type WebForkSessionInput = WebUiForkSessionInput;
export type WebForkSessionResult = WebUiForkSessionResult;
export type WebForkOperationInput = import("../../web/client/protocol.js").WebForkOperationInput;
export type WebForkOperationResult = import("../../web/client/protocol.js").WebForkOperationResult;
export type WebReplaceLastTurnInput = WebUiReplaceLastTurnInput;
export type WebReplaceLastTurnResult = WebUiReplaceLastTurnResult;
export type WebFinalizeLastTurnReplacementInput = WebUiFinalizeLastTurnReplacementInput;
export type WebFinalizeLastTurnReplacementResult = WebUiFinalizeLastTurnReplacementResult;
export type WebProjectSummary = WebUiProjectSummary;
export type WebListProjectsResult = WebUiListProjectsResult;
export type WebDescribeProjectInput = { projectKey: string };

export type GatewayError = {
  code: string;
  message: string;
  recoverable: boolean;
};

export type ListSessionsInput = {
  projectKey?: string;
  limit?: number;
  cursor?: string;
};

export type GatewaySessionInfo = ProjectSessionInfo & {
  sessionKey?: string;
};

export type ListSessionsResult = {
  sessions: GatewaySessionInfo[];
  nextCursor?: string;
};

export type NewSessionInput = {
  projectKey?: string;
  channelKey: GatewayChannelKey;
  hint?: string;
};

/** Local preparation only; does not accept or execute a turn. */
export type GatewayPrepareSessionInput = {
  sessionKey: string;
  projectKey?: string;
  channelKey: GatewayChannelKey;
  workspaceCwd?: string;
  allowedTools?: string[];
  disallowedTools?: string[];
};
export type GatewaySessionMetadataInput = { sessionKey: string; projectKey?: string; value: string | null };

/**
 * A portable conversation projection, deliberately narrower than a native
 * JSONL transcript. File checkpoints, tool-result artifacts, sidechains and
 * in-flight state stay on the source Gateway and are never client-restored.
 */
export type GatewaySessionTranscriptMessage = {
  role: "user" | "assistant";
  text: string;
};

export type GatewaySessionTranscriptArchive = {
  schemaVersion: 1;
  format: "portable_text_messages";
  messages: GatewaySessionTranscriptMessage[];
  title?: string;
};

/** Full native transcript archive; separate from portable_text_messages. */
export type GatewayNativeArchiveManifestInput = { sessionKey: string; projectKey?: string };
export type GatewayNativeArchiveManifest = {
  schemaVersion: 1;
  format: "native_transcript_entries";
  sessionKey: string;
  entryCount: number;
  firstSequence?: number;
  lastSequence?: number;
  subagentCount: number;
  toolResultReferenceCount: number;
};
export type GatewayNativeArchiveEntriesInput = GatewayNativeArchiveManifestInput & { afterSequence?: number; limit?: number };
export type GatewayNativeArchiveEntriesResult = { entries: unknown[]; nextSequence?: number; complete: boolean };
export type GatewayNativeArchiveArtifactInput = GatewayNativeArchiveManifestInput & {
  artifactName: string;
  maxBytes?: number;
};
export type GatewayNativeArchiveArtifactResult = {
  artifactName: string;
  content: string;
  encoding: "base64";
  bytes: number;
  truncated: boolean;
};

export type GatewayExportSessionTranscriptInput = {
  sessionKey: string;
  projectKey?: string;
};

export type GatewayRestoreSessionTranscriptInput = {
  /** Must identify a fresh, inactive, persistent Gateway session. */
  sessionKey: string;
  projectKey?: string;
  archive: GatewaySessionTranscriptArchive;
};

export type GatewayRestoreSessionTranscriptResult = {
  sessionKey: string;
  importedMessages: number;
};

export type GatewayServerInfo = {
  mode: "in_process" | "remote";
  protocolVersion?: string;
  projectKey?: string;
  sessionCount?: number;
  capabilities?: GatewayCapability[];
};

export type GatewayCapability =
  | "query_fork_operation"
  | "upload_create"
  | "upload_get"
  | "upload_part"
  | "upload_complete"
  | "upload_cancel"
  | "run_get"
  | "run_events"
  | "run_reattach"
  | "project_files_list"
  | "commands_list"
  | "model_catalog_list"
  | "session_model_get"
  | "session_model_set"
  | "session_model_clear"
  | "delete_session"
  | "mcp_server_status"
  | "set_mcp_servers"
  | "mcp_server_reconnect"
  | "mcp_server_toggle"
  | "set_mcp_permission_mode_override"
  | "project_file_read"
  | "set_permission_mode"
  | "apply_flag_settings"
  | "update_settings"
  | "resolve_settings"
  | "set_session_thinking"
  | "rewind_files"
  | "background_task_stop"
  | "background_tasks"
  | "seed_read_state"
  | "sdk_session_config"
  /** Gateway host has SDK-only organization session defaults configured. */
  | "sdk_session_defaults"
  | "supported_agents"
  | "output_styles_list"
  | "set_output_style"
  | "reload_output_styles"
  | "usage_snapshot"
  | "model_usage_snapshot"
  | "async_hook_result"
  | "user_dialog_list"
  | "permission_list"
  | "memory_list"
  | "memory_wipe"
  | "entities_query"
  | "entities_query_v2"
  | "execution_entities_query"
  | "snapshot_list"
  | "snapshot_get"
  | "snapshot_restore"
  | "manager_sessions"
  | "manager_browsers"
  | "permission_decide"
  | "native_transcript_archive"
  | "native_transcript_archive_artifact"
  | "session_transcript_archive"
  | "cron_create"
  | "cron_list"
  | "cron_update"
  | "cron_delete"
  | "cron_stop"
  | "cron_run_now"
  | "always_on_apply"
  | "always_on_abort"
  | "always_on_rerun_plan";

export type MatchRange = {
  field: string;
  start: number;
  end: number;
};

export type ProjectFileEntry = {
  id: string;
  name: string;
  relativePath: string;
  kind: "file" | "directory";
  size: number;
  mtimeMs: number;
  matches?: MatchRange[];
};

export type ProjectFilesListInput = {
  projectKey: string;
  query?: string;
  cursor?: string;
  limit?: number;
  includeDirs?: boolean;
};

export type ProjectFilesListResult = {
  items: ProjectFileEntry[];
  nextCursor?: string;
  projectKey: string;
};

export type CommandListItem = {
  name: string;
  description?: string;
  namespace: string;
  type: string;
  argumentHint?: string;
  path?: string;
  relativePath?: string;
  metadata?: Record<string, unknown>;
  matches?: MatchRange[];
};

export type CommandsListInput = {
  projectKey: string;
  query?: string;
  cursor?: string;
  limit?: number;
};

export type CommandsListResult = {
  pinned: CommandListItem[];
  builtIn: CommandListItem[];
  custom: CommandListItem[];
  nextCursor?: string;
};

export type ModelNumericCapability = {
  type: "range" | "enum";
  min?: number;
  max?: number;
  step?: number;
  values?: number[];
  default?: number;
};

export type ModelCatalogItem = {
  id: string;
  provider: string;
  model: string;
  displayName: string;
  available: boolean;
  capabilities: {
    reasoning?: ModelNumericCapability;
    speed?: ModelNumericCapability;
  };
};

export type ModelCatalogListInput = {
  /** Accepted for compatibility; the model catalog is global. */
  projectKey?: string;
  query?: string;
  provider?: string;
  includeAuto?: boolean;
};

export type ModelCatalogListResult = {
  defaultSelection?: ExplicitModelSelection;
  items: ModelCatalogItem[];
  router: { enabled: boolean; autoAvailable: boolean };
};

export type ExplicitModelSelection = {
  mode: "model";
  provider: string;
  model: string;
  reasoning?: number;
  /** @deprecated Provider adapters may ignore temperature. */
  temperature?: number;
  speed?: number;
};

export type SessionModelSelection = { mode: "auto" } | ExplicitModelSelection;

export type SessionModelInput = { sessionKey: string; projectKey: string };
export type SessionModelSetInput = SessionModelInput & { selection: SessionModelSelection };
export type SessionModelResult = SessionModelInput & {
  saved?: SessionModelSelection;
  effective: {
    provider: string;
    model: string;
    source: "session" | "router" | "default";
    reasoning?: number;
    /** @deprecated Provider adapters may ignore temperature. */
    temperature?: number;
    speed?: number;
  };
};

export type UploadedAttachmentRef = {
  uploadId: string;
  attachmentIds?: string[];
};

/** Gateway-owned upload metadata exposed to Remote/Application SDK callers. */
export type GatewayUploadManifestEntry = {
  clientFileId: string;
  name: string;
  relativePath: string;
  size: number;
  mimeType?: string;
  sha256?: string;
};

export type GatewayUploadAttachment = {
  attachmentId: string;
  name: string;
  relativePath: string;
  mimeType?: string;
  bytes: number;
  sha256?: string;
};

export type GatewayUploadRecord = {
  uploadId: string;
  projectKey: string;
  status: "created" | "uploading" | "completed" | "failed" | "cancelled" | "expired";
  manifest: GatewayUploadManifestEntry[];
  totalBytes: number;
  uploadedBytes: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  idempotencyKeyHash?: string;
  attachments?: GatewayUploadAttachment[];
  receivedClientFileIds?: string[];
  errorCode?: string;
  errorMessage?: string;
};

export type GatewayUploadCreateInput = {
  projectKey: string;
  files: GatewayUploadManifestEntry[];
  idempotencyKey?: string;
};
export type GatewayUploadGetInput = { uploadId: string };
export type GatewayUploadPartInput = { uploadId: string; clientFileId: string; contentBase64: string };
export type GatewayUploadCompleteInput = { uploadId: string };
export type GatewayUploadCancelInput = { uploadId: string };

/** Gateway consumes the same provider-neutral schedule-control contract as tools. */
export type GatewayCronController = CronControlPort;

export type ExtensionActivationFacts = {
  /** An observation of retained owners, never a deletion permit or readiness proof. */
  status: "observed" | "unsupported";
  complete: false;
  reason: string;
  runtimes: {
    projectKey: string;
    generationId: string;
    configurationVersion: number;
    pluginRevision: number;
    state: "active" | "retired" | "disposed";
    retainedLeases: number;
    plugins: { name: string; version?: string; path: string; source: "builtin" | "global" | "project" }[];
  }[];
  stillBoundScopes: {
    kind: "session" | "catalog";
    id: string;
    projectKey: string;
    generationId: string;
    configurationVersion: number;
    pluginRevision: number;
    contributions: { commands: string[]; skills: string[]; tools: string[]; routers: string[]; prompts: string[]; mcpServers: string[] };
    hooks?: { event: string; matchers: number; handlers: number }[];
    outputStyle?: { name: string; status: "selected" | "missing" };
    readiness?: "preparing" | "prepared" | "active" | "releasing";
    replacementBoundary: "next-session" | "next-catalog-request";
  }[];
};

export type RuntimeActivationResult = {
  /** Publication/deferment only; not confirmation that retired session contributions drained. */
  status: "published" | "deferred" | "restart-required" | "unchanged";
  /** Project runtime instances, not PluginRuntime's numeric contribution generation. */
  generations?: { projectKey: string; generationId: string }[];
  restartRequired: boolean;
  deferredUntil?: "next-turn" | "next-runtime";
  extensions?: ExtensionActivationFacts;
};

export type ReloadConfigResult = {
  reloaded: boolean;
  changedPaths?: string[];
  reason?: "unsupported" | "unchanged";
  activation?: RuntimeActivationResult;
};

export type PrepareWeixinLoginResult = {
  requested: boolean;
  requestedAt: string;
  reason?: "unsupported";
};

export type ReloadExtensionsInput = {
  projectKey?: string;
  changedPaths?: string[];
};

/** Versioned deletion transaction; permits are local to one authenticated connection. */
export type BeginPluginDeletionInput = {
  version: 1;
  operationId: string;
  pluginName: string;
  pluginPath: string;
};
export type BeginPluginDeletionResult =
  | { version: 1; status: "permitted"; operationId: string; permitId: string; pluginName: string; pluginPath: string }
  | { version: 1; status: "result_unknown"; reason: string };
export type FinishPluginDeletionInput = {
  version: 1;
  operationId: string;
  permitId: string;
  outcome: "deleted" | "cancelled";
};
export type FinishPluginDeletionResult = { version: 1; status: "released" | "result_unknown"; reason?: string };
/** Server-created identity, passed separately from untrusted RPC parameters. */
export type PluginDeletionCaller = Readonly<{ scope: object }>;

export type ReloadExtensionsResult = {
  /** Management reload accepted; does not authorize deleting contribution files. */
  reloaded: boolean;
  changedPaths?: string[];
  /** result_unknown: publication may succeed while old contribution leases still own files. */
  reason?: "unsupported" | "unchanged" | "result_unknown";
  activation?: RuntimeActivationResult;
};

export type {
  AlwaysOnApplyInput,
  AlwaysOnApplyResult,
  AlwaysOnAbortInput,
  AlwaysOnAbortResult,
  AlwaysOnRerunPlanInput,
  AlwaysOnRerunPlanResult,
};

export interface Gateway {
  submitTurn(input: GatewaySubmitTurnInput): AsyncIterable<GatewayEvent>;
  uploadCreate?(input: GatewayUploadCreateInput): Promise<GatewayUploadRecord>;
  uploadGet?(input: GatewayUploadGetInput): Promise<GatewayUploadRecord>;
  uploadPart?(input: GatewayUploadPartInput): Promise<GatewayUploadAttachment>;
  uploadComplete?(input: GatewayUploadCompleteInput): Promise<GatewayUploadRecord>;
  uploadCancel?(input: GatewayUploadCancelInput): Promise<GatewayUploadRecord>;
  runGet?(input: GatewayRunRefInput): Promise<GatewayRunRecord | undefined>;
  runEvents?(input: GatewayRunEventsInput): Promise<GatewayRunEventsResult>;
  runReattach?(input: GatewayRunRefInput): Promise<GatewayRunRecord | undefined>;
  sopStatus?(input: GatewaySopStatusInput): Promise<GatewaySopStatusResult>;
  sopExecution?(input: GatewaySopExecutionInput): Promise<Record<string, unknown>>;
  resumeSop?(input: GatewaySopResumeInput): Promise<GatewaySopResumeResult>;
  steerTurn(input: GatewaySteerTurnInput): Promise<GatewaySteerTurnResult>;
  cancelSteer(input: GatewayCancelSteerInput): Promise<GatewayCancelSteerResult>;
  abortTurn(input: { sessionKey: string; runId?: string; reason?: string }): Promise<void>;
  abortTurnWithConfirmation?(input: { sessionKey: string; runId: string; reason?: string }): Promise<{
    sessionKey: string;
    runId: string;
    request: "requested" | "no_active_turn" | "turn_mismatch";
    /** Limited normal submit/queue cleanup, never an all-resource release receipt. */
    cleanup: "normal_path_completed" | "unknown";
  }>;
  listSessions(input: ListSessionsInput): Promise<ListSessionsResult>;
  resumeSession(input: { sessionKey: string }): Promise<{ sessionKey: string }>;
  newSession(input: NewSessionInput): Promise<{ sessionKey: string }>;
  prepareSession?(input: GatewayPrepareSessionInput): Promise<{ sessionKey: string }>;
  closeSession(input: { sessionKey: string; reason?: string }): Promise<void>;
  deleteSession?(input: { sessionKey: string; projectKey?: string }): Promise<void>;
  exportSessionTranscript?(input: GatewayExportSessionTranscriptInput): Promise<GatewaySessionTranscriptArchive>;
  restoreSessionTranscript?(input: GatewayRestoreSessionTranscriptInput): Promise<GatewayRestoreSessionTranscriptResult>;
  renameSession?(input: GatewaySessionMetadataInput): Promise<{ updated: boolean }>;
  tagSession?(input: GatewaySessionMetadataInput): Promise<{ updated: boolean }>;
  closeProjectSessions?(input: { projectKey: string; resume?: boolean }): Promise<{ sessionKeys: string[] }>;
  recordAgentStatusMessage?(input: GatewayRecordAgentStatusMessageInput): Promise<{ recorded: boolean }>;
  describeServer(): Promise<GatewayServerInfo>;
  projectFilesList?(input: ProjectFilesListInput): Promise<ProjectFilesListResult>;
  commandsList?(input: CommandsListInput): Promise<CommandsListResult>;
  modelCatalogList?(input: ModelCatalogListInput): Promise<ModelCatalogListResult>;
  sessionModelGet?(input: SessionModelInput): Promise<SessionModelResult>;
  sessionModelSet?(input: SessionModelSetInput): Promise<SessionModelResult>;
  sessionModelClear?(input: SessionModelInput): Promise<void>;
  getActiveTurnSnapshot?(input: GatewayActiveTurnSnapshotInput): Promise<GatewayActiveTurnSnapshot>;
  mcpServerStatus?(input: GatewayMcpServerStatusInput): Promise<GatewayMcpServerStatusResult>;
  setMcpServers?(input: GatewaySetMcpServersInput): Promise<GatewayMcpSetServersResult>;
  reconnectMcpServer?(input: GatewayMcpServerControlInput): Promise<void>;
  toggleMcpServer?(input: GatewayMcpServerToggleInput): Promise<void>;
  setMcpPermissionModeOverride?(input: GatewayMcpPermissionModeOverrideInput): Promise<GatewayMcpPermissionModeOverrideResult>;
  projectFileRead?(input: GatewayProjectFileReadInput): Promise<GatewayProjectFileReadResult | null>;
  setPermissionMode?(input: GatewaySetPermissionModeInput): Promise<{ applied: boolean }>;
  applyFlagSettings?(input: GatewayApplyFlagSettingsInput): Promise<GatewayApplyFlagSettingsResult>;
  updateSettings?(input: GatewayUpdateSettingsInput): Promise<GatewayUpdateSettingsResult>;
  resolveSettings?(): Promise<GatewayResolvedSettingsResult>;
  setSessionThinking?(input: GatewaySetSessionThinkingInput): Promise<{ applied: boolean }>;
  outputStylesList?(input: GatewayOutputStylesListInput): Promise<GatewayOutputStylesListResult>;
  setOutputStyle?(input: GatewaySetOutputStyleInput): Promise<GatewaySetOutputStyleResult>;
  reloadOutputStyles?(input?: GatewayReloadOutputStylesInput): Promise<GatewayReloadOutputStylesResult>;
  usageSnapshot?(input: GatewayUsageSnapshotInput): Promise<GatewayUsageSnapshotResult>;
  modelUsageSnapshot?(input: GatewayModelUsageSnapshotInput): Promise<GatewayModelUsageSnapshotResult>;
  rewindFiles?(input: GatewayRewindFilesInput): Promise<GatewayRewindFilesResult>;
  stopBackgroundTask?(input: GatewayStopBackgroundTaskInput): Promise<GatewayStopBackgroundTaskResult>;
  backgroundTasks?(input: GatewayBackgroundTasksInput): Promise<GatewayBackgroundTasksResult>;
  submitAsyncHookResult?(input: GatewayAsyncHookResultInput): Promise<GatewayAsyncHookResult>;
  seedReadState?(input: GatewaySeedReadStateInput): Promise<GatewaySeedReadStateResult>;
  setSdkSessionConfig?(
    sessionKey: string,
    config: GatewaySessionSdkConfig,
    projectKey?: string,
    signal?: AbortSignal,
  ): Promise<{ changed: boolean }> | { changed: boolean };
  supportedAgents?(): Promise<GatewaySupportedAgentsResult>;
  reconnectInteraction?(input: GatewayReconnectInteractionInput): Promise<GatewayReconnectInteractionResult> | GatewayReconnectInteractionResult;
  disconnectInteraction?(input: GatewayDisconnectInteractionInput): Promise<GatewayDisconnectInteractionResult> | GatewayDisconnectInteractionResult;
  /** Release Gateway-owned interaction state after all host connections stop. */
  dispose?(reason?: string): void | Promise<void>;
  cronCreate(input: CronCreateInput): Promise<CronCreateResult>;
  cronList(input: CronListInput): Promise<CronListResult>;
  cronUpdate(input: CronUpdateInput): Promise<CronUpdateResult>;
  cronDelete(input: CronDeleteInput): Promise<CronDeleteResult>;
  cronStop(input: CronStopInput): Promise<CronStopResult>;
  cronRunNow(input: CronRunNowInput): Promise<CronRunNowResult>;
  /**
   * B1 — host responds to an `elicitation_request` event surfaced through
   * `submitTurn`. Resolves the waiting tool's `askUser()` promise. Returns
   * `{ delivered: false }` if the requestId is unknown (already cancelled
   * or the session has ended).
   */
  respondElicitation(input: GatewayElicitationResponseInput): Promise<{ delivered: boolean }>;
  /** Resolve an active Gateway-owned generic user dialog for this session. */
  respondUserDialog(input: GatewayUserDialogResponseInput): Promise<GatewayUserDialogResponseReceipt>;
  /** Read live dialogs and restart-terminated recovery records for this session. */
  listUserDialogs?(input: GatewayListUserDialogsInput): Promise<GatewayListUserDialogsResult>;
  /** Reserve or renew one live dialog for a remote renderer. */
  claimUserDialog?(input: GatewayUserDialogClaimInput): Promise<GatewayUserDialogClaimResult>;
  /** Release one live renderer lease without changing the dialog. */
  releaseUserDialog?(input: GatewayUserDialogReleaseInput): Promise<GatewayUserDialogReleaseResult>;
  /**
   * Web Phase 2 — host responds to a `permission_request` event surfaced
   * through `submitTurn`. Resolves the agent-side permission promise so the
   * blocked tool either runs (allow) or returns a denial. Returns
   * `{ delivered: false }` if the requestId is unknown.
   */
  permissionDecide(input: GatewayPermissionDecisionInput): Promise<{ delivered: boolean }>;
  /** Lists Gateway-owned pending permission prompts without requiring a Query callback. */
  listPermissions?(input: GatewayListPermissionsInput): Promise<GatewayListPermissionsResult>;
  memoryList?(input: GatewayMemoryListInput): Promise<GatewayMemoryListResult>;
  memoryWipe?(input: GatewayMemoryWipeInput): Promise<GatewayMemoryWipeResult>;
  entitiesQuery?(input: import("../../agent/runtime/observation/EntityTracking.js").EntityQuery): Promise<import("../../agent/runtime/observation/EntityTracking.js").EntitySourcePage>;
  entitiesQueryV2?(input: import("../../agent/runtime/observation/EntityTracking.js").EntityQuery): Promise<import("../../agent/runtime/observation/EntityTracking.js").EntitySourcePage>;
  executionEntitiesQuery?(input: { sessionKey: string }): Promise<import("../../sandbox/SessionExecutionTracking.js").ExecutionEntityHistory>;
  snapshotList?(input: GatewaySnapshotListInput): Promise<GatewaySnapshotListResult>;
  snapshotGet?(input: GatewaySnapshotGetInput): Promise<GatewaySnapshotGetResult>;
  snapshotRestore?(input: GatewaySnapshotRestoreInput): Promise<GatewaySnapshotRestoreResult>;
  managerSessions?(input: GatewayManagerResourceInput): Promise<GatewayManagerResourceResult>;
  managerBrowsers?(input: GatewayManagerResourceInput): Promise<GatewayManagerResourceResult>;
  nativeArchiveManifest?(input: GatewayNativeArchiveManifestInput): Promise<GatewayNativeArchiveManifest>;
  nativeArchiveEntries?(input: GatewayNativeArchiveEntriesInput): Promise<GatewayNativeArchiveEntriesResult>;
  nativeArchiveArtifact?(input: GatewayNativeArchiveArtifactInput): Promise<GatewayNativeArchiveArtifactResult>;
  /**
   * Grants a tool only for the current session. This is intentionally
   * non-persistent: global Settings / permissions.json stay unchanged.
   */
  grantSessionPermission(input: GatewaySessionPermissionGrantInput): Promise<{ granted: boolean; entry?: string }>;
  /**
   * Web Phase 2 — read transcript history for a session and project it onto
   * the Web `WebMessage` DTO.
   */
  readSessionMessages(input: WebReadSessionMessagesInput): Promise<WebReadSessionMessagesResult>;
  /**
   * Fork a session transcript at a prior user turn into a new session file.
   */
  forkSession(input: WebForkSessionInput): Promise<WebForkSessionResult>;
  queryForkOperation?(input: WebForkOperationInput): Promise<WebForkOperationResult>;
  /** Abort any active run and atomically remove the latest turn from the transcript. */
  replaceLastTurn(input: WebReplaceLastTurnInput): Promise<WebReplaceLastTurnResult>;
  /** Commit a durable replacement input or restore the transcript when submission failed. */
  finalizeLastTurnReplacement(
    input: WebFinalizeLastTurnReplacementInput,
  ): Promise<WebFinalizeLastTurnReplacementResult>;
  /**
   * Read a subagent's sidechain transcript and return its messages in WebMessage format.
   */
  readSubagentMessages(input: WebReadSubagentMessagesInput): Promise<WebReadSubagentMessagesResult>;
  /**
   * Web Phase 3 — enumerate projects from PilotDeck home + an optional
   * registry.
   */
  listProjects(): Promise<WebListProjectsResult>;
  /**
   * Web Phase 3 — load a single project summary.
   */
  describeProject(input: WebDescribeProjectInput): Promise<WebProjectSummary>;
  /**
   * Trigger a config reload from `~/.pilotdeck/pilotdeck.yaml` and
   * invalidate cached runtimes. Returns the list of changed config paths
   * so callers can decide whether further action is needed.
   *
   * Optional — implementations that don't own a config store (e.g. the
   * fallback gateway or `RemoteGateway` backed by a server without the
   * capability) may leave it undefined.
   */
  reloadConfig?(): Promise<ReloadConfigResult>;

  /**
   * Ask the gateway host to start or restart the Weixin channel so it can
   * generate a runtime QR code. The host owns channel construction; UI/server
   * callers must not invoke `weixin-ilink.loginWithQR()` directly.
   */
  prepareWeixinLogin?(): Promise<PrepareWeixinLoginResult>;

  /**
   * Trigger a plugin/skill/MCP extension reload without waiting for the file
   * watcher. Used by UI config writers that already know an extension-backed
   * file changed (for example `mcp.json`).
   */
  reloadExtensions?(input?: ReloadExtensionsInput): Promise<ReloadExtensionsResult>;
  beginPluginDeletion?(input: BeginPluginDeletionInput, caller?: PluginDeletionCaller): Promise<BeginPluginDeletionResult>;
  finishPluginDeletion?(input: FinishPluginDeletionInput, caller?: PluginDeletionCaller): Promise<FinishPluginDeletionResult>;

  /**
   * Skill-management RPCs. The gateway is the authoritative owner of
   * bundled read-only skills, `~/.pilotdeck/skills/` (user scope), and
   * `<project>/.pilotdeck/skills/` (project scope). The Web UI's REST endpoints under `/api/skills/*`
   * are now thin shims that forward here, so a skill the agent loads
   * and a skill the UI shows always come from the same place.
   *
   * Optional — a `RemoteGateway` backed by an older server without
   * these methods leaves them undefined; hosts should feature-detect.
   */
  /**
   * Trigger an Always-On apply phase: merge workspace changes into the
   * project root via a `bypassPermissions` agent loop inside
   * `DiscoveryFire.drainTurn`. Progress events are broadcast as
   * `always-on:turn-event` notifications.
   */
  alwaysOnApply?(input: AlwaysOnApplyInput): Promise<AlwaysOnApplyResult>;
  /**
   * Abort an active Always-On phase by its notification-provided session key.
   * The Always-On provider validates project ownership before delegating to
   * Gateway's ordinary turn abort path.
   */
  alwaysOnAbort?(input: AlwaysOnAbortInput): Promise<AlwaysOnAbortResult>;
  /**
   * Re-execute an existing Always-On plan through DiscoveryFire phases 2-4
   * (workspace, execution, report). Used by the UI retry button.
   */
  alwaysOnRerunPlan?(input: AlwaysOnRerunPlanInput): Promise<AlwaysOnRerunPlanResult>;

  skillsList?(input: SkillsListInput): Promise<SkillsListResult>;
  skillRead?(input: SkillAddressInput): Promise<SkillReadResult>;
  skillWrite?(input: SkillWriteInput): Promise<SkillWriteResult>;
  skillCreate?(input: SkillCreateInput): Promise<SkillCreateResult>;
  skillDelete?(input: SkillDeleteInput): Promise<SkillDeleteResult>;
  skillImport?(input: SkillImportInput): Promise<SkillImportResult>;
  skillValidate?(input: SkillValidateInput): Promise<SkillValidationResult>;
  skillScan?(input: SkillScanInput): Promise<SkillScanResult>;
}
