import { projectCompletedWrites } from "./projection/projectCompletedWrites.js";
import { startStage } from "../runtime/turnTiming.js";
import { createHash } from "node:crypto";
import { awaitWithAbort } from "../runtime/abort.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../model/index.js";
import { ToolResultBudget } from "./budget/ToolResultBudget.js";
import type { TokenBudgetManager, TokenBudgetSnapshot } from "./budget/TokenBudgetManager.js";
import type { AutoCompactionPolicy } from "./compaction/AutoCompactionPolicy.js";
import {
  type CompactionEngine,
  type CompactionResult,
  buildPostCompactMessages,
  trimEmergencyHistory,
} from "./compaction/CompactionEngine.js";
import { buildCachePlan, stableSerialize } from "./cache/CachePlan.js";
import { isRealUserRequestMessage } from "./compaction/toolPairIntegrity.js";
import type { MicroCompactionEngine } from "./compaction/MicroCompactionEngine.js";
import type { SnipEngine } from "./compaction/SnipEngine.js";
import type { ContextOverflowRecovery } from "./recovery/ContextOverflowRecovery.js";
import { NullExtensionResolver, type ExtensionResolver } from "./extension/ExtensionResolver.js";
import type { InstructionDiscovery, InstructionScope } from "./instructions/InstructionDiscovery.js";
import { MemoryAttachmentBuilder } from "./memory/MemoryAttachmentBuilder.js";
import type { MemoryResolver } from "./memory/MemoryResolver.js";
import { PromptAssembler } from "./prompt/PromptAssembler.js";
import { MessageProjector } from "./projection/MessageProjector.js";
import type {
  ContextCaptureTurnInput,
  ContextDiagnostic,
  ContextPrepareInput,
  ContextPreparation,
  ContextRecoveryDecision,
  ContextRecoveryInput,
  ContextRuntime,
  ContextToolResultInput,
  ContextToolResultResult,
  ModelContext,
} from "./protocol/types.js";

function sameCompactionMessage(left: CanonicalMessage, right: CanonicalMessage): boolean {
  const comparable = (message: CanonicalMessage) => {
    const { compactReplacement: _replacement, compactSnapshotId: _snapshot, ...metadata } = message.metadata ?? {};
    return {
      role: message.role, metadata,
      content: message.content.map(({ timeline: _timeline, ...block }) => block),
    };
  };
  return stableSerialize(comparable(left)) === stableSerialize(comparable(right));
}

export type CompactionTier = "micro" | "snip" | "full" | "emergency";

export type AutoCompactResult =
  | { type: "skipped"; snapshot: TokenBudgetSnapshot }
  | {
      type: "compacted";
      messages: CanonicalMessage[];
      tier: CompactionTier;
      snapshot: TokenBudgetSnapshot;
      result?: CompactionResult;
      /** Set when every emergency tier ran but the request still cannot fit. */
      error?: "context_overflow_after_emergency_compaction" | "context_summary_retries_exhausted";
    };

export type DefaultContextRuntimeOptions = {
  /** Durable host artifacts that can finish after an Agent turn is interrupted. */
  sessionArtifactContext?: (sessionId: string, signal?: AbortSignal) => Promise<string | undefined>;
  extension?: ExtensionResolver;
  promptAssembler?: PromptAssembler;
  messageProjector?: MessageProjector;
  toolResultBudget?: ToolResultBudget;
  memoryResolver?: MemoryResolver;
  /** A2 — token budget manager (provider-aware tokenizer fallback). */
  tokenBudget?: TokenBudgetManager;
  /** A5 — full-conversation compaction engine (summarize via model call). */
  compactionEngine?: CompactionEngine;
  /** A5 — token-budget-driven policy that decides when to summarize. */
  autoCompactionPolicy?: AutoCompactionPolicy;
  /** Tier 1 — truncates old tool_result content (time-based path). */
  microCompaction?: MicroCompactionEngine;
  /** Tier 2 — prunes middle turns, keeping head + tail anchors. */
  snipEngine?: SnipEngine;
  /** Reactive overflow recovery (prompt_too_long → truncate head). */
  overflowRecovery?: ContextOverflowRecovery;
  /** PILOTDECK.md instruction file discovery (multi-scope hierarchy). */
  instructionDiscovery?: InstructionDiscovery;
  /** Project root forwarded to MemoryResolver.retrieve. */
  projectRoot?: string;
  /**
   * Maximum context window size (tokens) for the active model. Used by
   * `tryAutoCompact` to evaluate whether proactive compaction is needed.
   * Falls back to 8192 when unset.
   */
  maxContextTokens?: number;
  /**
   * keepRatio used on the first reactive truncate. Legacy hint is 0.5 — keep
   * the back half of the conversation. Decision §3.2.
   */
  truncateFirstKeepRatio?: number;
  /** Aggressive ratio used after one truncate-and-retry already failed. */
  truncateSecondKeepRatio?: number;
  /** Timeout budget for MemoryResolver.retrieve during prepareForModel. */
  memoryRetrievalTimeoutMs?: number;
  now?: () => Date;
};

