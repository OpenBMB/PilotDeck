import { PermissionHistory } from "../permission/PermissionHistory.js";
import { turnTiming } from "../../runtime/turnTiming.js";
import { prepareRemoteAttachments } from "../../runtime/workspace/remoteAttachments.js";
import type { SshWorkspace } from "../../runtime/workspace/SshWorkspace.js";
import type { CronReminderListResult, CronReminderListInput, CronReminderDismissInput } from "../../cron/protocol/types.js";
import { readCronMessageHistory } from "../../cron/runtime/CronMessageHistory.js";
import { ActiveTimeline } from "../stream/ActiveTimeline.js";
import { FileInputProgress } from "../stream/FileInputProgress.js";
import { withRequestContext } from "../../network/requestContext.js";
import { normalizeSessionModelSelection } from "../dialog/modelCatalog.js";
import { randomUUID } from "node:crypto";
import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import type { AgentEvent, AgentInput, AgentSession, AgentTurnResult } from "../../agent/index.js";
import {
  flattenToolResultBlockText,
  type CanonicalContentBlock,
  type CanonicalMessage,
  type CanonicalModelError,
  type CanonicalModelEvent,
} from "../../model/index.js";
import type { AgentError } from "../../agent/index.js";
import { contentToText } from "../../tool/index.js";
import type { PilotDeckToolResult } from "../../tool/protocol/result.js";
import type { SessionRouter } from "../SessionRouter.js";
import { GatewayElicitationBus } from "../elicitation/GatewayElicitationBus.js";
import { GatewayPermissionBus } from "../permission/GatewayPermissionBus.js";
import { AsyncQueue } from "../util/AsyncQueue.js";
import type {
  ChannelAttachment,
  GatewayCronController,
  Gateway,
  GatewayActiveTurnSnapshot,
  GatewayActiveTurnSnapshotInput,
  GatewayElicitationResponseInput,
  GatewayEvent,
  GatewayPermissionDecisionInput,
  GatewayRecordAgentStatusMessageInput,
  GatewaySessionPermissionGrantInput,
  GatewayServerInfo,
  GatewaySubmitTurnInput,
  GatewayTurnOptions,
  GatewayCancelSteerInput,
  GatewayCancelSteerResult,
  GatewaySteerTurnInput,
  GatewaySteerTurnResult,
  ListSessionsInput,
  ListSessionsResult,
  NewSessionInput,
  PrepareWeixinLoginResult,
  AlwaysOnApplyInput,
  AlwaysOnApplyResult,
  AlwaysOnRerunPlanInput,
  AlwaysOnRerunPlanResult,
  ReloadConfigResult,
  WebDescribeProjectInput,
  WebListProjectsResult,
  WebProjectSummary,
  WebReadSessionMessagesInput,
  WebReadSessionMessagesResult,
  WebReadSubagentMessagesInput,
  WebReadSubagentMessagesResult,
  WebForkSessionInput,
  WebForkSessionResult,
  WebReplaceLastTurnInput,
  WebReplaceLastTurnResult,
  WebFinalizeLastTurnReplacementInput,
  WebFinalizeLastTurnReplacementResult,
  ProjectFilesListInput,
  ProjectFilesListResult,
  CommandsListInput,
  CommandsListResult,
  ModelCatalogListInput,
  ModelCatalogListResult,
  SessionModelInput,
  SessionModelSetInput,
  SessionModelResult,
  UploadedAttachmentRef,
} from "../protocol/types.js";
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
import { permissionEntryToRule, permissionSettingsToRuleSet, readPermissionSettings } from "../../permission/index.js";
import type { PermissionRule } from "../../permission/index.js";
import { SkillManagerError, type SkillManager } from "../../extension/skills/index.js";
import { getPilotDeckInstallCommand } from "../../mcp/runtime/projectMcpSpec.js";
import { AttachmentResolver, type AttachmentRequest } from "../../context/attachments/AttachmentResolver.js";
import type {
  SkillAddressInput,
  SkillCreateInput,
  SkillCreateResult,
  SkillSetEnabledInput,
  SkillSetEnabledResult,
  SkillDeleteInput,
  SkillDeleteResult,
  SkillImportInput,
  SkillImportResult,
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
import { createVisibleErrorStatusDetail } from "../../status/agentStatus.js";
import type { TelemetryClient } from "../../telemetry/index.js";
import type { TelemetryExecutionKind, TelemetryModule } from "../../telemetry/index.js";
import { DialogGatewayError } from "../dialog/errors.js";
import { listProjectFiles } from "../dialog/projectFiles.js";

const PLAN_COMMAND_USAGE = "用法：/plan <任务>\n例如：/plan 设计一个新功能";
const MAX_GATEWAY_TOOL_RESULT_PREVIEW_CHARS = 20_000;
const MAX_GATEWAY_TOOL_DATA_STRING_CHARS = 4_000;
const DEFAULT_REPLACEMENT_TRANSACTION_TIMEOUT_MS = 60_000;
const DEFAULT_ABORT_TURN_TIMEOUT_MS = 30_000;

export type InProcessGatewayOptions = {
  permissionEnv?: NodeJS.ProcessEnv;
  defaultPermissionMode?: import("../../permission/index.js").PermissionMode;
  resolveRemoteWorkspace?: (projectKey: string) => SshWorkspace | undefined;
  manageCheckpoints?: (input: import("../../session/checkpoints/WorkspaceCheckpoints.js").CheckpointRequest) => Promise<unknown>;
  /** Absolute command used by the model to install bundled FunASR assets. */
  funasrInstallCommand?: string;
  /** Maximum time to wait for an aborted turn to finish unwinding. */
  abortTurnTimeoutMs?: number;
  now?: () => Date;
  uuid?: () => string;
  serverInfo?: Partial<GatewayServerInfo>;
  activeBackgroundTaskCount?: () => number;
  cron?: GatewayCronController;
  /**
   * Web Phase 2 — pluggable session-history reader. Wired by
   * `createLocalGateway` so the in-process gateway can answer
   * `read_session_messages` without leaking transcript paths.
   */
  readSessionMessages?: (input: WebReadSessionMessagesInput) => Promise<WebReadSessionMessagesResult>;
  readSubagentMessages?: (input: WebReadSubagentMessagesInput) => Promise<WebReadSubagentMessagesResult>;
  forkSession?: (input: WebForkSessionInput) => Promise<WebForkSessionResult>;
  replaceLastTurn?: (input: WebReplaceLastTurnInput) => Promise<WebReplaceLastTurnResult>;
  finalizeLastTurnReplacement?: (
    input: WebFinalizeLastTurnReplacementInput,
  ) => Promise<WebFinalizeLastTurnReplacementResult>;
  /** Roll back a prepared edit that never reaches durable input acceptance. */
  replacementTransactionTimeoutMs?: number;
  recordAgentStatusMessage?: (input: GatewayRecordAgentStatusMessageInput) => Promise<{ recorded: boolean }>;
  /**
   * Web Phase 3 — pluggable project enumerator + describer.
   */
  listProjects?: () => Promise<WebListProjectsResult>;
  describeProject?: (input: WebDescribeProjectInput) => Promise<WebProjectSummary>;
  commandsList?: (input: CommandsListInput) => Promise<CommandsListResult>;
  modelCatalogList?: (input: ModelCatalogListInput) => Promise<ModelCatalogListResult>;
  sessionModelGet?: (input: SessionModelInput) => Promise<SessionModelResult>;
  sessionModelSet?: (input: SessionModelSetInput) => Promise<SessionModelResult>;
  sessionModelClear?: (input: SessionModelInput) => Promise<void>;
  resolveUploadedAttachments?: (input: {
    projectKey: string;
    uploads: UploadedAttachmentRef[];
  }) => Promise<ChannelAttachment[]>;
  resolveTurnModelSelection?: (input: GatewaySubmitTurnInput) => Promise<{
    selection?: import("../protocol/types.js").ExplicitModelSelection;
    source: "turn" | "session" | "router" | "default";
  }>;
  /**
   * Pluggable config-reload handler wired by `createLocalGateway`.
   * When set, `reloadConfig()` delegates to this callback which owns
   * the PilotConfigStore + ProjectRuntimeRegistry lifecycle.
   */
  reloadConfig?: () => Promise<ReloadConfigResult>;
  getPythonRuntimeStatus?: (input?: import('../../runtime/pythonRuntime.js').PythonRuntimeStatusInput) => Promise<import('../../runtime/pythonRuntime.js').PythonRuntimeStatus>;
  permissionTools?: (projectKey?: string) => Omit<import("../protocol/types.js").PermissionCatalog, "suggestions">;
  getGitRuntimeStatus?: () => Promise<import('../../runtime/gitRuntime.js').GitRuntimeStatus>;
  prepareWeixinLogin?: () => Promise<PrepareWeixinLoginResult>;
  /**
   * Pluggable extension/MCP reload handler wired by `createLocalGateway`.
   * Unlike `reloadConfig`, this does not depend on `pilotdeck.yaml` changing.
   */
  reloadExtensions?: (input?: import("../protocol/types.js").ReloadExtensionsInput) => Promise<import("../protocol/types.js").ReloadExtensionsResult>;
  /**
   * Optional pre-turn hook that lets the host re-read disk config before
   * `submitTurn` resolves a session and starts streaming. Wired by
   * `createLocalGateway` to `configStore.reload("turn-start")` so that
   * a credential / model edit applied between turns is guaranteed to
   * take effect on the very next message even when fs watchers miss the
   * change (network mounts, debounce gaps, container snapshots).
   *
   * Cheap and singleton-deduped — `PilotConfigStore.reload` is a no-op
   * when the yaml hasn't changed and only re-runs the
   * invalidate-runtimes / mark-sessions-dirty path when something
   * actually moved.
   *
   * Failures are swallowed so a transient yaml read error does not
   * block in-progress chats; the existing snapshot remains in use.
   */
  refreshConfigBeforeTurn?: () => Promise<void>;
  /**
   * Authoritative skill CRUD manager for built-in, user, and project skills.
   * Wired by `createLocalGateway` so every host (CLI, TUI, Web UI bridge,
   * SDK) reads and writes the same skill directory the agent loads from.
   */
  skillManager?: SkillManager;
  dispatchHookForSession?: (sessionKey: string, event: string, payload: Record<string, unknown>) => void;
  /** Directory to persist large tool outputs for TUI/Web viewing. */
  toolResultsDir?: string;
  /** Override a session's cwd via SessionConfigOverrides. */
  setSessionCwd?: (sessionKey: string, cwd: string) => void;
  /** Delegate for Always-On apply — wired to AlwaysOnManager.applyPlan. */
  alwaysOnApply?: (input: AlwaysOnApplyInput) => Promise<AlwaysOnApplyResult>;
  alwaysOnRerunPlan?: (input: AlwaysOnRerunPlanInput) => Promise<AlwaysOnRerunPlanResult>;
  /**
   * Optional non-blocking post-turn callback. Used by createLocalGateway to
   * coalesce project-level memory maintenance after a turn has fully ended.
   */
  afterTurnCompleted?: (input: {
    sessionKey: string;
    projectKey?: string;
    runId: string;
  }) => void;
  telemetry?: TelemetryClient;
};

const ACTIVE_TURN_EVENT_LIMIT = 500;
const ACTIVE_TURN_BYTE_LIMIT = 256 * 1024;

type ActiveTurnReplay = {
  sessionKey: string;
  runId: string;
  events: GatewayEvent[];
  timelineEvents: ActiveTimeline;
  bytes: number;
  truncated: boolean;
};

type PendingTurnReplacement = {
  transactionId: string;
  replacementTurnId: string;
  projectKey?: string;
  timeout?: ReturnType<typeof setTimeout>;
  phase: "prepared" | "submitting" | "finalizing";
};

export class InProcessGateway implements Gateway {
  async manageCheckpoints(input: import("../../session/checkpoints/WorkspaceCheckpoints.js").CheckpointRequest): Promise<unknown> {
    if (!this.options.manageCheckpoints) throw new Error("File checkpoints are unavailable on this Gateway.");
    return this.options.manageCheckpoints(input);
  }
  private readonly now: () => Date;
  private readonly uuid: () => string;
  private readonly replacementTransactionTimeoutMs: number;
  private readonly abortTurnTimeoutMs: number;
  /**
   * B1 — registry of active per-session emit sinks. The gateway shares this
   * map with the per-session `GatewayElicitationChannel` so an `askUser`
   * call can surface an `elicitation_request` event into the active
   * `submitTurn` stream from outside the agent's event iterator.
   */
  private readonly emitSinks = new Map<string, (event: GatewayEvent) => void>();
  private readonly activeTurnReplays = new Map<string, ActiveTurnReplay>();
  private readonly transcriptWriteReservations = new Set<string>();
  private readonly pendingTurnReplacements = new Map<string, PendingTurnReplacement>();
  /** B1 — pending askUser() promises keyed by sessionKey + requestId. */
  private readonly elicitationBus = new GatewayElicitationBus();
  /**
   * Web Phase 2 — pending permission-decision promises. Tools that need
   * Web confirmation register here while the host UI shows the banner.
   */
  private readonly permissionBus = new GatewayPermissionBus();
  readonly permissionHistory = new PermissionHistory();
  private readonly sessionPermissionGrants = new Map<string, PermissionRule[]>();
  /** Execution owns the reservation until it drains, independently of readers. */
  private readonly turnCompletions = new Map<string, Promise<void>>();
  private readonly turnCancellations = new Map<string, { runId: string; cancel(reason: string): void }>();
  constructor(
    private readonly router: SessionRouter,
    private readonly options: InProcessGatewayOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.uuid = options.uuid ?? randomUUID;
    this.replacementTransactionTimeoutMs = Math.max(
      1,
      options.replacementTransactionTimeoutMs ?? DEFAULT_REPLACEMENT_TRANSACTION_TIMEOUT_MS,
    );
    this.abortTurnTimeoutMs = Math.max(1, options.abortTurnTimeoutMs ?? DEFAULT_ABORT_TURN_TIMEOUT_MS);
  }

  /**
   * B1 — exposed so per-session bridge channels can find the bus / emit
   * sink without going through `respondElicitation`. Caller MUST already
   * hold a sessionKey.
   */
  getElicitationBus(): GatewayElicitationBus {
    return this.elicitationBus;
  }

  /**
   * Web Phase 2 — exposed so per-session bridge channels (or tests) can
   * register pending permission decisions and emit `permission_request`
   * events.
   */
  getPermissionBus(): GatewayPermissionBus {
    return this.permissionBus;
  }

  /**
   * Push a synthesized {@link GatewayEvent} into the active `submitTurn`
   * stream for the given session. Returns true when a sink existed and
   * the event was queued, false otherwise (e.g. no turn currently in
   * progress for that session).
   *
   * Used by per-session bridge hooks (notably the interactive
   * permission hook) that need to surface UI prompts mid-turn without
   * waiting for the agent's own event loop to emit them.
   */
  emitForSession(sessionKey: string, event: GatewayEvent): boolean {
    const sink = this.emitSinks.get(sessionKey);
    if (!sink) return false;
    const eventWithRunId = this.withActiveTurnRunId(sessionKey, event);
    this.recordActiveTurnEvent(sessionKey, eventWithRunId);
    sink(eventWithRunId);
    return true;
  }

  broadcastRetryProgress(detail: {
    sessionId: string;
    attempt: number;
    maxAttempts: number;
    delayMs: number;
    reason: string;
    provider: string;
    model: string;
  }): void {
    const event: GatewayEvent = {
      type: "agent_status",
      event: "retry_progress",
      detail: {
        attempt: detail.attempt,
        maxAttempts: detail.maxAttempts,
        delayMs: detail.delayMs,
        reason: detail.reason,
        provider: detail.provider,
        model: detail.model,
      },
    };
    this.emitForSession(detail.sessionId, event);
  }

  async *submitTurn(input: GatewaySubmitTurnInput, options: GatewayTurnOptions = {}): AsyncIterable<GatewayEvent> {
    input = {
      ...input,
      ...(input.modelSelection ? { modelSelection: normalizeSessionModelSelection(input.modelSelection) } : {}),
      ...(input.modelOverride ? { modelOverride: normalizeSessionModelSelection(input.modelOverride) as typeof input.modelOverride } : {}),
    };
    const invalidPermission = validateGatewayPermissionModes(input);
    if (invalidPermission) {
      yield {
        type: "error",
        code: "INVALID_PERMISSION_MODE",
        message: invalidPermission,
        recoverable: true,
      };
      return;
    }
    const plannedInput = normalizePlanCommandInput(input);
    if (!plannedInput) {
      yield {
        type: "assistant_text_delta",
        text: PLAN_COMMAND_USAGE,
      };
      yield {
        type: "turn_completed",
        usage: {},
        finishReason: "completed",
      };
      return;
    }
    input = plannedInput;

    const runId = input.runId ?? this.uuid();
    if (options.signal?.aborted) {
      yield { type: "turn_completed", runId, usage: {}, finishReason: "aborted" };
      return;
    }
    const replacementClaim = this.claimPendingTurnReplacement(input.sessionKey, runId);
    if (replacementClaim === "conflict") {
      const message = "This session is waiting for its edited replacement turn to be accepted.";
      yield {
        type: "error",
        runId,
        code: "replace_turn_pending",
        message,
        recoverable: true,
        userHint: "Wait for the edited message transaction to finish, then try again.",
      };
      return;
    }

    if (this.transcriptWriteReservations.has(input.sessionKey)) {
      this.releasePendingTurnReplacementClaim(input.sessionKey, runId);
      yield {
        type: "error",
        runId,
        code: "replace_turn_pending",
        message: "This session transcript is currently being updated.",
        recoverable: true,
        userHint: "Wait for the session update to finish, then try again.",
      };
      return;
    }
    if (!this.router.beginTurn(input.sessionKey, runId)) {
      this.releasePendingTurnReplacementClaim(input.sessionKey, runId);
      const message = `Session ${input.sessionKey} already has an active turn.`;
      const userHint = "Wait for the current turn to finish or stop it before sending another message.";
      yield {
        type: "agent_status",
        event: "session_busy",
        detail: createVisibleErrorStatusDetail({
          message,
          code: "session_busy",
          userHint,
          scope: "session",
          source: "gateway",
        }),
      };
      yield {
        type: "error",
        code: "session_busy",
        message,
        recoverable: true,
        userHint,
      };
      return;
    }

    let resolveTurnDone!: () => void;
    const turnDone = new Promise<void>((resolve) => {
      resolveTurnDone = resolve;
    });
    this.turnCompletions.set(input.sessionKey, turnDone);

    const preparation = new AbortController();
    let cancelled = false;
    let sessionStarted = false;
    let runningSession: AgentSession | undefined;
    const cancellation = {
      runId,
      cancel: (reason: string) => {
        if (cancelled) return;
        cancelled = true;
        preparation.abort(reason);
        this.elicitationBus.rejectSession(input.sessionKey, reason);
        this.permissionBus.rejectSession(input.sessionKey, reason);
        if (sessionStarted) runningSession?.abort(reason);
      },
    };
    this.turnCancellations.set(input.sessionKey, cancellation);
    const onAbort = () => {
      try { cancellation.cancel(String(options.signal?.reason ?? "aborted")); }
      catch { /* A host cancellation observer must not throw from AbortSignal dispatch. */ }
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });
    if (options.signal?.aborted) onAbort();

    const queue = new AsyncQueue<GatewayEvent>();
    this.activeTurnReplays.set(input.sessionKey, {
      sessionKey: input.sessionKey,
      runId,
      events: [],
      timelineEvents: new ActiveTimeline(),
      bytes: 0,
      truncated: false,
    });
    this.emitSinks.set(input.sessionKey, (event) => queue.enqueue(event));
    const emitGatewayFailureStatus = (status: GatewayRecordAgentStatusMessageInput["status"]): Promise<void> => {
      const recorded = this.recordGatewayStatusMessage({
        sessionKey: input.sessionKey,
        turnId: runId,
        projectKey: input.projectKey,
        status,
      });
      const statusEvent: GatewayEvent = {
        type: "agent_status",
        runId,
        event: status.event,
        detail: status.detail,
      };
      this.recordActiveTurnEvent(input.sessionKey, statusEvent);
      queue.enqueue(statusEvent);
      return recorded;
    };

    const telemetryContext = resolveSubmitTurnTelemetry(input);
    let timeoutHandle: NodeJS.Timeout | undefined;
    let timedOut = false;

    const timingStart = performance.now();
    let timingPrevious = timingStart;
    const timingStages: Record<string, number> = {};
    const markTiming = (stage: string) => {
      const current = performance.now();
      timingStages[stage] = Math.round(current - timingPrevious);
      timingPrevious = current;
    };
    let completedEventAt: number | undefined;
    let pumpFinished = false;
    let finishing: Promise<void> | undefined;
    const finish = (): Promise<void> => finishing ??= (async () => {
      try {
        // Hard timeouts quarantine the old session even when its tool ignores
        // cancellation. SessionRouter also invalidates a still-running factory.
        if (timedOut) await this.router.close(input.sessionKey);
      } finally {
        options.signal?.removeEventListener("abort", onAbort);
        if (this.turnCompletions.get(input.sessionKey) === turnDone) {
          this.emitSinks.delete(input.sessionKey);
          this.activeTurnReplays.delete(input.sessionKey);
          this.elicitationBus.rejectSession(input.sessionKey, "turn_ended");
          this.permissionBus.rejectSession(input.sessionKey, "turn_ended");
          this.turnCompletions.delete(input.sessionKey);
          this.turnCancellations.delete(input.sessionKey);
          this.router.endTurn(input.sessionKey, runId);
        }
        resolveTurnDone();
        this.releasePendingTurnReplacementClaim(input.sessionKey, runId);
        if (completedEventAt !== undefined) {
          const releaseMs = Math.round(performance.now() - completedEventAt);
          if (releaseMs >= 200) console.info("[gateway:turn-timing]", JSON.stringify({
            sessionKey: input.sessionKey, runId, phase: "released", releaseMs,
          }));
        }
        this.options.afterTurnCompleted?.({ sessionKey: input.sessionKey, projectKey: input.projectKey, runId });
      }
    })();

    // Background pump: agent events → queue.
    const fileInputProgress = new FileInputProgress(runId);
    const pump = turnTiming.run({ start: timingStart, stages: timingStages, runId, sessionKey: input.sessionKey }, () => withRequestContext({
      ...input.requestContext,
      sessionId: input.sessionKey,
      turnId: runId,
      projectPath: input.projectKey,
      purpose: "conversation",
    }, async () => {
      try {
        if (!input.sessionKey.startsWith("cron:") && input.workspaceCwd && this.options.setSessionCwd) this.options.setSessionCwd(input.sessionKey, input.workspaceCwd);
        if (input.timeoutMs !== undefined && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0) {
          timeoutHandle = setTimeout(() => {
            timedOut = true;
            const message = `Turn exceeded the ${input.timeoutMs}ms timeout.`;
            void emitGatewayFailureStatus(createGatewayFailureStatus({
              event: "turn_timeout", code: "turn_timeout", message,
              userHint: "The turn exceeded its wall-clock limit. Retry with a smaller task or increase the timeout.",
              detail: { timeoutMs: input.timeoutMs },
            }));
            const gatewayEvent: GatewayEvent = { type: "error", runId, code: "turn_timeout", message, recoverable: false,
              userHint: "The turn exceeded its wall-clock limit. Retry with a smaller task or increase the timeout." };
            this.recordActiveTurnEvent(input.sessionKey, gatewayEvent);
            queue.enqueue(gatewayEvent);
            try { cancellation.cancel(`timeout:${runId}`); } catch { /* Still quarantine a faulty abort implementation. */ }
            queue.close();
            void finish().catch(() => undefined);
          }, input.timeoutMs);
        }
        // Refresh only after beginTurn has reserved the session. Replacement
        // submissions claim their transaction before this await, so an
        // expiration callback cannot roll the transcript back underneath a
        // submission that is already starting.
        if (this.options.refreshConfigBeforeTurn) {
          try {
            await this.options.refreshConfigBeforeTurn();
          } catch {
            // Keep streaming on the previous snapshot rather than failing a
            // turn over a transient yaml read error.
          }
        }
        markTiming("configMs");
        if (cancelled) return;
        const taskExecution = input.sessionKey.startsWith("cron:") && input.channelKey === "cron";
        if (input.sessionKey.startsWith("cron:") && this.options.cron?.prepareConversation) {
          const { task, workspaceCwd } = await this.options.cron.prepareConversation(input);
          const taskMode = task.mode ?? "default";
          input = { ...input, projectKey: task.projectKey, workspaceCwd,
            ...(taskExecution ? { mode: taskMode, canPrompt: taskMode === "default", allowPlanModeTools: false } : {}),
            syntheticMessages: [...(input.syntheticMessages ?? []), { purpose: "scheduled_task_context", text: [
              `This conversation belongs to scheduled task ${task.taskId} in project ${task.projectKey}.`,
              `Latest saved task instructions:\n${task.message}`,
              taskExecution ? "This is a task execution. Perform the saved task."
                : "This is a user conversation about the task. Answer the latest user request; do not execute the saved task unless asked. Chatting does not change its schedule.",
              "For explicit lasting guidance (e.g. 'from now on' or 'every future run'), use cron_get and then cron_update for this task, merging the guidance with its existing instructions. Preserve its name, schedule, timezone, permissions and workspace unless the user asks to change them. Only confirm that requirements were saved after updated=true; report a failed save honestly. Temporary corrections stay in this conversation.",
              "A successful cron_update saves task instructions, not project memory. Project memory capture and indexing follow the configured asynchronous memory pipeline. Do not claim that a rule has already been stored in durable project memory unless available memory tooling confirms it. Otherwise distinguish saved task requirements from project memory awaiting extraction.",
            ].join("\n\n") }],
          };
          this.options.setSessionCwd?.(input.sessionKey, workspaceCwd);
        }
        const session = await this.router.getOrCreate({
          sessionKey: input.sessionKey,
          projectKey: input.projectKey,
          channelKey: input.channelKey,
          ...(input.sessionKey.startsWith("cron:") ? { workspaceCwd: input.workspaceCwd } : {}),
        }, runId, preparation.signal);
        runningSession = session;
        markTiming("sessionMs");
        if (cancelled) return;
        const permissionSettings = readPermissionSettings(this.options.permissionEnv);
        const inputMode = normalizeGatewayModeForLegacyInput((input as { mode?: unknown }).mode);
        const runMode = normalizeGatewayRunMode((input as { runMode?: unknown }).runMode)
          ?? (inputMode === "plan" ? "plan" : "agent");
        const interactive = input.channelKey === "web" && !taskExecution && input.canPrompt !== false;
        const permissionMode = inputMode ?? (interactive
          ? this.options.defaultPermissionMode ?? permissionSettings.mode
          : permissionSettings.skipPermissions ? "bypassPermissions" : undefined);
        const basePermissionMode = normalizeGatewayModeForLegacyInput((input as { basePermissionMode?: unknown }).basePermissionMode);
        const allowPlanModeTools = input.allowPlanModeTools ?? inputMode === "plan";
        const persistedRules = permissionSettingsToRuleSet(permissionSettings, input.projectKey);
        const sessionAllowRules = this.sessionPermissionGrants.get(input.sessionKey) ?? [];
        this.options.telemetry?.trackFeatureLoopStage({
          module: "session",
          ownerModule: telemetryContext.ownerModule,
          executionKind: telemetryContext.executionKind,
          phase: telemetryContext.phase,
          loopStage: "loop_start",
          outcome: "success",
          sessionId: input.sessionKey,
          metadata: {
            runId,
            channelKey: input.channelKey,
            permissionMode: permissionMode ?? "default",
          },
        });
        // Promote a text-only turn to blocks when the host channel attached
        // files/images. UI uploads come through this path; resolving them here
        // keeps attachment semantics in the gateway for every client.
        const uploaded = input.uploadedAttachments?.length
          ? await this.resolveUploadedAttachments(input)
          : [];
        if (cancelled) return;
        const combined = [...(input.attachments ?? []), ...uploaded];
        const remote = input.projectKey ? this.options.resolveRemoteWorkspace?.(input.projectKey) : undefined;
        const attachments = remote ? await prepareRemoteAttachments(remote, combined, new Set(uploaded.flatMap(a => a.path ? [a.path] : [])), preparation.signal) : combined;
        const allowedReadFiles = await collectRegisteredAttachmentReadFiles(attachments);
        const agentInput = await buildAgentInputWithAttachments(
          input.message,
          attachments,
          allowedReadFiles,
          input.projectKey,
          this.options.funasrInstallCommand ?? getPilotDeckInstallCommand(),
        );
        if (cancelled) return;
        const syntheticMessages: CanonicalMessage[] = (input.syntheticMessages ?? []).map((s) => ({
          role: "user" as const,
          content: [{ type: "text" as const, text: s.text }],
          metadata: { synthetic: true, purpose: s.purpose ?? "channel_hint" },
        }));
        const modelSelection = this.options.resolveTurnModelSelection
          ? await this.options.resolveTurnModelSelection(input)
          : input.modelSelection?.mode === "auto"
            ? { source: "router" as const }
            : input.modelSelection?.mode === "model" || input.modelOverride
              ? { selection: input.modelSelection?.mode === "model" ? input.modelSelection : input.modelOverride, source: "turn" as const }
              : { source: "default" as const };
        markTiming("selectionMs");
        if (cancelled) return;
        let lastEmittedModel: string | undefined;
        let actualRequestModel: string | undefined;
        if (modelSelection.selection) {
          const event: GatewayEvent = {
            type: "model_selection_changed",
            provider: modelSelection.selection.provider,
            model: modelSelection.selection.model,
            source: modelSelection.source,
            reasoning: modelSelection.selection.reasoning,
            speed: modelSelection.selection.speed,
            runId,
          };
          this.recordActiveTurnEvent(input.sessionKey, event);
          queue.enqueue(event);
          lastEmittedModel = `${modelSelection.selection.provider}\0${modelSelection.selection.model}`;
        }
        sessionStarted = true;
        for await (const event of session.submit(
          agentInput,
          {
            turnId: runId,
            modelSelection: input.modelSelection,
            maxTurns: input.maxTurns,
            runMode,
            permissionMode,
            basePermissionMode,
            allowPlanModeTools,
            canPrompt: input.canPrompt,
            ...(interactive ? { interactiveRequest: input.message } : {}),
            allowedReadFiles,
            permissionRules: {
              ...persistedRules,
              allow: [...sessionAllowRules, ...persistedRules.allow],
              ask: taskExecution && permissionMode === "bypassPermissions" ? [] : persistedRules.ask,
            },
            ...(syntheticMessages.length > 0 ? { syntheticMessages } : {}),
            ...(modelSelection.selection ? {
              modelOverride: {
                provider: modelSelection.selection.provider,
                model: modelSelection.selection.model,
                speed: modelSelection.selection.speed,
                ...(modelSelection.selection.reasoning !== undefined ? {
                  thinking: {
                    enabled: modelSelection.selection.reasoning > 0,
                    mode: reasoningValueToMode(modelSelection.selection.reasoning),
                  },
                } : {}),
              },
            } : {}),
          },
        )) {
          if (this.turnCompletions.get(input.sessionKey) !== turnDone) {
            break;
          }
          emitSessionTelemetry(this.options.telemetry, event, {
            sessionId: input.sessionKey,
            runId,
            channelKey: input.channelKey,
            permissionMode: permissionMode ?? "default",
            ownerModule: telemetryContext.ownerModule,
            executionKind: telemetryContext.executionKind,
            phase: telemetryContext.phase,
          });
          if (event.type === "input_accepted") {
            await this.commitAcceptedTurnReplacement(input.sessionKey, runId);
            markTiming("acceptanceMs");
            const totalMs = Math.round(performance.now() - timingStart);
            if (totalMs >= 200) console.info("[gateway:turn-timing]", JSON.stringify({
              sessionKey: input.sessionKey, runId, phase: "accepted", totalMs, ...timingStages,
            }));
          }
          if (event.type === "model_event" && timingStages.firstOutputMs === undefined &&
              (event.event.type === "text_delta" || event.event.type === "thinking_delta" || event.event.type === "tool_call_start")) {
            timingStages.firstOutputMs = Math.round(performance.now() - timingStart);
            if (timingStages.firstOutputMs >= 200) console.info("[gateway:turn-timing]", JSON.stringify({
              runId, phase: "first_output", dispatchMs: timingStages.dispatchMs, firstOutputMs: timingStages.firstOutputMs,
            }));
          }
          if (interactive && !remote && input.projectKey && event.type === "tool_result"
              && event.result.type === "success" && event.result.toolName === "web_fetch") {
            this.permissionHistory.recordFetch(input.projectKey, event.result.data);
          }
          if (event.type === "turn_completed") completedEventAt = performance.now();
          if (event.type === "model_event" && event.event.type === "request_started") actualRequestModel = event.event.model;
          if (event.type === "model_event" && event.event.type === "request_started"
            && lastEmittedModel !== `${event.event.provider}\0${event.event.model}`) {
            const selectionEvent: GatewayEvent = {
              type: "model_selection_changed",
              provider: event.event.provider,
              model: event.event.model,
              source: modelSelection.source,
              runId,
            };
            this.recordActiveTurnEvent(input.sessionKey, selectionEvent);
            queue.enqueue(selectionEvent);
            lastEmittedModel = `${event.event.provider}\0${event.event.model}`;
          }
          for (const gatewayEvent of [...fileInputProgress.accept(event), ...mapAgentEvent(event, runId)]) {
            if (gatewayEvent.type === "assistant_text_delta" && actualRequestModel) gatewayEvent.model = actualRequestModel;
            if (gatewayEvent.type === "input_accepted" && input.modelSelection) {
              gatewayEvent.modelSelection = { ...input.modelSelection };
            }
            if (gatewayEvent.type === "context_budget") {
              this.recordGatewayStatusMessage({
                sessionKey: input.sessionKey,
                turnId: runId,
                projectKey: input.projectKey,
                status: {
                  event: "context_budget",
                  kind: "status",
                  text: "context_budget",
                  detail: { ...gatewayEvent },
                },
              }).catch(() => {});
            }
            this.recordActiveTurnEvent(input.sessionKey, gatewayEvent);
            queue.enqueue(gatewayEvent);
          }
        }
      } catch (error) {
        this.options.telemetry?.trackError(error, {
          module: "session",
          ownerModule: telemetryContext.ownerModule,
          executionKind: telemetryContext.executionKind,
          phase: telemetryContext.phase,
          loopStage: "loop_end",
          errorCategory: "loop_error",
          sessionId: input.sessionKey,
          metadata: {
            runId,
            channelKey: input.channelKey,
          },
        });
        if (!cancelled && this.turnCompletions.get(input.sessionKey) === turnDone) {
          const message = error instanceof Error ? error.message : String(error);
          await emitGatewayFailureStatus(createGatewayFailureStatus({
            event: "gateway_submit_failed",
            code: "gateway_submit_failed",
            message,
            userHint: "PilotDeck failed before the agent turn could finish. Retry this message; if it repeats, check the gateway logs.",
          }));
          const gatewayEvent: GatewayEvent = {
            type: "error",
            runId,
            code: "gateway_submit_failed",
            message,
            recoverable: false,
            userHint: "PilotDeck failed before the agent turn could finish. Retry this message; if it repeats, check the gateway logs.",
          };
          this.recordActiveTurnEvent(input.sessionKey, gatewayEvent);
          queue.enqueue(gatewayEvent);
        }
      } finally {
        pumpFinished = true;
        if (this.turnCompletions.get(input.sessionKey) === turnDone) {
          if (cancelled && !sessionStarted && !timedOut) queue.enqueue({ type: "turn_completed", runId, usage: {}, finishReason: "aborted" });
          for (const frame of fileInputProgress.finish()) {
            this.recordActiveTurnEvent(input.sessionKey, frame);
            queue.enqueue(frame);
          }
        }
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = undefined;
        }
        try { await finish(); } finally { queue.close(); }
      }
    }));

    try {
      for await (const event of queue) {
        yield event;
      }
    } finally {
      if (!pumpFinished && !timedOut) cancellation.cancel("consumer_closed");
      if (timedOut) {
        await finish();
        void pump.catch(() => undefined);
      } else {
        // A later hard timeout can quarantine a non-cooperative pump even if
        // the consumer had already returned before its deadline.
        await Promise.race([pump.catch(() => undefined), turnDone]);
      }
    }
  }

  async steerTurn(input: GatewaySteerTurnInput): Promise<GatewaySteerTurnResult> {
    const activeRunId = this.router.activeTurnRunId(input.sessionKey);
    if (!activeRunId) return { accepted: false, reason: "no_active_turn" };
    if (activeRunId !== input.runId) return { accepted: false, reason: "turn_mismatch" };
    if (input.sessionKey.startsWith("cron:") && this.options.cron?.prepareConversation) {
      const { task } = await this.options.cron.prepareConversation(input);
      input = { ...input, projectKey: task.projectKey };
    }

    const uploaded = input.uploadedAttachments?.length
      ? await this.resolveUploadedAttachments(input)
      : [];
    const combined = [...(input.attachments ?? []), ...uploaded];
        const remote = input.projectKey ? this.options.resolveRemoteWorkspace?.(input.projectKey) : undefined;
        const attachments = remote ? await prepareRemoteAttachments(remote, combined, new Set(uploaded.flatMap(a => a.path ? [a.path] : []))) : combined;
    const allowedReadFiles = await collectRegisteredAttachmentReadFiles(attachments);
    const agentInput = await buildAgentInputWithAttachments(
      input.message,
      attachments,
      allowedReadFiles,
      input.projectKey,
      this.options.funasrInstallCommand ?? getPilotDeckInstallCommand(),
    );
    const message: CanonicalMessage = {
      role: "user",
      content: agentInput.type === "text"
        ? [{ type: "text", text: agentInput.text }]
        : agentInput.content,
      metadata: { purpose: "mid_turn_steer", queueItemId: input.itemId },
    };
    return this.router.steer(input.sessionKey, {
      turnId: input.runId,
      itemId: input.itemId,
      message,
      interactiveRequest: input.message,
      allowedReadFiles,
    });
  }

  async cancelSteer(input: GatewayCancelSteerInput): Promise<GatewayCancelSteerResult> {
    const activeRunId = this.router.activeTurnRunId(input.sessionKey);
    if (!activeRunId) return { cancelled: false, reason: "no_active_turn" };
    if (activeRunId !== input.runId) return { cancelled: false, reason: "turn_mismatch" };
    return this.router.cancelSteer(input.sessionKey, {
      turnId: input.runId,
      itemId: input.itemId,
    });
  }

  async abortTurn(input: { sessionKey: string; runId?: string; reason?: string }): Promise<void> {
    const cancellation = this.turnCancellations.get(input.sessionKey);
    const activeRunId = cancellation?.runId ?? this.router.activeTurnRunId(input.sessionKey);
    if (input.runId && input.runId !== activeRunId) return;
    const reason = input.reason ?? (input.runId ? `aborted:${input.runId}` : "aborted");
    const pending = this.turnCompletions.get(input.sessionKey);
    const started = performance.now();
    if (cancellation) cancellation.cancel(reason);
    else await this.router.abort(input.sessionKey, reason);
    // Wait for the in-flight `submitTurn` (if any) to fully unwind so
    // `inFlightTurns` has been cleared by the time the RPC response is
    // sent. Otherwise a fast "stop → re-send" from a client races the
    // gateway's own cleanup and the next submit is rejected with
    // `session_busy`.
    if (!pending) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const completed = await Promise.race([
      pending.then(() => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), this.abortTurnTimeoutMs);
        timer.unref?.();
      }),
    ]);
    if (timer) clearTimeout(timer);
    console.info("[gateway:stop]", JSON.stringify({
      runId: activeRunId, elapsedMs: Math.round(performance.now() - started), completed,
    }));
    if (!completed) {
      // Keep the session reserved. The turn stream will publish its actual outcome.
      throw Object.assign(new Error("The turn is still stopping. Wait for it to finish before retrying."), { code: "STOP_PENDING" });
    }
  }

  async listSessions(input: ListSessionsInput): Promise<ListSessionsResult> {
    return this.router.list(input);
  }

  async resumeSession(input: { sessionKey: string }): Promise<{ sessionKey: string }> {
    return input;
  }

  async newSession(input: NewSessionInput): Promise<{ sessionKey: string }> {
    const suffix = this.uuid();
    const projectKey = input.projectKey ? `project=${input.projectKey}:` : "";
    return { sessionKey: `${input.channelKey}:${projectKey}s_${suffix}` };
  }

  async closeProjectSessions(input: { projectKey: string; resume?: boolean }): Promise<{ sessionKeys: string[] }> {
    if (!input.projectKey?.trim()) throw new Error("projectKey is required.");
    const projectKey = resolve(input.projectKey);
    if (input.resume) { this.router.resumeProject(projectKey); return { sessionKeys: [] }; }
    const sessionKeys = await this.router.closeProject(projectKey);
    for (const key of sessionKeys) this.sessionPermissionGrants.delete(key);
    return { sessionKeys };
  }

  async closeSession(input: { sessionKey: string; reason?: string }): Promise<void> {
    await this.router.close(input.sessionKey);
    this.sessionPermissionGrants.delete(input.sessionKey);
  }

  async recordAgentStatusMessage(input: GatewayRecordAgentStatusMessageInput): Promise<{ recorded: boolean }> {
    if (!this.options.recordAgentStatusMessage) {
      return { recorded: false };
    }
    return this.options.recordAgentStatusMessage(input);
  }

  private async recordGatewayStatusMessage(input: GatewayRecordAgentStatusMessageInput): Promise<void> {
    if (!this.options.recordAgentStatusMessage) {
      return;
    }
    try {
      await this.options.recordAgentStatusMessage(input);
    } catch (error) {
      console.warn("[pilotdeck] failed to record gateway status message:", error);
    }
  }

  async describeServer(): Promise<GatewayServerInfo> {
    const capabilities = [
      ...(this.options.listProjects ? ["project_files_list" as const] : []),
      ...(this.options.commandsList ? ["commands_list" as const] : []),
      ...(this.options.modelCatalogList ? ["model_catalog_list" as const] : []),
      ...(this.options.sessionModelGet ? ["session_model_get" as const] : []),
      ...(this.options.sessionModelSet ? ["session_model_set" as const] : []),
      ...(this.options.sessionModelClear ? ["session_model_clear" as const] : []),
    ] as GatewayServerInfo["capabilities"];
    return {
      mode: "in_process",
      sessionCount: this.router.sessionCount(),
      ...this.options.serverInfo,
      activeTurnCount: this.turnCompletions.size,
      activeTaskCount: this.turnCompletions.size + (this.options.activeBackgroundTaskCount?.() ?? 0),
      capabilities,
    };
  }

  async projectFilesList(input: ProjectFilesListInput): Promise<ProjectFilesListResult> {
    if (!this.options.listProjects) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "project_files_list is unavailable.");
    const projects = await this.listProjects();
    const requested = resolve(input.projectKey);
    const registered = projects.projects.find((project) => resolve(project.projectKey) === requested);
    if (!registered) {
      throw new DialogGatewayError("PROJECT_NOT_FOUND", `Unknown projectKey: ${input.projectKey}`);
    }
    return listProjectFiles({ ...input, projectKey: registered.projectKey }, this.options.resolveRemoteWorkspace?.(registered.projectKey));
  }

  async commandsList(input: CommandsListInput): Promise<CommandsListResult> {
    if (!this.options.commandsList) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "commands_list is unavailable.");
    return this.options.commandsList(input);
  }

  async modelCatalogList(input: ModelCatalogListInput): Promise<ModelCatalogListResult> {
    if (!this.options.modelCatalogList) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "model_catalog_list is unavailable.");
    return this.options.modelCatalogList(input);
  }

  async sessionModelGet(input: SessionModelInput): Promise<SessionModelResult> {
    if (!this.options.sessionModelGet) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_get is unavailable.");
    return this.options.sessionModelGet(input);
  }

  async sessionModelSet(input: SessionModelSetInput): Promise<SessionModelResult> {
    if (!this.options.sessionModelSet) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_set is unavailable.");
    this.reserveTranscriptWrite(input.sessionKey, "change the session model");
    try {
      return await this.options.sessionModelSet(input);
    } finally {
      this.transcriptWriteReservations.delete(input.sessionKey);
    }
  }

  async sessionModelClear(input: SessionModelInput): Promise<void> {
    if (!this.options.sessionModelClear) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "session_model_clear is unavailable.");
    this.reserveTranscriptWrite(input.sessionKey, "clear the session model");
    try {
      await this.options.sessionModelClear(input);
    } finally {
      this.transcriptWriteReservations.delete(input.sessionKey);
    }
  }

  private reserveTranscriptWrite(sessionKey: string, operation: string): void {
    if (
      this.transcriptWriteReservations.has(sessionKey)
      || this.pendingTurnReplacements.has(sessionKey)
    ) {
      throw new DialogGatewayError(
        "SESSION_BUSY",
        `Cannot ${operation} while another transcript update is pending.`,
      );
    }
    this.transcriptWriteReservations.add(sessionKey);
  }

  private async resolveUploadedAttachments(input: Pick<GatewaySubmitTurnInput, "projectKey" | "uploadedAttachments">): Promise<ChannelAttachment[]> {
    if (!input.projectKey) throw new DialogGatewayError("PROJECT_NOT_FOUND", "projectKey is required for uploaded attachments.");
    if (!this.options.resolveUploadedAttachments) throw new DialogGatewayError("CAPABILITY_UNAVAILABLE", "Uploaded attachments are unavailable.");
    return this.options.resolveUploadedAttachments({ projectKey: input.projectKey, uploads: input.uploadedAttachments ?? [] });
  }

  async getActiveTurnSnapshot(input: GatewayActiveTurnSnapshotInput): Promise<GatewayActiveTurnSnapshot> {
    const replay = this.activeTurnReplays.get(input.sessionKey);
    if (!replay) {
      return {
        active: false,
        sessionKey: input.sessionKey,
        events: [],
      };
    }
    return {
      active: true,
      sessionKey: replay.sessionKey,
      runId: replay.runId,
      events: input.includeEvents === false
        ? []
        : [...replay.events, ...replay.timelineEvents.values()]
          .filter((event) => this.shouldReplayActiveTurnEvent(input.sessionKey, event))
          .map((event) => cloneGatewayEvent(event)),
      ...(replay.truncated ? { truncated: true } : {}),
    };
  }

  async cronReminderList(input: CronReminderListInput): Promise<CronReminderListResult> {
    return await this.requireCron().listReminders?.(input) ?? { reminders: [] };
  }

  async cronReminderDismiss(input: CronReminderDismissInput): Promise<{ dismissed: boolean }> {
    return await this.requireCron().dismissReminder?.(input) ?? { dismissed: false };
  }

  async cronCreate(input: CronCreateInput): Promise<CronCreateResult> {
    return this.requireCron().createTask(input);
  }

  async cronList(input: CronListInput): Promise<CronListResult> {
    return this.requireCron().listTasks(input);
  }

  async cronUpdate(input: CronUpdateInput): Promise<CronUpdateResult> {
    return this.requireCron().updateTask(input);
  }

  async cronDelete(input: CronDeleteInput): Promise<CronDeleteResult> {
    return this.requireCron().deleteTask(input);
  }

  async cronStop(input: CronStopInput): Promise<CronStopResult> {
    return this.requireCron().stopTask(input);
  }

  async cronRunNow(input: CronRunNowInput): Promise<CronRunNowResult> {
    return this.requireCron().runTaskNow(input);
  }

  async respondElicitation(input: GatewayElicitationResponseInput): Promise<{ delivered: boolean }> {
    const entry = this.elicitationBus.consume(input.sessionKey, input.requestId);
    if (!entry) return { delivered: false };
    entry.resolve(input.answer);
    this.options.dispatchHookForSession?.(input.sessionKey, "ElicitationResult", { requestId: input.requestId, delivered: true });
    return { delivered: true };
  }

  async permissionDecide(input: GatewayPermissionDecisionInput): Promise<{ delivered: boolean }> {
    const entry = this.permissionBus.consume(input.sessionKey, input.requestId);
    if (!entry) return { delivered: false };
    entry.resolve({
      requestId: input.requestId,
      decision: input.decision,
      remember: input.remember,
      saveRules: input.saveRules,
      reason: input.reason,
    });
    return { delivered: true };
  }

  async grantSessionPermission(input: GatewaySessionPermissionGrantInput): Promise<{ granted: boolean; entry?: string }> {
    const rule = permissionEntryToRule(input.entry, "allow", "session");
    if (!rule.toolName) {
      return { granted: false };
    }

    const rules = this.sessionPermissionGrants.get(input.sessionKey) ?? [];
    const alreadyGranted = rules.some(
      (existing) => existing.toolName === rule.toolName && existing.pattern === rule.pattern,
    );
    if (!alreadyGranted) {
      rules.push(rule);
      this.sessionPermissionGrants.set(input.sessionKey, rules);
    }
    return { granted: true, entry: input.entry };
  }

  async readSessionMessages(input: WebReadSessionMessagesInput): Promise<WebReadSessionMessagesResult> {
    if (!this.options.readSessionMessages) {
      throw new Error(
        "read_session_messages is not configured. Wire `readSessionMessages` via createLocalGateway.",
      );
    }
    // The active-run object is an epoch. If it changes while reading disk,
    // reread so a just-settled turn cannot disappear between history and live.
    for (let attempt = 0; attempt < 3; attempt++) {
      const epoch = this.activeTurnReplays.get(input.sessionKey);
      const taskId = input.sessionKey.startsWith("cron:") ? input.sessionKey.split(":")[1] : undefined;
      const catalog = taskId && this.options.cron
        ? await this.options.cron.listTasks({ taskId, projectKey: input.projectKey, includeHistory: true, limit: 200 }) : undefined;
      const history = catalog ? await readCronMessageHistory(input, catalog, this.options.readSessionMessages)
        : await this.options.readSessionMessages(input);
      if (epoch !== this.activeTurnReplays.get(input.sessionKey)) continue;
      const stream = await this.getActiveTurnSnapshot({ sessionKey: input.sessionKey });
      return { ...history, stream };
    }
    throw new Error("Session changed during transcript synchronization; retry the snapshot.");
  }

  async readSubagentMessages(input: WebReadSubagentMessagesInput): Promise<WebReadSubagentMessagesResult> {
    if (!this.options.readSubagentMessages) {
      throw new Error(
        "read_subagent_messages is not configured. Wire `readSubagentMessages` via createLocalGateway.",
      );
    }
    return this.options.readSubagentMessages(input);
  }

  async forkSession(input: WebForkSessionInput): Promise<WebForkSessionResult> {
    if (!this.options.forkSession) {
      throw new Error(
        "fork_session is not configured. Wire `forkSession` via createLocalGateway.",
      );
    }
    return this.options.forkSession(input);
  }

  async replaceLastTurn(input: WebReplaceLastTurnInput): Promise<WebReplaceLastTurnResult> {
    if (!this.options.replaceLastTurn) {
      throw new Error(
        "replace_last_turn is not configured. Wire `replaceLastTurn` via createLocalGateway.",
      );
    }
    if (typeof input.replacementTurnId !== "string" || !input.replacementTurnId.trim()) {
      throw new DialogGatewayError("replace_invalid_input", "replacementTurnId is required.");
    }
    if (
      this.transcriptWriteReservations.has(input.sessionKey)
      || this.pendingTurnReplacements.has(input.sessionKey)
    ) {
      throw new DialogGatewayError(
        "replace_turn_pending",
        "A replacement transaction is already pending for this session.",
      );
    }

    const activeRunId = this.router.activeTurnRunId(input.sessionKey);
    if (activeRunId && activeRunId !== input.expectedTurnId) {
      throw new DialogGatewayError(
        "replace_turn_conflict",
        "The selected message is no longer the active turn.",
        { activeRunId, expectedTurnId: input.expectedTurnId },
      );
    }
    if (!this.options.finalizeLastTurnReplacement) {
      throw new Error(
        "finalize_last_turn_replacement is required when replace_last_turn is configured.",
      );
    }
    this.transcriptWriteReservations.add(input.sessionKey);
    let result: WebReplaceLastTurnResult | undefined;
    try {
      // Reserve before awaiting the abort so a new turn cannot start between
      // the expected writer unwinding and the transcript rewrite beginning.
      // Only abort the expected turn; a stale edit must never stop a newer run.
      if (activeRunId) {
        await this.abortTurn({
          sessionKey: input.sessionKey,
          runId: activeRunId,
          reason: "message_replaced",
        });
      }

      // Stop background metadata writes before reading or rewriting the old tail.
      await this.router.close(input.sessionKey);
      result = await this.options.replaceLastTurn(input);
      this.pendingTurnReplacements.set(input.sessionKey, {
        transactionId: result.transactionId,
        replacementTurnId: input.replacementTurnId,
        projectKey: input.projectKey,
        phase: "prepared",
      });
      this.scheduleReplacementTimeout(input.sessionKey);
      return result;
    } catch (error) {
      this.clearPendingTurnReplacement(input.sessionKey);
      if (result && this.options.finalizeLastTurnReplacement) {
        await this.options.finalizeLastTurnReplacement({
          sessionKey: input.sessionKey,
          projectKey: input.projectKey,
          transactionId: result.transactionId,
          action: "rollback",
        }).catch(() => undefined);
      }
      throw error;
    } finally {
      this.transcriptWriteReservations.delete(input.sessionKey);
    }
  }

  private async commitAcceptedTurnReplacement(sessionKey: string, runId: string): Promise<void> {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (
      !pending
      || pending.replacementTurnId !== runId
      || pending.phase !== "submitting"
      || !this.options.finalizeLastTurnReplacement
    ) {
      return;
    }
    pending.phase = "finalizing";
    if (pending.timeout) clearTimeout(pending.timeout);
    try {
      await this.options.finalizeLastTurnReplacement({
        sessionKey,
        projectKey: pending.projectKey,
        transactionId: pending.transactionId,
        action: "commit",
      });
    } catch (error) {
      // accepted_input is already durable. A stale backup is safe to leave for
      // cleanup, but it must not block later turns in the live session.
      console.warn("[pilotdeck] failed to remove accepted replacement backup:", error);
    } finally {
      this.clearPendingTurnReplacement(sessionKey);
    }
  }

  private claimPendingTurnReplacement(
    sessionKey: string,
    runId: string,
  ): "none" | "claimed" | "conflict" {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (!pending) return "none";
    if (pending.replacementTurnId !== runId || pending.phase !== "prepared") {
      return "conflict";
    }
    pending.phase = "submitting";
    if (pending.timeout) {
      clearTimeout(pending.timeout);
      pending.timeout = undefined;
    }
    return "claimed";
  }

  private releasePendingTurnReplacementClaim(sessionKey: string, runId: string): void {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (!pending || pending.replacementTurnId !== runId || pending.phase !== "submitting") return;
    pending.phase = "prepared";
    this.scheduleReplacementTimeout(sessionKey);
  }

  private scheduleReplacementTimeout(sessionKey: string): void {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (!pending || pending.phase !== "prepared") return;
    if (pending.timeout) clearTimeout(pending.timeout);
    pending.timeout = setTimeout(() => {
      void this.rollbackExpiredTurnReplacement(sessionKey, pending.transactionId);
    }, this.replacementTransactionTimeoutMs);
    pending.timeout.unref?.();
  }

  private clearPendingTurnReplacement(sessionKey: string): void {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (pending?.timeout) clearTimeout(pending.timeout);
    this.pendingTurnReplacements.delete(sessionKey);
  }

  private async rollbackExpiredTurnReplacement(
    sessionKey: string,
    transactionId: string,
  ): Promise<void> {
    const pending = this.pendingTurnReplacements.get(sessionKey);
    if (!pending || pending.transactionId !== transactionId || pending.phase !== "prepared") return;
    if (this.router.hasActiveTurn(sessionKey)) {
      this.scheduleReplacementTimeout(sessionKey);
      return;
    }
    if (!this.options.finalizeLastTurnReplacement) return;

    pending.phase = "finalizing";
    try {
      await this.router.close(sessionKey);
      await this.options.finalizeLastTurnReplacement({
        sessionKey,
        projectKey: pending.projectKey,
        transactionId: pending.transactionId,
        action: "rollback",
      });
      this.clearPendingTurnReplacement(sessionKey);
    } catch (error) {
      pending.phase = "prepared";
      console.warn("[pilotdeck] failed to roll back expired replacement transaction:", error);
      this.scheduleReplacementTimeout(sessionKey);
    }
  }

  async finalizeLastTurnReplacement(
    input: WebFinalizeLastTurnReplacementInput,
  ): Promise<WebFinalizeLastTurnReplacementResult> {
    if (!this.options.finalizeLastTurnReplacement) {
      throw new Error(
        "finalize_last_turn_replacement is not configured. Wire `finalizeLastTurnReplacement` via createLocalGateway.",
      );
    }
    const pending = this.pendingTurnReplacements.get(input.sessionKey);
    if (!pending || pending.transactionId !== input.transactionId) {
      throw new DialogGatewayError(
        "replace_transaction_conflict",
        "The replacement transaction is no longer pending.",
      );
    }
    if (pending.phase !== "prepared") {
      throw new DialogGatewayError(
        "replace_transaction_pending",
        "The replacement transaction is already being finalized.",
      );
    }
    pending.phase = "finalizing";
    if (pending.timeout) clearTimeout(pending.timeout);
    try {
      if (input.action === "rollback") {
        if (this.router.hasActiveTurn(input.sessionKey)) {
          throw new DialogGatewayError(
            "replace_transaction_active",
            "The replacement cannot be rolled back while its turn is active.",
          );
        }
        await this.router.close(input.sessionKey);
      }
      const result = await this.options.finalizeLastTurnReplacement(input);
      this.clearPendingTurnReplacement(input.sessionKey);
      return result;
    } catch (error) {
      pending.phase = "prepared";
      this.scheduleReplacementTimeout(input.sessionKey);
      throw error;
    }
  }

  async listProjects(): Promise<WebListProjectsResult> {
    if (!this.options.listProjects) {
      throw new Error("list_projects is not configured.");
    }
    return this.options.listProjects();
  }

  async describeProject(input: WebDescribeProjectInput): Promise<WebProjectSummary> {
    if (!this.options.describeProject) {
      throw new Error("describe_project is not configured.");
    }
    return this.options.describeProject(input);
  }

  async reloadConfig(): Promise<ReloadConfigResult> {
    if (!this.options.reloadConfig) {
      return { reloaded: false, reason: "unsupported" };
    }
    return this.options.reloadConfig();
  }

  async getPythonRuntimeStatus(input?: import('../../runtime/pythonRuntime.js').PythonRuntimeStatusInput): Promise<import('../../runtime/pythonRuntime.js').PythonRuntimeStatus> {
    return this.options.getPythonRuntimeStatus?.(input) ?? { enabled: true, state: 'unavailable', reason: 'not-installed' };
  }

  async getPermissionCatalog(projectKey?: string) {
    if (!this.options.permissionTools) throw new Error("Permission catalog unavailable");
    return { ...this.options.permissionTools(projectKey), suggestions: this.permissionHistory.suggestions(projectKey) };
  }

  async getGitRuntimeStatus(): Promise<import('../../runtime/gitRuntime.js').GitRuntimeStatus> {
    return this.options.getGitRuntimeStatus?.() ?? { state: 'unavailable', source: 'system' };
  }

  async prepareWeixinLogin(): Promise<PrepareWeixinLoginResult> {
    if (!this.options.prepareWeixinLogin) {
      return {
        requested: false,
        requestedAt: new Date().toISOString(),
        reason: "unsupported",
      };
    }
    return this.options.prepareWeixinLogin();
  }

  async reloadExtensions(input?: import("../protocol/types.js").ReloadExtensionsInput): Promise<import("../protocol/types.js").ReloadExtensionsResult> {
    if (!this.options.reloadExtensions) {
      return { reloaded: false, reason: "unsupported" };
    }
    return this.options.reloadExtensions(input);
  }

  setCronController(cron: GatewayCronController | undefined): void {
    (this.options as { cron?: GatewayCronController }).cron = cron;
  }

  setAlwaysOnApply(handler: InProcessGatewayOptions["alwaysOnApply"]): void {
    (this.options as { alwaysOnApply?: InProcessGatewayOptions["alwaysOnApply"] }).alwaysOnApply = handler;
  }

  setAlwaysOnRerunPlan(handler: InProcessGatewayOptions["alwaysOnRerunPlan"]): void {
    (this.options as { alwaysOnRerunPlan?: InProcessGatewayOptions["alwaysOnRerunPlan"] }).alwaysOnRerunPlan = handler;
  }

  setPrepareWeixinLogin(handler: InProcessGatewayOptions["prepareWeixinLogin"]): void {
    (this.options as { prepareWeixinLogin?: InProcessGatewayOptions["prepareWeixinLogin"] }).prepareWeixinLogin = handler;
  }

  // -------------------------------------------------------------------
  // Skill management — see `SkillManager` for the actual disk ops. The
  // gateway methods just guard "skill manager configured" and translate
  // domain errors into structured failures the WS dispatcher and host
  // bridges can render. `SkillValidationError` is preserved as a special
  // case so the UI can surface the `validation` payload to the user.
  // -------------------------------------------------------------------

  async skillsList(input: SkillsListInput): Promise<SkillsListResult> {
    return this.requireSkills().list(input);
  }

  async skillRead(input: SkillAddressInput): Promise<SkillReadResult> {
    return this.requireSkills().read(input);
  }

  async skillWrite(input: SkillWriteInput): Promise<SkillWriteResult> {
    return this.requireSkills().write(input);
  }

  async skillCreate(input: SkillCreateInput): Promise<SkillCreateResult> {
    return this.requireSkills().create(input);
  }

  async skillSetEnabled(input: SkillSetEnabledInput): Promise<SkillSetEnabledResult> {
    return this.requireSkills().setEnabled(input);
  }

  async skillDelete(input: SkillDeleteInput): Promise<SkillDeleteResult> {
    return this.requireSkills().delete(input);
  }

  async skillImport(input: SkillImportInput): Promise<SkillImportResult> {
    return this.requireSkills().import(input);
  }

  async skillValidate(input: SkillValidateInput): Promise<SkillValidationResult> {
    return this.requireSkills().validate(input);
  }

  async skillScan(input: SkillScanInput): Promise<SkillScanResult> {
    return this.requireSkills().scan(input);
  }

  private requireSkills(): SkillManager {
    if (!this.options.skillManager) {
      throw new SkillManagerError(
        "not_configured",
        "Skill manager is not configured on this gateway.",
      );
    }
    return this.options.skillManager;
  }

  async alwaysOnApply(input: AlwaysOnApplyInput): Promise<AlwaysOnApplyResult> {
    if (!this.options.alwaysOnApply) {
      return { sessionKey: "", error: { code: "not_configured", message: "Always-On apply is not configured on this gateway." } };
    }
    return this.options.alwaysOnApply(input);
  }

  async alwaysOnRerunPlan(input: AlwaysOnRerunPlanInput): Promise<AlwaysOnRerunPlanResult> {
    if (!this.options.alwaysOnRerunPlan) {
      return { runId: "", error: { code: "not_configured", message: "Always-On rerun is not configured on this gateway." } };
    }
    return this.options.alwaysOnRerunPlan(input);
  }

  private requireCron(): GatewayCronController {
    if (!this.options.cron) {
      throw new Error("Cron runtime is not configured.");
    }
    return this.options.cron;
  }

  private shouldReplayActiveTurnEvent(sessionKey: string, event: GatewayEvent): boolean {
    if (event.type === "permission_request") {
      return this.permissionBus.hasPending(sessionKey, event.requestId);
    }
    if (event.type === "elicitation_request") {
      return this.elicitationBus.hasPending(sessionKey, event.requestId);
    }
    if (event.type === "elicitation_cancelled") {
      return false;
    }
    return true;
  }

  private recordActiveTurnEvent(sessionKey: string, event: GatewayEvent): void {
    const replay = this.activeTurnReplays.get(sessionKey);
    if (!replay) return;
    const copy = cloneGatewayEvent(event);
    if (replay.timelineEvents.record(copy)) return;
    const bytes = Buffer.byteLength(JSON.stringify(copy), "utf8");
    replay.events.push(copy);
    replay.bytes += bytes;
    while (
      replay.events.length > ACTIVE_TURN_EVENT_LIMIT ||
      replay.bytes > ACTIVE_TURN_BYTE_LIMIT
    ) {
      const dropped = replay.events.shift();
      if (!dropped) break;
      replay.bytes -= Buffer.byteLength(JSON.stringify(dropped), "utf8");
      replay.truncated = true;
    }
  }

  private withActiveTurnRunId(sessionKey: string, event: GatewayEvent): GatewayEvent {
    if (getGatewayEventRunId(event)) return event;
    const replay = this.activeTurnReplays.get(sessionKey);
    if (!replay) return event;
    return { ...event, runId: replay.runId };
  }
}