const DEFAULT_MAX_CONTEXT_TOKENS = 8192;
const DEFAULT_TRUNCATE_FIRST_RATIO = 0.5;
const DEFAULT_TRUNCATE_SECOND_RATIO = 0.25;
const DEFAULT_MEMORY_RETRIEVAL_TIMEOUT_MS = 3_000;
const POST_COMPACTION_TARGET_RATIO = 0.60;
// Keep the emergency tail at the lower end of the plan's 5%-10% range. This
// matches the previous relaxed compaction behaviour and leaves enough room
// for large, stable system/tool definitions in small model contexts.
const EMERGENCY_KEEP_TAIL_RATIO = 0.05;
const EMERGENCY_SUMMARY_MAX_OUTPUT_TOKENS = 4_096;
const EMERGENCY_TOOL_RESULT_TOKENS = 256;
const EMERGENCY_RECOVERY_RATIO = 0.85;

export class DefaultContextRuntime implements ContextRuntime {
  private readonly ineffectiveCompactions = new Map<string, {
    messages: CanonicalMessage[];
    tokens: number;
    effectiveContextTokens: number;
  }>();
  private readonly sessionArtifactContext?: DefaultContextRuntimeOptions["sessionArtifactContext"];
  private readonly extension: ExtensionResolver;
  private readonly promptAssembler: PromptAssembler;
  private readonly messageProjector: MessageProjector;
  private readonly toolResultBudget?: ToolResultBudget;
  private readonly memoryResolver?: MemoryResolver;
  private readonly memoryAttachmentBuilder?: MemoryAttachmentBuilder;
  readonly tokenBudget?: TokenBudgetManager;
  readonly compactionEngine?: CompactionEngine;
  readonly autoCompactionPolicy?: AutoCompactionPolicy;
  private readonly cachePlanState = new Map<string, { fingerprint: string; generation: number }>();
  private readonly cacheResetSessions = new Set<string>();
  private readonly promptTimeState = new Map<string, {
    timestamp: number;
    messages: string[];
    dateUpdates: Array<{ index: number; date: string; message: CanonicalMessage }>;
  }>();
  private readonly microCompaction?: MicroCompactionEngine;
  private readonly snipEngine?: SnipEngine;
  private readonly overflowRecovery?: ContextOverflowRecovery;
  private readonly instructionDiscovery?: InstructionDiscovery;
  private readonly projectRoot?: string;
  private readonly maxContextTokens: number;
  private readonly truncateFirstKeepRatio: number;
  private readonly truncateSecondKeepRatio: number;
  private readonly memoryRetrievalTimeoutMs: number;
  private readonly now: () => Date;

  constructor(options: DefaultContextRuntimeOptions = {}) {
    this.sessionArtifactContext = options.sessionArtifactContext;
    this.extension = options.extension ?? new NullExtensionResolver();
    this.promptAssembler = options.promptAssembler ?? new PromptAssembler(this.extension);
    this.messageProjector = options.messageProjector ?? new MessageProjector();
    this.toolResultBudget = options.toolResultBudget;
    this.memoryResolver = options.memoryResolver;
    this.memoryAttachmentBuilder = options.memoryResolver
      ? new MemoryAttachmentBuilder(options.memoryResolver)
      : undefined;
    this.tokenBudget = options.tokenBudget;
    this.compactionEngine = options.compactionEngine;
    this.autoCompactionPolicy = options.autoCompactionPolicy;
    this.microCompaction = options.microCompaction;
    this.snipEngine = options.snipEngine;
    this.overflowRecovery = options.overflowRecovery;
    this.instructionDiscovery = options.instructionDiscovery;
    this.projectRoot = options.projectRoot;
    this.maxContextTokens = options.maxContextTokens ?? DEFAULT_MAX_CONTEXT_TOKENS;
    this.truncateFirstKeepRatio = options.truncateFirstKeepRatio ?? DEFAULT_TRUNCATE_FIRST_RATIO;
    this.truncateSecondKeepRatio = options.truncateSecondKeepRatio ?? DEFAULT_TRUNCATE_SECOND_RATIO;
    this.memoryRetrievalTimeoutMs = options.memoryRetrievalTimeoutMs ?? DEFAULT_MEMORY_RETRIEVAL_TIMEOUT_MS;
    this.now = options.now ?? (() => new Date());
  }

  async prepareForModel(input: ContextPrepareInput): Promise<ModelContext> {
    const preparation = await this.prepareContextAttempt(input);
    const context = preparation.project(input);
    if (!input.previewOnly) preparation.commit(context);
    return context;
  }

  get prepareForModelAttempt(): ((input: ContextPrepareInput) => Promise<ContextPreparation>) | undefined {
    // A legacy subclass may customize prepareForModel. Do not bypass that
    // override merely because it inherits this runtime's optional fast path.
    return this.prepareForModel === DefaultContextRuntime.prototype.prepareForModel ? this.prepareContextAttempt : undefined;
  }