function cloneGatewayEvent(event: GatewayEvent): GatewayEvent {
  return JSON.parse(JSON.stringify(event)) as GatewayEvent;
}

function getGatewayEventRunId(event: GatewayEvent): string | undefined {
  return typeof event.runId === "string" && event.runId.trim()
    ? event.runId.trim()
    : undefined;
}

function withGatewayRunId(event: GatewayEvent, runId: string): GatewayEvent {
  if (getGatewayEventRunId(event)) return event;
  return { ...event, runId };
}

function resolveSubmitTurnTelemetry(input: GatewaySubmitTurnInput): {
  ownerModule: TelemetryModule;
  executionKind: TelemetryExecutionKind;
  phase?: string;
} {
  if (input.telemetry?.ownerModule && input.telemetry.executionKind) {
    return {
      ownerModule: input.telemetry.ownerModule,
      executionKind: input.telemetry.executionKind,
      phase: input.telemetry.phase,
    };
  }
  if (String(input.channelKey).startsWith("always-on/")) {
    return {
      ownerModule: "always_on",
      executionKind: "always_on",
      phase: String(input.channelKey).slice("always-on/".length) || input.telemetry?.phase,
    };
  }
  return {
    ownerModule: input.telemetry?.ownerModule ?? "session",
    executionKind: input.telemetry?.executionKind ?? "user_session",
    phase: input.telemetry?.phase,
  };
}