  private async prepareContextAttempt(input: ContextPrepareInput): Promise<ContextPreparation> {
    input.abortSignal?.throwIfAborted();
    const diagnostics: ContextDiagnostic[] = [];

    const projection = this.messageProjector.project({
      messages: input.messages,
    });

    for (const warning of projection.warnings) {
      diagnostics.push({
        code: warning.code,
        severity: "warning",
        message: warning.message,
      });
    }

    // Track the unchanged prefix so pruning only relocates date notices after
    // the first changed message, without retaining another copy of large media.
    const messageFingerprints = projection.messages.map((message) => createHash("sha256")
      .update(stableSerialize({ role: message.role, content: message.content }))
      .digest("hex"));
    const previousTime = this.promptTimeState.get(input.sessionId);
    let unchangedPrefixLength = 0;
    while (previousTime && unchangedPrefixLength < messageFingerprints.length
      && messageFingerprints[unchangedPrefixLength] === previousTime.messages[unchangedPrefixLength]) {
      unchangedPrefixLength += 1;
    }
    // Only a new full-compaction checkpoint refreshes the system date. Cache
    // resets also cover micro-pruning and must not invalidate the system prefix.
    // Inspect the checkpoint to cover manual compaction performed by callers.
    const boundary = projection.messages[0];
    const summary = projection.messages[1];
    const newCheckpoint = previousTime !== undefined
      && boundary?.role === "user"
      && boundary.content.some((block) => block.type === "text" && block.text.startsWith("<compact-boundary"))
      && summary?.role === "assistant"
      && summary.content.some((block) => block.type === "text" && block.text.startsWith("[CONTEXT COMPACTION - REFERENCE ONLY]"))
      && unchangedPrefixLength < 2;
    const refreshTime = !input.previewOnly && newCheckpoint;
    const currentTime = this.now();
    const currentDate = currentTime.toISOString().slice(0, 10);
    const promptTimestamp = !previousTime || refreshTime ? currentTime.getTime() : previousTime.timestamp;
    // Keep each rollover at its original position so later requests extend the
    // same cache prefix. These request-only messages share the prompt anchor's
    // lifetime. Keep notices inside the unchanged prefix; replace affected
    // notices with the current date at the new tail. This avoids stale indexes
    // after pruning and never changes a prefix that pruning itself preserved.
    const dateUpdates = refreshTime ? [] : (previousTime?.dateUpdates ?? [])
      .filter((update) => update.index <= unchangedPrefixLength);
    const lastDate = dateUpdates.at(-1)?.date ?? new Date(promptTimestamp).toISOString().slice(0, 10);
    if (currentDate !== lastDate) {
      dateUpdates.push({
        index: projection.messages.length,
        date: currentDate,
        message: {
          role: "user",
          content: [{ type: "text", text:
            `<date-update>\ncurrent_date: ${currentDate} (UTC)\n` +
            "The date has changed. Use this date for today and relative dates, " +
            "superseding earlier environment dates.\n</date-update>",
          }],
          metadata: { synthetic: true, purpose: "date_update" },
        },
      });
    }
    const requestMessages: CanonicalMessage[] = [];
    let messageIndex = 0;
    for (const update of dateUpdates) {
      requestMessages.push(...projection.messages.slice(messageIndex, update.index), update.message);
      messageIndex = update.index;
    }
    requestMessages.push(...projection.messages.slice(messageIndex));
    const artifacts = await awaitWithAbort(input.abortSignal,
      async () => this.sessionArtifactContext?.(input.sessionId, input.abortSignal));
    input.abortSignal?.throwIfAborted();
    if (artifacts) requestMessages.push({ role: "user", content: [{ type: "text", text: artifacts }],
      metadata: { synthetic: true, purpose: "session_artifact_status" } });
    const endPrompt = startStage("promptMs");
    const projectPrompt = this.promptAssembler.prepare({
      cwd: input.cwd,
      transcriptPath: input.transcriptPath,
      hasCompactedHistory: boundary?.role === "user"
        && boundary.content.some((block) => block.type === "text" && block.text.startsWith("<compact-boundary")),
      provider: input.provider,
      model: input.model,
      permissionMode: input.permissionMode,
      runMode: input.runMode,
      additionalWorkingDirectories: input.additionalWorkingDirectories,
      tools: input.tools,
      customSystemPrompt: input.customSystemPrompt,
      appendSystemPrompt: input.appendSystemPrompt,
      pythonRuntime: input.pythonRuntime,
      now: () => new Date(promptTimestamp),
    });
    endPrompt();

    const instructionParts: string[] = [];
    if (this.memoryAttachmentBuilder) {
      const endMemoryWait = startStage("memoryWaitMs");
      const memory = await awaitWithAbort(input.abortSignal, () => this.memoryAttachmentBuilder!.build({
        query: extractRecentUserText(projection.messages) ?? "",
        sessionId: input.sessionId,
        projectRoot: this.projectRoot ?? input.cwd,
        recentMessages: projection.messages,
        signal: input.abortSignal,
        timeoutMs: this.memoryRetrievalTimeoutMs,
      }));
      endMemoryWait();
      // Retrieval varies with the live task. Keep it after history so stable
      // instructions and prior messages remain eligible for prefix reuse.
      requestMessages.push(...memory.attachments);
      for (const diagnostic of memory.diagnostics) {
        diagnostics.push({
          code: diagnostic.code,
          severity: diagnostic.severity,
          message: diagnostic.message,
        });
      }
      input.abortSignal?.throwIfAborted();
    }

    if (this.instructionDiscovery) {
      const endInstructions = startStage("instructionMs");
      try {
        const layers = await awaitWithAbort(input.abortSignal, () =>
          this.instructionDiscovery!.discover(input.abortSignal, warning => diagnostics.push(warning)));
        if (layers.length > 0) {
          const blocks = layers.map(l => {
            const desc = instructionScopeDescription(l.scope);
            return `Contents of ${l.path}${desc}:\n\n${l.content}`;
          });
          instructionParts.push(
            `<project-instructions>\nProject instructions are shown below. Adhere to these instructions. ` +
            `IMPORTANT: These instructions OVERRIDE any default behavior.\n\n` +
            `${blocks.join("\n\n")}\n</project-instructions>`,
          );
        }
      } catch {
        input.abortSignal?.throwIfAborted();
        diagnostics.push({
          code: "instruction_discovery_failed",
          severity: "warning",
          message: "Failed to discover PILOTDECK.md instruction files.",
        });
      } finally { endInstructions(); }
    }

    input.abortSignal?.throwIfAborted();
    const committed = new WeakMap<ModelContext, string | undefined>();
    return {
      project: target => {
        input.abortSignal?.throwIfAborted();
        const parts = [...projectPrompt(target).parts, ...instructionParts];
        const joined = parts.join("\n\n");
        const cachePlan = buildCachePlan({ ...target, systemPrompt: joined, tools: input.tools,
          messages: requestMessages, enabled: target.protocol === "anthropic" && target.supportsPromptCache === true,
        }, this.cachePlanState.get(input.sessionId)?.generation ?? 0);
        return { messages: requestMessages, systemPrompt: joined, systemPromptParts: parts, tools: input.tools,
          diagnostics, boundaries: [], metadata: { droppedCount: projection.droppedCount, toolCount: input.tools.length },
          cacheBreakpoints: cachePlan?.messages, cachePlan };
      },
      commit: context => {
        input.abortSignal?.throwIfAborted();
        if (committed.has(context) && committed.get(context) === context.cachePlan?.fingerprint) return;
        committed.set(context, context.cachePlan?.fingerprint);
        const generation = this.nextCachePlanGeneration(input.sessionId, context.cachePlan?.fingerprint,
          this.cacheResetSessions.delete(input.sessionId));
        if (context.cachePlan) context.cachePlan.generation = generation;
        this.promptTimeState.set(input.sessionId, { timestamp: promptTimestamp, messages: messageFingerprints, dateUpdates });
      },
    };
  }