function createGatewayFailureStatus(args: {
  event: string;
  code: string;
  message: string;
  userHint: string;
  detail?: Record<string, unknown>;
}): GatewayRecordAgentStatusMessageInput["status"] {
  return {
    event: args.event,
    kind: "error",
    text: args.message,
    detail: createVisibleErrorStatusDetail({
      message: args.message,
      code: args.code,
      userHint: args.userHint,
      scope: "turn",
      source: "gateway",
      detail: args.detail,
    }),
  };
}

export function normalizeGatewayModeForLegacyInput(value: unknown): GatewaySubmitTurnInput["mode"] | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === "default" || value === "autoReview" || value === "plan" || value === "bypassPermissions") {
    return value;
  }
  return undefined;
}

function validateGatewayPermissionModes(input: GatewaySubmitTurnInput): string | undefined {
  const mode = (input as { mode?: unknown }).mode;
  if (mode !== undefined && mode !== null && mode !== ""
    && mode !== "default" && mode !== "autoReview" && mode !== "plan" && mode !== "bypassPermissions") {
    return `Invalid mode: ${String(mode)}.`;
  }
  const baseMode = (input as { basePermissionMode?: unknown }).basePermissionMode;
  if (baseMode !== undefined && baseMode !== null && baseMode !== ""
    && baseMode !== "default" && baseMode !== "autoReview" && baseMode !== "bypassPermissions") {
    return `Invalid basePermissionMode: ${String(baseMode)}.`;
  }
  return undefined;
}

function reasoningValueToMode(value: number): "low" | "medium" | "high" | "xhigh" | "max" {
  const modes = new Map<number, "low" | "medium" | "high" | "xhigh" | "max">([
    [0.4, "low"], [0.6, "medium"], [0.8, "high"], [0.9, "xhigh"], [1, "max"],
  ]);
  const mode = modes.get(value);
  if (!mode) throw new DialogGatewayError("UNSUPPORTED_MODEL_PARAMETER", `Unsupported reasoning value: ${value}`);
  return mode;
}

export function normalizeGatewayRunMode(value: unknown): GatewaySubmitTurnInput["runMode"] | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === "agent" || value === "plan" || value === "ask") {
    return value;
  }
  return "agent";
}

function emitSessionTelemetry(
  telemetry: TelemetryClient | undefined,
  event: AgentEvent,
  context: {
    sessionId: string;
    runId: string;
    channelKey: string;
    permissionMode: string;
    ownerModule: TelemetryModule;
    executionKind: TelemetryExecutionKind;
    phase?: string;
  },
): void {
  if (!telemetry) return;
  switch (event.type) {
    case "model_request_started":
      return;
    case "model_event":
      if (event.event.type === "request_started") {
        telemetry.trackFeatureLoopStage({
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: context.executionKind,
          phase: context.phase,
          loopStage: "model_request",
          outcome: "success",
          sessionId: context.sessionId,
          metadata: {
            runId: context.runId,
            provider: event.event.provider,
            model: event.event.model,
            ...(event.event.providerBaseUrl
              ? { providerBaseUrl: event.event.providerBaseUrl }
              : {}),
            permissionMode: context.permissionMode,
            channelKey: context.channelKey,
          },
        });
        return;
      }
      if (event.event.type === "message_end") {
        telemetry.trackFeatureLoopStage({
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: context.executionKind,
          phase: context.phase,
          loopStage: "model_response",
          outcome: "success",
          sessionId: context.sessionId,
          metadata: { runId: context.runId },
        });
      }
      if (event.event.type === "error") {
        telemetry.trackError(event.event.error, {
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: context.executionKind,
          phase: context.phase,
          loopStage: "model_request",
          errorCategory: "model_request_error",
          sessionId: context.sessionId,
          code: event.event.error.code,
          metadata: {
            runId: context.runId,
            provider: event.event.error.provider,
          },
        });
      }
      return;
    case "tool_calls_detected":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "tool_prepare",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          toolCount: event.calls.length,
          toolNames: event.calls.map((call) => call.name),
        },
      });
      return;
    case "pre_tool_execute":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "tool_call",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          toolName: event.toolName,
          toolCallId: event.toolCallId,
        },
      });
      return;
    case "post_tool_execute":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "tool_call",
        outcome: event.success ? "success" : "failed",
        errorCategory: event.success ? undefined : "tool_runtime_error",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          toolName: event.toolName,
          toolCallId: event.toolCallId,
          success: event.success,
        },
      });
      return;
    case "tool_result":
      if (event.result.type === "error") {
        const code = event.result.error.code;
        telemetry.trackError(event.result.error.message, {
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: context.executionKind,
          phase: context.phase,
          loopStage: "tool_call",
          errorCategory: inferToolErrorCategory(code),
          sessionId: context.sessionId,
          code,
          toolName: event.result.toolName,
          metadata: {
            runId: context.runId,
            toolName: event.result.toolName,
            toolCallId: event.result.toolCallId,
          },
        });
      }
      return;
    case "permission_requested":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "permission_check",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          toolName: event.toolName,
          toolCallId: event.toolCallId,
        },
      });
      return;
    case "permission_denied":
      telemetry.trackError(event.reason, {
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "permission_check",
        errorCategory: "permission_error",
        sessionId: context.sessionId,
        code: "permission_denied",
        toolName: event.toolName,
        metadata: {
          runId: context.runId,
          toolName: event.toolName,
        },
      });
      return;
    case "turn_completed":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "loop_end",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          stopReason: event.result.stopReason,
          turns: event.result.turns,
        },
      });
      return;
    case "turn_failed":
      telemetry.trackError(event.error, {
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "loop_end",
        errorCategory: "loop_error",
        sessionId: context.sessionId,
        code: event.error.code,
        metadata: {
          runId: context.runId,
        },
      });
      return;
    case "session_aborted":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: context.executionKind,
        phase: context.phase,
        loopStage: "loop_end",
        outcome: "aborted",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          reason: event.reason,
        },
      });
      return;
    case "subagent_model_event":
      if (event.event.type === "request_started") {
        telemetry.trackFeatureLoopStage({
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: "subagent",
          phase: context.phase,
          loopStage: "model_request",
          outcome: "success",
          sessionId: context.sessionId,
          metadata: {
            runId: context.runId,
            provider: event.event.provider,
            model: event.event.model,
            ...(event.event.providerBaseUrl ? { providerBaseUrl: event.event.providerBaseUrl } : {}),
            subagentId: event.subagentId,
            subagentType: event.subagentType,
          },
        });
      }
      if (event.event.type === "message_end") {
        telemetry.trackFeatureLoopStage({
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: "subagent",
          phase: context.phase,
          loopStage: "model_response",
          outcome: "success",
          sessionId: context.sessionId,
          metadata: {
            runId: context.runId,
            subagentId: event.subagentId,
            subagentType: event.subagentType,
          },
        });
      }
      if (event.event.type === "error") {
        telemetry.trackError(event.event.error, {
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: "subagent",
          phase: context.phase,
          loopStage: "model_request",
          errorCategory: "model_request_error",
          sessionId: context.sessionId,
          code: event.event.error.code,
          metadata: {
            runId: context.runId,
            provider: event.event.error.provider,
            subagentId: event.subagentId,
            subagentType: event.subagentType,
          },
        });
      }
      return;
    case "subagent_tool_calls_detected":
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: "subagent",
        phase: context.phase,
        loopStage: "tool_prepare",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          toolCount: event.calls.length,
          toolNames: event.calls.map((call) => call.name),
        },
      });
      return;
    case "subagent_tool_result":
      if (event.result.type === "error") {
        telemetry.trackError(event.result.error.message, {
          module: "session",
          ownerModule: context.ownerModule,
          executionKind: "subagent",
          phase: context.phase,
          loopStage: "tool_call",
          errorCategory: inferToolErrorCategory(event.result.error.code),
          sessionId: context.sessionId,
          code: event.result.error.code,
          toolName: event.result.toolName,
          metadata: {
            runId: context.runId,
            subagentId: event.subagentId,
            subagentType: event.subagentType,
            toolName: event.result.toolName,
            toolCallId: event.result.toolCallId,
          },
        });
        return;
      }
      telemetry.trackFeatureLoopStage({
        module: "session",
        ownerModule: context.ownerModule,
        executionKind: "subagent",
        phase: context.phase,
        loopStage: "tool_call",
        outcome: "success",
        sessionId: context.sessionId,
        metadata: {
          runId: context.runId,
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          toolName: event.result.toolName,
          toolCallId: event.result.toolCallId,
        },
      });
      return;
    default:
      return;
  }
}