  private nextCachePlanGeneration(sessionId: string, fingerprint: string | undefined, forceReset = false): number {
    const previous = this.cachePlanState.get(sessionId);
    if (!fingerprint) return previous?.generation ?? 0;
    if (forceReset || fingerprint !== previous?.fingerprint) {
      const generation = (previous?.generation ?? 0) + 1;
      this.cachePlanState.set(sessionId, { fingerprint, generation });
      return generation;
    }
    return previous.generation;
  }

  private markCachePlanReset(sessionId: string): void {
    if (sessionId) this.cacheResetSessions.add(sessionId);
  }

  async applyToolResults(input: ContextToolResultInput): Promise<ContextToolResultResult> {
    const diagnostics: ContextDiagnostic[] = [];
    let appended: CanonicalMessage = input.toolResultMessage;
    let supplementalMessages = input.supplementalMessages ?? [];
    if (this.toolResultBudget) {
      try {
        appended = await this.toolResultBudget.applyToMessage(input.toolResultMessage, { turnId: input.turnId });
        supplementalMessages = await Promise.all(
          supplementalMessages.map(async ({ toolCallId, message }) => ({
            toolCallId,
            message: await this.toolResultBudget!.applyToSupplementalMessage(
              message,
              toolCallId,
              { turnId: input.turnId },
            ),
          })),
        );
      } catch (error) {
        diagnostics.push({
          code: "tool_result_persistence_failed",
          severity: "error",
          message: `Failed to persist large tool result: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }
    const appendedMessages = [appended, ...supplementalMessages.map(({ message }) => message)];
    return { messages: [...input.messages, ...appendedMessages], appendedMessages, diagnostics };
  }

  async captureTurn(input: ContextCaptureTurnInput): Promise<void> {
    if (!this.memoryResolver) return;
    if (isAlwaysOnSession(input.sessionId)) return;
    try {
      await this.memoryResolver.captureTurn({
        sessionId: input.sessionId,
        projectRoot: this.projectRoot ?? "",
        messages: input.messages.filter((message) => !message.metadata?.forkCarryover),
        errored: input.errored,
      });
    } catch {
      // Memory capture must never break the agent turn — provider already
      // swallows in EdgeClawMemoryProvider, this catch is belt-and-suspenders.
    }
  }

  async tryAutoCompact(input: {
    transcriptPath?: string;
    sessionId?: string;
    turnId?: string;
    messages: CanonicalMessage[];
    abortSignal?: AbortSignal;
    maxContextTokens?: number;
    reservedOutputTokens?: number;
    allowFallbackOnFailure?: boolean;
    budgetEvaluator?: (messages: CanonicalMessage[]) => Promise<TokenBudgetSnapshot>;
    prepareSummaryRequest?: (messages: CanonicalMessage[]) => Promise<CanonicalModelRequest>;
    force?: boolean;
    manual?: boolean;
    maxMessages?: number;
  }): Promise<AutoCompactResult> {
    const sessionId = input.sessionId ?? "";
    const turnId = input.turnId ?? "";
    const log = (stage: string, details: Record<string, unknown> = {}) => {
      logAutoCompactEvent(stage, { sessionId, turnId }, details);
    };
    const effectiveMaxContextTokens = input.maxContextTokens ?? this.maxContextTokens;
    if (!this.autoCompactionPolicy || !this.tokenBudget) {
      log("disabled", {
        hasAutoCompactionPolicy: Boolean(this.autoCompactionPolicy),
        hasTokenBudget: Boolean(this.tokenBudget),
        maxContextTokens: effectiveMaxContextTokens,
      });
      return {
        type: "skipped",
        snapshot: {
          tokens: 0,
          maxContextTokens: effectiveMaxContextTokens,
          warningRatio: 0,
          blockingRatio: 0,
          state: "ok",
          ratio: 0,
        },
      };
    }
    const messages = input.messages;
    const force = input.manual || input.force;
    const budgetOptions = { reservedOutputTokens: input.reservedOutputTokens };
    const evaluateBudget = (candidate: CanonicalMessage[]) =>
      input.budgetEvaluator
        ? input.budgetEvaluator(candidate)
        : Promise.resolve(this.tokenBudget!.evaluate(projectCompletedWrites(candidate), effectiveMaxContextTokens, {
            ...budgetOptions,
          }));
    const initialSnapshot = await evaluateBudget(messages);
    const currentSnapshot = initialSnapshot;
    const decision = this.autoCompactionPolicy.evaluateSnapshot(initialSnapshot);
    const messageLimitExceeded = input.maxMessages !== undefined && messages.length > input.maxMessages;
    if (decision.type !== "trigger" && !force && !messageLimitExceeded) {
      log("policy_skip", {
        decisionType: decision.type,
        snapshot: describeTokenBudgetSnapshot(decision.snapshot),
      });
      return { type: "skipped", snapshot: decision.snapshot };
    }
    log("policy_trigger", {
      reason: decision.type === "trigger" ? decision.reason : "history_reduction_requested",
      snapshot: describeTokenBudgetSnapshot(initialSnapshot),
      messages: messages.length,
      reservedOutputTokens: input.reservedOutputTokens,
    });

    if (!this.compactionEngine) {
      log("full_compaction_unavailable", { snapshot: describeTokenBudgetSnapshot(currentSnapshot) });
      return { type: "skipped", snapshot: currentSnapshot };
    }

    const previous = this.ineffectiveCompactions.get(sessionId);
    if (!force && initialSnapshot.ratio < 0.90 && previous
      && previous.effectiveContextTokens === (initialSnapshot.effectiveContextTokens ?? initialSnapshot.maxContextTokens)
      && messages.length >= previous.messages.length
      && previous.messages.every((message, index) =>
        sameCompactionMessage(message, messages[index]!))
      && initialSnapshot.tokens - previous.tokens < Math.max(512, previous.effectiveContextTokens * 0.05)
      && !messages.slice(previous.messages.length).some(isRealUserRequestMessage)) {
      log("ineffective_compaction_deferred", { snapshot: describeTokenBudgetSnapshot(initialSnapshot) });
      return { type: "skipped", snapshot: initialSnapshot };
    }

    log("full_compaction_started", {
      messages: messages.length,
      snapshot: describeTokenBudgetSnapshot(currentSnapshot),
    });
    const effectiveContextTokens = Math.max(
      1,
      Math.floor(currentSnapshot.effectiveContextTokens ?? currentSnapshot.maxContextTokens),
    );
    const targetBase = input.manual ? Math.min(currentSnapshot.tokens, effectiveContextTokens) : effectiveContextTokens;
    const targetPostTokens = Math.max(1, Math.floor(targetBase * POST_COMPACTION_TARGET_RATIO));
    const result = await this.compactionEngine.run({
      trigger: input.manual ? "manual" : "auto",
      messages,
      effectiveContextTokens,
      totalContextTokens: currentSnapshot.totalContextTokens,
      targetPostTokens,
      // A manual command may arrive far below the normal trigger. Budget
      // the tail against live messages rather than fixed tool definitions.
      ...(input.manual ? { keepTailRatio: POST_COMPACTION_TARGET_RATIO } : {}),
      transcriptPath: input.transcriptPath,
      prepareSummaryRequest: input.prepareSummaryRequest,
      signal: input.abortSignal,
      sessionId,
      turnId,
    });
    const summarySucceeded = compactionSummarySucceeded(result);
    if (result.error) {
      log("full_compaction_no_summary", { error: result.error, preTokens: result.preTokens });
    } else if (!result.summaryMessage) {
      // A protected early turn can legitimately leave the normal summary
      // prefix empty. Only an emergency summary may authorize later pruning.
      log("full_compaction_no_summary", {
        reason: "no_summarizable_live_turns",
        preTokens: result.preTokens,
      });
    }
    if (result.summaryRetriesExhausted) {
      log("context_summary_retries_exhausted", { error: result.error });
      return {
        type: "compacted", messages, snapshot: currentSnapshot, tier: "full",
        error: "context_summary_retries_exhausted",
      };
    }

    let finalResult: CompactionResult | undefined = summarySucceeded ? result : undefined;
    let postMessages = summarySucceeded
      ? buildPostCompactMessages(result, !input.manual)
      : messages;
    // A failed summary leaves the transcript byte-for-byte unchanged. Recount
    // that same request before deciding whether the 90% emergency tier is needed.
    let snapshot = await evaluateBudget(postMessages);
    if (summarySucceeded && input.maxMessages !== undefined) {
      postMessages = this.messageProjector.project({
        messages: postMessages,
        maxMessages: input.maxMessages,
      }).messages;
      snapshot = await evaluateBudget(postMessages);
    }
    let snipApplied = false;
    if (summarySucceeded && snapshot.tokens > targetPostTokens && this.snipEngine) {
      const messageTokens = this.tokenBudget?.estimateMessagesTokens(projectCompletedWrites(postMessages));
      const nonMessageTokens = messageTokens === undefined
        ? 0
        : Math.max(0, snapshot.tokens - messageTokens);
      const messageTarget = Math.max(1, targetPostTokens - nonMessageTokens);
      const snipTargetTokens = messageTokens !== undefined
        ? Math.min(messageTokens, messageTarget)
        : targetPostTokens;
      const snip = this.snipEngine.snip(postMessages, {
        targetTotalTokens: snipTargetTokens,
        continueTask: !input.manual,
      });
      postMessages = snip.messages;
      snapshot = await evaluateBudget(postMessages);
      snipApplied = snip.applied;
      log("post_summary_snip", {
        applied: snip.applied,
        turnsSnipped: snip.turnsSnipped,
        targetPostTokens,
        snipTargetTokens,
        snapshot: describeTokenBudgetSnapshot(snapshot),
      });
    }

    let emergencyApplied = false;
    if (snapshot.ratio >= 0.90) {
      const emergency = await this.runEmergencyCompaction({
        messages: postMessages,
        input,
        evaluateBudget,
        effectiveContextTokens,
        targetPostTokens,
        summarySucceeded,
        sessionId,
        turnId,
        log,
      });
      if (emergency) {
        if (emergency.summaryRetriesExhausted) {
          return {
            type: "compacted", messages, snapshot: currentSnapshot, tier: "emergency",
            error: "context_summary_retries_exhausted",
          };
        }
        emergencyApplied = emergency.changed;
        finalResult = emergency.result ?? finalResult;
        postMessages = emergency.messages;
        snapshot = emergency.snapshot;
        if (emergency.diagnostics && finalResult) {
          finalResult.diagnostics.push(...emergency.diagnostics);
        }
      }
    }

    if (input.manual && snapshot.ratio >= 1) {
      // Manual failures never install a replacement. Publish the original budget.
      return { type: "compacted", messages, snapshot: initialSnapshot, tier: "emergency",
        error: "context_overflow_after_emergency_compaction" };
    }
    if (input.manual && snapshot.tokens >= initialSnapshot.tokens && finalResult?.summaryMessage) {
      return { type: "skipped", snapshot: initialSnapshot };
    }
    const overflowAfterEmergency = snapshot.ratio >= 1;
    if (snapshot.ratio > POST_COMPACTION_TARGET_RATIO && summarySucceeded) {
      this.ineffectiveCompactions.set(sessionId, {
        messages: structuredClone(postMessages), tokens: snapshot.tokens,
        effectiveContextTokens: snapshot.effectiveContextTokens ?? snapshot.maxContextTokens,
      });
    } else {
      this.ineffectiveCompactions.delete(sessionId);
    }
    if (!input.manual && !summarySucceeded && !snipApplied && !emergencyApplied && !overflowAfterEmergency) {
      log("full_compaction_skipped", {
        reason: "no_effective_change",
        targetPostTokens,
        snapshot: describeTokenBudgetSnapshot(currentSnapshot),
      });
      return { type: "skipped", snapshot: currentSnapshot };
    }

    if (snapshot.ratio > POST_COMPACTION_TARGET_RATIO && finalResult) {
      finalResult.diagnostics.push({
        code: "compaction_target_not_reached",
        severity: "warning",
        message:
          `Compaction remained above the ${Math.round(POST_COMPACTION_TARGET_RATIO * 100)}% target ` +
          `(tokens=${snapshot.tokens}, target=${targetPostTokens}, ratio=${snapshot.ratio.toFixed(3)}). ` +
          "Protected checkpoints, tool turns, or the required recent tail may account for the remainder.",
      });
    }
    if (finalResult) finalResult.postTokens = snapshot.tokens;

    log("full_compaction_completed", {
      snapshot: describeTokenBudgetSnapshot(snapshot),
      summarySucceeded: finalResult ? compactionSummarySucceeded(finalResult) : false,
      summaryGenerated: finalResult?.summaryGenerated === true,
      checkpointMerged: finalResult?.checkpointMerged === true,
      targetPostTokens,
      preTokens: finalResult?.preTokens ?? result.preTokens,
      postTokens: finalResult?.postTokens,
    });
    if (summarySucceeded || snipApplied || emergencyApplied) {
      this.markCachePlanReset(sessionId);
    }
    // 90% is the protection threshold that triggers emergency work, not a
    // hard provider overflow. If the final prompt is still below the actual
    // effective input budget, it remains sendable and should not be converted
    // into a fatal context error merely because static tool definitions consume
    // the remaining safety margin.
    if (overflowAfterEmergency) {
      const diagnostic: ContextDiagnostic = {
        code: "context_overflow_after_emergency_compaction",
        severity: "error",
        message:
          `Context remains over the effective input budget after emergency compaction ` +
          `(tokens=${snapshot.tokens}, max=${snapshot.maxContextTokens}, ratio=${snapshot.ratio.toFixed(3)}). ` +
          "The stable checkpoint, current request, tool protocol, and required tail are the remaining sources.",
      };
      finalResult?.diagnostics.push(diagnostic);
      log("context_overflow_after_emergency_compaction", {
        snapshot: describeTokenBudgetSnapshot(snapshot),
        diagnostic: diagnostic.message,
      });
    }
    return {
      type: "compacted",
      messages: postMessages,
      tier: snapshot.ratio >= 0.90 ? "emergency" : "full",
      snapshot,
      ...(finalResult ? { result: finalResult } : {}),
      ...(overflowAfterEmergency ? { error: "context_overflow_after_emergency_compaction" as const } : {}),
    };
  }

  private async runEmergencyCompaction(options: {
    messages: CanonicalMessage[];
    input: {
      manual?: boolean;
      transcriptPath?: string;
      abortSignal?: AbortSignal;
      prepareSummaryRequest?: (messages: CanonicalMessage[]) => Promise<CanonicalModelRequest>;
    };
    evaluateBudget: (messages: CanonicalMessage[]) => Promise<TokenBudgetSnapshot>;
    effectiveContextTokens: number;
    targetPostTokens: number;
    summarySucceeded: boolean;
    sessionId: string;
    turnId: string;
    log: (stage: string, details?: Record<string, unknown>) => void;
  }): Promise<{
    messages: CanonicalMessage[];
    snapshot: TokenBudgetSnapshot;
    changed: boolean;
    result?: CompactionResult;
    diagnostics?: ContextDiagnostic[];
    summaryRetriesExhausted?: boolean;
  } | undefined> {
    let messages = options.messages;
    let snapshot = await options.evaluateBudget(messages);
    let changed = false;
    let emergencyResult: CompactionResult | undefined;
    if (snapshot.ratio < 0.90) return { messages, snapshot, changed };

    // Emergency summary is the only normal path allowed to rewrite the
    // checkpoint prefix. It is intentionally short and marked as a cache reset.
    if (this.compactionEngine) {
      emergencyResult = await this.compactionEngine.run({
        trigger: "reactive",
        messages,
        keepTailRatio: EMERGENCY_KEEP_TAIL_RATIO,
        effectiveContextTokens: options.effectiveContextTokens,
        totalContextTokens: snapshot.totalContextTokens,
        targetPostTokens: options.targetPostTokens,
        transcriptPath: options.input.transcriptPath,
        protectedToolNames: null,
        maxOutputTokens: EMERGENCY_SUMMARY_MAX_OUTPUT_TOKENS,
        cacheReset: true,
        prepareSummaryRequest: options.input.prepareSummaryRequest,
        signal: options.input.abortSignal,
        sessionId: options.sessionId,
        turnId: options.turnId,
      });
      if (emergencyResult.summaryRetriesExhausted) {
        return { messages, snapshot, changed, summaryRetriesExhausted: true };
      }
      if (emergencyResult.summaryMessage && emergencyResult.error === undefined) {
        messages = buildPostCompactMessages({
          ...emergencyResult,
          cacheReset: true,
          stablePrefix: [],
        }, !options.input.manual);
        changed = true;
        snapshot = await options.evaluateBudget(messages);
        options.log("emergency_summary", {
          snapshot: describeTokenBudgetSnapshot(snapshot),
          cacheReset: true,
        });
        if (snapshot.ratio < 0.90) return { messages, snapshot, changed, result: emergencyResult };
      }
    }

    const persistedEmergencyResult = emergencyResult?.summaryMessage && emergencyResult.error === undefined
      ? emergencyResult
      : undefined;
    if (!options.summarySucceeded && !persistedEmergencyResult) return { messages, snapshot, changed };
    const projected = this.microCompaction?.apply({
      messages,
      trimToTokens: EMERGENCY_TOOL_RESULT_TOKENS,
      keepLatest: 1,
      protectedToolNames: null,
    });
    if (projected) {
      messages = projected.messages;
      changed ||= projected.rewritten > 0;
      snapshot = await options.evaluateBudget(messages);
      options.log("emergency_tool_projection", {
        rewritten: projected.rewritten,
        snapshot: describeTokenBudgetSnapshot(snapshot),
      });
      if (snapshot.ratio < 0.90) {
        return {
          messages,
          snapshot,
          changed,
          result: persistedEmergencyResult,
        };
      }
    }

    const target = Math.floor(options.effectiveContextTokens * EMERGENCY_RECOVERY_RATIO);
    const before = snapshot.tokens;
    // A local estimate can differ from the assembled request. Recount and
    // retry with just the mandatory history if the first cut still overflows.
    for (const release of [before - target, Infinity]) {
      const truncated = trimEmergencyHistory(messages, release,
        group => this.tokenBudget!.estimateMessagesTokens(projectCompletedWrites(group)), !options.input.manual);
      if (sameMessageSequence(messages, truncated)) break;
      changed = true;
      messages = truncated;
      snapshot = await options.evaluateBudget(messages);
      if (snapshot.ratio < 1) break;
    }
    const diagnostics: ContextDiagnostic[] = [{
      code: "context_hard_truncate",
      severity: "error",
      message:
        "Emergency compaction retained the required context " +
        `(tokens=${snapshot.tokens}, max=${snapshot.maxContextTokens}). ` +
        "Earlier live turns may be unavailable outside the durable transcript.",
    }];
    options.log("emergency_head_truncate", {
      snapshot: describeTokenBudgetSnapshot(snapshot),
      before, target,
    });
    return {
      messages,
      snapshot,
      changed,
      result: persistedEmergencyResult,
      diagnostics,
    };
  }

  async recoverFromModelError(input: ContextRecoveryInput): Promise<ContextRecoveryDecision> {
    if (this.overflowRecovery) {
      return this.overflowRecovery.decide(input);
    }
    // Fallback: inline logic when no ContextOverflowRecovery is injected.
    if (input.error.recoverableViaImageStrip) {
      return {
        type: "strip_images_and_retry",
        reason: "multimodal-processor-error",
      };
    }
    if (input.error.code === "image_too_large") {
      return {
        type: "strip_images_and_retry",
        reason: "image-too-large",
      };
    }
    const isContextError =
      input.error.code === "prompt_too_long" ||
      input.error.code === "context_overflow" ||
      input.error.recoverableViaCompact === true;
    if (!isContextError) {
      return {
        type: "give_up",
        reason: `non_recoverable_model_error:${input.error.code}`,
      };
    }
    if (input.hasAttemptedCompact) {
      return {
        type: "give_up",
        reason: "ptl-exhausted-after-two-attempts",
      };
    }
    return {
      type: "truncate_head_and_retry",
      keepRatio: this.truncateFirstKeepRatio,
      reason: "ptl-first-attempt",
    };
  }
}

function isAlwaysOnSession(sessionId: string): boolean {
  return [
    "always-on/discovery:",
    "always-on/workspace:",
    "always-on/execute:",
    "always-on/report:",
    "always-on/apply:",
  ].some((prefix) => sessionId.startsWith(prefix));
}

function instructionScopeDescription(scope: InstructionScope): string {
  switch (scope) {
    case "managed":
      return " (managed instructions, set by administrator)";
    case "user":
      return " (user's global instructions for all projects)";
    case "project":
      return " (project instructions, checked into the codebase)";
    case "project-rules":
      return " (project rule, checked into the codebase)";
    case "local":
      return " (user's private project instructions, not checked in)";
  }
}

function extractRecentUserText(messages: CanonicalMessage[]): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!isRealUserRequestMessage(message)) continue;
    for (const block of message.content) {
      if (block.type === "text" && block.text.trim().length > 0) {
        return block.text;
      }
    }
  }
  return undefined;
}

function sameMessageSequence(left: CanonicalMessage[], right: CanonicalMessage[]): boolean {
  return left.length === right.length && left.every((message, index) => message === right[index]);
}

function logAutoCompactEvent(
  stage: string,
  context: { sessionId?: string; turnId?: string },
  details: Record<string, unknown>,
): void {
  const payload = {
    sessionId: context.sessionId ?? "",
    turnId: context.turnId ?? "",
    ...details,
  };
  try {
    console.warn(`[context:auto-compact] ${stage} ${JSON.stringify(payload)}`);
  } catch {
    console.warn(`[context:auto-compact] ${stage}`);
  }
}

function describeTokenBudgetSnapshot(snapshot: TokenBudgetSnapshot): Record<string, unknown> {
  return {
    tokens: snapshot.tokens,
    displayTokens: snapshot.displayTokens,
    estimateSource: snapshot.estimateSource,
    usageTokens: snapshot.usageTokens,
    localEstimateTokens: snapshot.localEstimateTokens,
    calibrationActualInputTokens: snapshot.calibrationActualInputTokens,
    calibrationEstimatedInputTokens: snapshot.calibrationEstimatedInputTokens,
    totalContextTokens: snapshot.totalContextTokens,
    maxContextTokens: snapshot.maxContextTokens,
    effectiveContextTokens: snapshot.effectiveContextTokens,
    maxOutputTokens: snapshot.maxOutputTokens,
    warningRatio: snapshot.warningRatio,
    blockingRatio: snapshot.blockingRatio,
    state: snapshot.state,
    ratio: snapshot.ratio,
    source: snapshot.source,
    exact: snapshot.exact,
    reservedOutputTokens: snapshot.reservedOutputTokens,
  };
}

function compactionSummarySucceeded(result: CompactionResult): boolean {
  return result.error === undefined
    && result.summaryMessage !== undefined;
}