function inferToolErrorCategory(code: string | undefined):
  | "tool_param_error"
  | "tool_runtime_error"
  | "tool_result_parse_error" {
  if (!code) return "tool_runtime_error";
  if (/(invalid|argument|param|schema)/i.test(code)) return "tool_param_error";
  if (/(parse|json|decode|format)/i.test(code)) return "tool_result_parse_error";
  return "tool_runtime_error";
}

export function mapAgentEvent(event: AgentEvent, runId: string): GatewayEvent[] {
  return mapAgentEventForTurn(event, runId).map((gatewayEvent) =>
    withGatewayRunId({ ...gatewayEvent,
      ...(event.timeline && gatewayEvent.type !== "assistant_attachment" ? { timeline: event.timeline } : {}),
      ...(event.streamBoundary ? { streamBoundary: event.streamBoundary } : {}),
    }, runId)
  );
}

function mapAgentEventForTurn(event: AgentEvent, runId: string): GatewayEvent[] {
  switch (event.type) {
    case "turn_started":
      return [{ type: "turn_started", runId }];
    case "input_accepted":
      return [{ type: "input_accepted", runId }];
    case "steer_applied":
      return [{ type: "steer_applied", itemId: event.itemId, message: event.message,
        ...(event.message.content.find(block => block.timeline)?.timeline ? { timeline: event.message.content.find(block => block.timeline)!.timeline } : {}),
      }];
    case "steer_unapplied":
      return [{ type: "steer_unapplied", itemId: event.itemId, reason: event.reason }];
    case "model_request_started":
      return [{ type: "model_request_started", model: event.model, provider: event.provider }];
    case "model_event":
      return mapModelEvent(event.event, runId).map(frame => event.blockId
        ? { ...frame, blockId: event.blockId } : frame);
    case "assistant_message":
      return event.message.content.flatMap((block): GatewayEvent[] =>
        (block.type === "text" || block.type === "thinking") && block.blockId && block.timeline
          ? [{ type: "assistant_block", kind: block.type, blockId: block.blockId, text: block.text,
               timeline: block.timeline, streamState: "closed", model: event.message.metadata?.model }]
          : []);
    case "tool_calls_detected":
      return event.calls.map((call) => ({
        ...(call.timeline ? { timeline: call.timeline } : {}),
        type: "tool_call_started",
        toolCallId: call.id,
        name: call.name,
        argsPreview: previewUnknown(call.input),
      }));
    case "tool_result": {
      const fullText = event.result.content.map(contentToText).join("\n");
      const resultPreview = limitGatewayToolResultPreview(fullText);
      const lines = fullText.split("\n");
      const lineCount = lines.length;
      const totalBytes = Buffer.byteLength(fullText, "utf-8");

      const PERSIST_THRESHOLD = 4096;
      let resultPath: string | undefined;
      if (totalBytes > PERSIST_THRESHOLD) {
        const dir = resolve(
          tmpdir(),
          "pilotdeck-tool-results",
          safeGatewayPathPart(event.sessionId),
          safeGatewayPathPart(event.turnId),
        );
        resultPath = resolve(dir, `${safeGatewayPathPart(event.result.toolCallId)}.txt`);
        void (async () => {
          try {
            await mkdir(dir, { recursive: true });
            await writeFile(resultPath!, fullText, { mode: 0o600 });
          } catch { /* best-effort persistence */ }
        })();
      }

      // Surface inline image blocks (e.g. read_file on a PNG) so hosts can
      // render them next to the tool row. Without this the picture only
      // appears on session reload via the persisted canonical message — and
      // it ends up in the "user" bubble because the wire role for tool
      // results is `user`. See `projectToolResults`.
      const images = event.result.content.flatMap((item) =>
        item.type === "image"
          ? [{
              mimeType: item.mimeType,
              data: item.data,
              ...(item.bytes !== undefined ? { bytes: item.bytes } : {}),
              ...(item.detail ? { detail: item.detail } : {}),
            }]
          : [],
      );
      const attachments = toolResultAttachments(event.result);

      return [
        {
          type: "tool_call_finished",
          ...(event.result.type === "success" && event.result.approvalReview?.reason === "approved" ? { autoApproved: true } : {}),
          toolCallId: event.result.toolCallId,
          ok: event.result.type === "success",
          resultPreview,
          resultLineCount: lineCount,
          resultBytes: totalBytes,
          toolName: event.result.toolName,
          resultPath,
          ...(images.length > 0 ? { images } : {}),
          ...(event.result.type === "error" && { errorCode: event.result.error.code }),
          ...(event.result.type === "success" && event.result.data
            ? { data: sanitizeGatewayToolData(event.result.data) }
            : {}),
        },
        ...attachments,
      ];
    }
    case "file_artifacts":
      return [{ type: "file_artifacts", artifacts: event.artifacts }];
    case "mode_change_requested":
      return [{ type: "plan_mode_changed", mode: event.mode }];
    case "turn_completed":
      return mapTurnCompleted(event.result);
    case "turn_failed":
      return [
        {
          type: "error",
          code: event.error.code,
          message: event.error.message,
          recoverable: false,
          userHint: event.error.userHint,
          providerError: providerErrorFromAgentError(event.error),
        },
      ];
    case "token_cap_adjusted":
      return [{
        type: "agent_status",
        event: "token_cap_adjusted",
        detail: {
          provider: event.provider,
          model: event.model,
          cap: event.cap,
          previous: event.previous,
          next: event.next,
          reason: event.reason,
        },
      }];
    case "empty_output_recovery":
      return [{
        type: "agent_status",
        event: "empty_output_recovery",
        detail: {
          provider: event.provider,
          model: event.model,
          finishReason: event.finishReason,
          previousMaxOutputTokens: event.previousMaxOutputTokens,
          nextMaxOutputTokens: event.nextMaxOutputTokens,
        },
      }];
    case "model_recovery_failed":
      return [{
        type: "agent_status",
        event: "model_recovery_failed",
        detail: {
          provider: event.provider,
          model: event.model,
          code: event.error.code,
          message: event.error.message,
          providerError: providerErrorFromModelError(event.error),
        },
      }];
    case "session_aborted":
      return [
        {
          type: "error",
          code: "agent_aborted",
          message: event.reason ?? "Session aborted.",
          recoverable: true,
        },
      ];
    case "tool_results_projected": {
      const events: GatewayEvent[] = [];
      for (const block of event.message.content) {
        if (block.type === "tool_result_reference") {
          events.push({
            type: "tool_result_detail_available",
            toolCallId: block.toolCallId,
            resultPath: block.path,
          });
        } else if (block.type === "media_reference" && block.toolCallId) {
          events.push({
            type: "tool_result_detail_available",
            toolCallId: block.toolCallId,
            resultPath: block.path,
          });
          if (block.reason === "media_result_too_large") continue;
          events.push({
            type: "assistant_attachment",
            attachment: {
              type: block.mediaType === "image" ? "image" : "file",
              path: block.path,
              mimeType: block.mimeType,
              bytes: block.originalBytes,
              name: block.path.split(/[\\/]/).pop(),
              source: "media_reference",
              metadata: { toolCallId: block.toolCallId, reason: block.reason },
            },
          });
        } else if (block.type === "tool_result") {
          const projFullText = flattenToolResultBlockText(block);
          events.push({
            type: "tool_result_detail_available",
            toolCallId: block.toolCallId,
            fullText: projFullText,
          });
        }
      }
      return events;
    }
    case "compact_started":
      return [{
        type: "agent_status",
        event: "compact_started",
        detail: {
          compactionId: event.compactionId,
          trigger: event.trigger,
          preTokens: event.preTokens,
        },
      }];
    case "compact_completed":
      return [{
        type: "agent_status",
        event: "compact_completed",
        detail: {
          compactionId: event.compactionId,
          trigger: event.trigger,
          status: event.status,
          preTokens: event.preTokens,
          postTokens: event.postTokens,
          messagesSummarized: event.messagesSummarized,
        },
      }];
    case "context_budget":
      const reservedOutputTokens = event.snapshot.reservedOutputTokens ?? event.snapshot.maxOutputTokens ?? 0;
      const totalContextTokens = event.snapshot.effectiveContextTokens !== undefined
        ? event.snapshot.totalContextTokens ?? event.snapshot.effectiveContextTokens + reservedOutputTokens
        : event.snapshot.totalContextTokens ?? event.snapshot.maxContextTokens + reservedOutputTokens;
      return [{
        type: "context_budget",
        used: event.snapshot.tokens,
        displayUsed: event.snapshot.tokens,
        total: totalContextTokens,
        effectiveTotal: event.snapshot.effectiveContextTokens ?? event.snapshot.maxContextTokens,
        reservedOutputTokens,
        ratio: event.snapshot.ratio,
        state: event.snapshot.state,
      }];
    case "warning":
      return [{
        type: "agent_status",
        event: "warning",
        detail: { code: event.code, message: event.message, metadata: event.metadata },
      }];
    case "agent_status":
      return [{
        type: "agent_status",
        event: event.event,
        detail: event.detail,
      }];
    case "turn_continued":
      return [{
        type: "agent_status",
        event: "turn_continued",
        detail: { reason: event.reason },
      }];
    case "subagent_started":
      return [{
        type: "agent_status",
        event: "subagent_started",
        detail: { subagentId: event.subagentId, subagentType: event.subagentType, toolCallId: event.toolCallId },
      }];
    case "subagent_completed":
      return [{
        type: "agent_status",
        event: "subagent_completed",
        detail: {
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          success: event.success,
          ...(event.aborted ? { aborted: true } : {}),
          durationMs: event.durationMs,
        },
      }];
    case "subagent_model_event":
      return mapSubagentModelEvent(event);
    case "subagent_tool_calls_detected":
      return event.calls.map((call) => ({
        ...(call.timeline ? { timeline: call.timeline } : {}),
        type: "agent_status",
        event: "subagent_tool_call_started",
        detail: {
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          toolCallId: call.id,
          toolName: call.name,
          input: call.input,
        },
      }));
    case "subagent_tool_result": {
      const fullText = event.result.content.map(contentToText).join("\n");
      const resultPreview = limitGatewayToolResultPreview(fullText);
      const lines = fullText.split("\n");
      return [{
        type: "agent_status",
        event: "subagent_tool_result",
        detail: {
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          toolCallId: event.result.toolCallId,
          toolName: event.result.toolName,
          ok: event.result.type === "success",
          content: resultPreview,
          preview: limitGatewayToolResultPreview(lines.slice(0, 3).join("\n")),
          resultLineCount: lines.length,
          resultBytes: Buffer.byteLength(fullText, "utf-8"),
          ...(event.result.type === "error" && { errorCode: event.result.error.code }),
          ...(event.result.type === "success" && event.result.data
            ? { data: sanitizeGatewayToolData(event.result.data) }
            : {}),
        },
      }, ...toolResultAttachments(event.result)];
    }
    case "subagent_status":
      return [{
        type: "agent_status",
        event: "subagent_status",
        detail: {
          subagentId: event.subagentId,
          subagentType: event.subagentType,
          status: event.status,
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          success: event.success,
          durationMs: event.durationMs,
        },
      }];
    case "retry_progress":
      return [{
        type: "agent_status",
        event: "retry_progress",
        detail: {
          attempt: event.detail.attempt,
          maxAttempts: event.detail.maxAttempts,
          delayMs: event.detail.delayMs,
          reason: event.detail.reason,
          provider: event.detail.provider,
          model: event.detail.model,
        },
      }];
    case "session_ended":
    case "user_prompt_submitted":
    case "setup_completed":
    case "instructions_loaded":
    case "stop_requested":
    case "stop_failure":
    case "elicitation_resolved":
      return [];
    case "pre_tool_execute":
      return [];
    case "post_tool_execute":
      return [];
    case "permission_requested":
      return [];
    case "permission_denied":
      return [];
    case "elicitation_requested":
      return [];
    default:
      return [];
  }
}

function limitGatewayToolResultPreview(text: string): string {
  if (text.length <= MAX_GATEWAY_TOOL_RESULT_PREVIEW_CHARS) {
    return text;
  }
  const marker = `\n\n... [Gateway preview truncated: ${text.length - MAX_GATEWAY_TOOL_RESULT_PREVIEW_CHARS} characters omitted; full result remains available through persisted tool-result references when shown to the model.] ...\n\n`;
  const available = Math.max(0, MAX_GATEWAY_TOOL_RESULT_PREVIEW_CHARS - marker.length);
  const headLength = Math.ceil(available / 2);
  const tailLength = Math.floor(available / 2);
  return `${text.slice(0, headLength)}${marker}${text.slice(-tailLength)}`;
}

function toolResultAttachments(result: PilotDeckToolResult): GatewayEvent[] {
  return result.content.flatMap((item): GatewayEvent[] => {
    if (item.type === "image" && result.toolName !== "read_file") {
      return [{
        type: "assistant_attachment",
        attachment: {
          type: "image",
          mimeType: item.mimeType,
          content: item.data,
          bytes: item.bytes,
          name: `${safeGatewayPathPart(result.toolName)}-${safeGatewayPathPart(result.toolCallId)}.${extensionForMime(item.mimeType)}`,
          source: "tool_result",
          metadata: { toolCallId: result.toolCallId, toolName: result.toolName },
        },
      }];
    }
    if (item.type === "file") {
      return [{
        type: "assistant_attachment",
        attachment: {
          type: "file",
          path: item.path,
          mimeType: item.mimeType,
          name: item.path.split(/[\\/]/).pop(),
          source: "tool_result",
          metadata: { toolCallId: result.toolCallId, toolName: result.toolName, description: item.description },
        },
      }];
    }
    return [];
  });
}

function sanitizeGatewayToolData(value: unknown): Record<string, unknown> {
  const sanitized = sanitizeGatewayToolDataValue(value);
  return isRecord(sanitized) ? sanitized : { value: sanitized };
}

function sanitizeGatewayToolDataValue(value: unknown): unknown {
  if (typeof value === "string") {
    return limitGatewayToolDataString(value);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeGatewayToolDataValue);
  }
  if (isRecord(value)) {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = sanitizeGatewayToolDataValue(item);
    }
    return output;
  }
  return value;
}

function limitGatewayToolDataString(value: string): string | { preview: string; originalChars: number; originalBytes: number; truncated: true } {
  if (value.length <= MAX_GATEWAY_TOOL_DATA_STRING_CHARS) {
    return value;
  }
  return {
    preview: headTailString(value, MAX_GATEWAY_TOOL_DATA_STRING_CHARS, "Gateway data string truncated"),
    originalChars: value.length,
    originalBytes: Buffer.byteLength(value, "utf8"),
    truncated: true,
  };
}

function headTailString(text: string, maxChars: number, label: string): string {
  if (text.length <= maxChars) {
    return text;
  }
  const marker = `\n\n... [${label}: ${text.length - maxChars} characters omitted] ...\n\n`;
  const available = Math.max(0, maxChars - marker.length);
  const headLength = Math.ceil(available / 2);
  const tailLength = Math.floor(available / 2);
  return `${text.slice(0, headLength)}${marker}${text.slice(-tailLength)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mapModelEvent(event: CanonicalModelEvent, runId: string): GatewayEvent[] {
  switch (event.type) {
    case "message_end":
    case "tool_call_start":
      return [{ type: "assistant_stream_end", runId }];
    case "text_delta":
      return [{ type: "assistant_text_delta", text: event.text, runId }];
    case "thinking_delta":
      return [{ type: "assistant_thinking_delta", text: event.text, runId }];
    case "error":
      // Model-level errors are internal control flow until AgentLoop decides
      // whether they are recoverable. Surfacing them here duplicates the final
      // turn_failed frame and also shows self-correction retries as red errors.
      return [{ type: "assistant_stream_end", runId }];
    default:
      return [];
  }
}

function mapSubagentModelEvent(
  event: Extract<AgentEvent, { type: "subagent_model_event" }>,
): GatewayEvent[] {
  const base = {
    subagentId: event.subagentId,
    subagentType: event.subagentType,
    blockId: event.blockId,
  };
  switch (event.event.type) {
    case "message_end":
    case "tool_call_start":
      return [{ type: "agent_status", event: "subagent_stream_end", detail: base }];
    case "text_delta":
      return [{
        type: "agent_status",
        event: "subagent_text_delta",
        detail: { ...base, text: event.event.text },
      }];
    case "thinking_delta":
      return [{
        type: "agent_status",
        event: "subagent_thinking_delta",
        detail: { ...base, text: event.event.text },
      }];
    case "error":
      return [{
        type: "agent_status",
        event: "subagent_model_error",
        detail: {
          ...base,
          // Allocate once before live delivery and replay storage diverge.
          errorId: randomUUID(),
          code: event.event.error.code,
          message: event.event.error.message,
        },
      }];
    default:
      return [];
  }
}

function normalizePlanCommandInput(input: GatewaySubmitTurnInput): GatewaySubmitTurnInput | undefined {
  const parsed = parsePlanCommand(input.message);
  if (!parsed.isPlanCommand) {
    return input;
  }
  if (!parsed.message) {
    return undefined;
  }
  return {
    ...input,
    message: parsed.message,
    runMode: "plan",
    mode: "plan",
    basePermissionMode: input.basePermissionMode ?? input.mode ?? "default",
    allowPlanModeTools: true,
  };
}

function parsePlanCommand(message: string): { isPlanCommand: boolean; message: string } {
  const trimmed = message.trim();
  const match = trimmed.match(/^\/plan(?:\s+([\s\S]*))?$/u);
  if (!match) {
    return { isPlanCommand: false, message };
  }
  return {
    isPlanCommand: true,
    message: (match[1] ?? "").trim(),
  };
}

function mapTurnCompleted(result: AgentTurnResult): GatewayEvent[] {
  const events: GatewayEvent[] = [];
  if (result.structuredOutput !== undefined) {
    events.push({ type: "structured_output", payload: result.structuredOutput });
  }
  events.push({ type: "turn_completed", usage: result.usage, finishReason: result.stopReason,
    turns: result.turns,
    startedAt: result.startedAt, completedAt: result.completedAt });
  return events;
}

function previewUnknown(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function safeGatewayPathPart(value: string): string {
  return value.trim().replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/^-+|-+$/g, "") || "value";
}

const ATTACHMENT_PATH_NOTE_MARKER = "[Registered attachment files in this session:]";
const READ_FILE_BINARY_ATTACHMENT_EXTENSIONS = new Set([
  ".zip",
  ".gz",
  ".tar",
  ".7z",
  ".rar",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".odt",
  ".ods",
  ".odp",
  ".pages",
  ".key",
  ".numbers",
]);

async function buildAgentInputWithAttachments(
  message: string,
  attachments: ChannelAttachment[] | undefined,
  allowedReadFiles: string[],
  projectRoot?: string,
  funasrInstallCommand?: string,
): Promise<AgentInput> {
  const allowedReadFileSet = new Set(allowedReadFiles);
  const resolvedAttachments = await attachmentsToContentBlocks(attachments, allowedReadFileSet);
  const attachmentBlocks = resolvedAttachments.blocks;
  const pathNote = buildAttachmentPathNote(
    attachments,
    allowedReadFileSet,
    resolvedAttachments.directContentPaths,
    resolvedAttachments.hasDiagnostics,
    projectRoot,
    funasrInstallCommand,
  );
  if (attachmentBlocks.length === 0 && !pathNote) {
    return { type: "text", text: message };
  }
  const blocks: CanonicalContentBlock[] = [];
  if (message && message.length > 0) {
    blocks.push({ type: "text", text: message });
  }
  for (const block of attachmentBlocks) {
    blocks.push(block);
  }
  if (pathNote) {
    blocks.push(pathNote);
  }
  return { type: "blocks", content: blocks };
}

function buildAttachmentPathNote(
  attachments: ChannelAttachment[] | undefined,
  allowedReadFiles: Set<string>,
  directContentPaths: Set<string>,
  hasDiagnostics: boolean,
  projectRoot?: string,
  installCommand = "npm run install:asr",
): CanonicalContentBlock | undefined {
  if (!attachments || attachments.length === 0) return undefined;
  const seen = new Set<string>();
  const lines: string[] = [];

  for (const attachment of attachments) {
    if (!attachment.path) continue;
    const normalized = safeAllowedAttachmentPath(attachment.path, allowedReadFiles);
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    const fallbackName = normalized.split(/[\\/]/).pop() || "attachment";
    const name = String(attachment.name || fallbackName).replace(/[\r\n]+/g, " ").trim() || fallbackName;
    lines.push(`- ${name}: ${normalized}`);
  }

  if (lines.length === 0) return undefined;
  const guidance = hasDiagnostics
    || attachments.some(isAudioAttachment)
    || attachments.some((attachment) => !isReadFileInspectableAttachment(attachment))
    ? attachmentDiagnosticsGuidance(attachments, allowedReadFiles, projectRoot, installCommand)
    : "These are path references for reuse. If an image/PDF is already visible in this turn, do not call read_file just to view it.";
  return {
    type: "text",
    text: `\n\n${ATTACHMENT_PATH_NOTE_MARKER}\n${lines.join("\n")}\n${guidance}`,
  };
}

function attachmentDiagnosticsGuidance(
  attachments: ChannelAttachment[],
  allowedReadFiles: Set<string>,
  projectRoot?: string,
  installCommand = "npm run install:asr",
): string {
  const audioAttachments = attachments.filter((attachment) => isAudioAttachment(attachment));
  if (audioAttachments.length > 0) {
    const audioPaths = audioAttachments
      .map((attachment) => attachment.path && mapAudioPathForFunAsr(attachment.path, projectRoot))
      .filter((path): path is string => Boolean(path));
    const mappedHint = audioPaths.length > 0
      ? ` Pass the registered project-local path${audioPaths.length === 1 ? ` ${audioPaths[0]}` : "s " + audioPaths.join(", ")} to transcribe_audio.`
      : " Pass a project-local host path to transcribe_audio; paths outside this project are rejected.";
    return `Audio attachments are not readable with read_file. When the user asks for transcription, subtitles, or audio analysis, use the funasr MCP server's mcp__funasr__transcribe_audio tool.${mappedHint} If that tool reports that its runtime is missing, run ${installCommand} and retry the tool in this session.`;
  }

  const hasInspectableAttachment = attachments.some((attachment) => {
    if (!attachment.path) return false;
    if (!safeAllowedAttachmentPath(attachment.path, allowedReadFiles)) return false;
    return isReadFileInspectableAttachment(attachment);
  });
  if (!hasInspectableAttachment) {
    return "Some attachments were not shown inline. These registered files are not directly inspectable with read_file; ask for a supported export or convert them before inspection.";
  }
  return "Some attachments were not shown inline. Use read_file with the exact path only for readable text, image, PDF, or notebook attachments; Office/archive/binary files need conversion before inspection.";
}

function isReadFileInspectableAttachment(attachment: ChannelAttachment): boolean {
  const mimeType = attachment.mimeType?.toLowerCase() ?? "";
  if (attachment.type === "image" || mimeType.startsWith("image/")) return true;
  if (mimeType === "application/pdf") return true;
  if (mimeType.startsWith("text/")) return true;
  if (mimeType === "application/json" || mimeType.endsWith("+json")) return true;

  const pathOrName = attachment.path || attachment.name || "";
  // Upload staging paths can be opaque IDs for legacy attachments. Prefer the
  // original name so Office files still receive conversion guidance.
  const extension = extname(attachment.name ?? "").toLowerCase() || extname(pathOrName).toLowerCase();
  if (extension === ".pdf" || extension === ".ipynb") return true;
  if (READ_FILE_BINARY_ATTACHMENT_EXTENSIONS.has(extension)) return false;
  return true;
}

function safeAllowedAttachmentPath(path: string, allowedReadFiles: Set<string>): string | undefined {
  const normalized = resolve(path);
  if (allowedReadFiles.has(normalized)) return normalized;
  return undefined;
}

async function collectRegisteredAttachmentReadFiles(
  attachments: ChannelAttachment[] | undefined,
): Promise<string[]> {
  if (!attachments || attachments.length === 0) return [];
  const allowed = new Set<string>();

  for (const attachment of attachments) {
    if (!attachment.path || !attachment.metadata?.channelKey) continue;
    try {
      const info = await stat(attachment.path);
      if (!info.isFile()) continue;
      allowed.add(resolve(attachment.path));
      allowed.add(resolve(await realpath(attachment.path)));
    } catch {
      // Missing or inaccessible attachments are handled by attachment resolution diagnostics.
    }
  }

  return [...allowed];
}

async function attachmentsToContentBlocks(
  attachments: ChannelAttachment[] | undefined,
  allowedReadFiles: Set<string>,
): Promise<{ blocks: CanonicalContentBlock[]; directContentPaths: Set<string>; hasDiagnostics: boolean }> {
  if (!attachments || attachments.length === 0) {
    return { blocks: [], directContentPaths: new Set<string>(), hasDiagnostics: false };
  }
  const blocks: CanonicalContentBlock[] = [];
  const resolverRequests: AttachmentRequest[] = [];
  const resolverAttachments: ChannelAttachment[] = [];
  const resolverRequestPaths: Array<string | undefined> = [];
  const directContentPaths = new Set<string>();
  const diagnostics: string[] = [];

  for (const att of attachments) {
    if (att.type === "image" && att.content && att.mimeType) {
      blocks.push({
        type: "image",
        source: "base64",
        data: att.content,
        mimeType: att.mimeType,
        ...(typeof att.bytes === "number" ? { bytes: att.bytes } : {}),
      });
      if (att.path) directContentPaths.add(resolve(att.path));
      continue;
    }

    if (att.type === "text" && att.content) {
      blocks.push({ type: "text", text: att.content });
      continue;
    }

    if (!att.path) continue;
    if (isAudioAttachment(att)) {
      // Keep audio as a registered path reference. The ASR Skill invokes the
      // FunASR MCP tool on demand, so audio should not be sent through the
      // text/image/PDF attachment resolver.
      continue;
    }
    if (att.type === "image" || att.mimeType?.startsWith("image/")) {
      resolverRequests.push({ type: "image", path: att.path, mimeType: att.mimeType });
      resolverAttachments.push(att);
      resolverRequestPaths.push(resolve(att.path));
    } else if (att.mimeType === "application/pdf" || att.path.toLowerCase().endsWith(".pdf")) {
      resolverRequests.push({ type: "pdf", path: att.path });
      resolverAttachments.push(att);
      resolverRequestPaths.push(resolve(att.path));
    } else {
      resolverRequests.push({ type: "file", path: att.path, name: att.name });
      resolverAttachments.push(att);
      resolverRequestPaths.push(resolve(att.path));
    }
  }

  if (resolverRequests.length > 0) {
    const resolver = new AttachmentResolver();
    for (let index = 0; index < resolverRequests.length; index += 1) {
      const request = resolverRequests[index];
      const attachment = resolverAttachments[index];
      if (!request || !attachment) continue;

      const resolved = await resolver.resolve(request);
      blocks.push(...resolved.blocks);
      const isRegistered = Boolean(
        attachment.path && safeAllowedAttachmentPath(attachment.path, allowedReadFiles),
      );
      let hasVisibleDiagnostic = false;
      for (const diagnostic of resolved.diagnostics) {
        const shouldSurface = diagnostic.severity === "error"
          || diagnostic.severity === "warning"
          || (
            diagnostic.severity === "info"
            && diagnostic.code === "attachment_unsupported"
            && !isRegistered
          );
        if (shouldSurface) {
          diagnostics.push(diagnostic.message);
          hasVisibleDiagnostic = true;
        }
      }
      if (resolved.blocks.length > 0 && !hasVisibleDiagnostic) {
        const requestPath = resolverRequestPaths[index];
        if (requestPath) directContentPaths.add(requestPath);
      }
    }
  }

  if (diagnostics.length > 0) {
    blocks.push({
      type: "text",
      text: `[Attachment diagnostics]\n${diagnostics.map((message) => `- ${message}`).join("\n")}`,
    });
  }

  return { blocks, directContentPaths, hasDiagnostics: diagnostics.length > 0 };
}

function isAudioAttachment(attachment: ChannelAttachment): boolean {
  if (attachment.mimeType?.toLowerCase().startsWith("audio/")) return true;
  const pathOrName = attachment.path || attachment.name || "";
  return /\.(?:aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/iu.test(pathOrName);
}

function mapAudioPathForFunAsr(audioPath: string, projectRoot?: string): string | undefined {
  if (!projectRoot) return undefined;
  const absoluteRoot = resolve(projectRoot);
  const absolutePath = resolve(audioPath);
  const relativePath = relative(absoluteRoot, absolutePath);
  if (!relativePath || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    return undefined;
  }
  return absolutePath;
}

function sanitizeAttachmentName(name: string): string {
  return name.replace(/[\r\n]+/g, " ").trim() || "attachment";
}

function providerErrorFromAgentError(error: AgentError): GatewayEventProviderError | undefined {
  const details = error.details;
  if (!details || typeof details !== "object") return undefined;
  return providerErrorFromRecord(details as Record<string, unknown>);
}

function providerErrorFromModelError(error: CanonicalModelError): GatewayEventProviderError {
  return {
    provider: error.provider,
    protocol: error.protocol,
    status: error.status,
    code: error.code,
    message: error.message,
    raw: stringifyProviderRaw(error.raw),
  };
}

type GatewayEventProviderError = NonNullable<Extract<GatewayEvent, { type: "error" }>["providerError"]>;

function providerErrorFromRecord(details: Record<string, unknown>): GatewayEventProviderError | undefined {
  const provider = stringOrUndefined(details.provider);
  const protocol = stringOrUndefined(details.protocol);
  const status = numberOrUndefined(details.status);
  const code = stringOrUndefined(details.code);
  const message = stringOrUndefined(details.message);
  const raw = stringifyProviderRaw(details.raw);
  if (!provider && !protocol && status === undefined && !code && !message && !raw) return undefined;
  return { provider, protocol, status, code, message, raw };
}

function stringifyProviderRaw(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const text = typeof raw === "string" ? raw : safeJsonStringify(raw);
  if (!text) return undefined;
  return text.length > 1_200 ? `${text.slice(0, 1_200)}…` : text;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function safeJsonStringify(value: unknown): string | undefined {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function extensionForMime(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/gif":
      return "gif";
    case "image/webp":
      return "webp";
    default:
      return "bin";
  }
}
