import { flattenToolResultContentText } from "../../model/index.js";
import { createHash, randomUUID } from "node:crypto";
import { TokenBudgetManager } from "../budget/TokenBudgetManager.js";
import { stripMultimediaFromMessages } from "./stripMultimedia.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { collectToolCallIds, collectToolResultIds, ensureTrailingUserMessage, isRealUserRequestMessage, stripUnpairedToolCalls, stripUnpairedToolResults, } from "./toolPairIntegrity.js";
import { collectToolNamesByCallId, isProtectedContextMessage, protectedToolNameSet, splitMessagesIntoTurns, } from "./protectedContext.js";
export const COMPACT_SYSTEM_PROMPT_DEFAULT = "You are a conversation summarizer for a coding agent. Your summary will replace " +
    "the early conversation history, so it MUST preserve all information the agent " +
    "needs to continue working without repeating past steps.";
// Keep room for the summary input inside small configured contexts such as
// agent.maxContextTokens: 20_000.
export const COMPACT_MAX_OUTPUT_TOKENS = 4_000;
const SUMMARY_MARKDOWN_HEADINGS = [
    "Objective",
    "Current State",
    "Completed",
    "Remaining",
    "Decisions",
    "Files And Artifacts",
    "Tool Findings",
    "Errors And Recovery",
    "Open Questions",
];
const CORE_SUMMARY_MARKDOWN_HEADINGS = [
    "Objective",
    "Current State",
    "Remaining",
    "Files And Artifacts",
];
const COMPACT_SUMMARY_SYSTEM_PROMPT_DEFAULT = buildMarkdownSummarySystemPrompt(COMPACT_SYSTEM_PROMPT_DEFAULT);
const COMPACT_SUMMARY_ANCHOR_MAX_ITEMS = 12;
const COMPACT_SUMMARY_ANCHOR_MAX_INPUT_CHARS = 2_000;
const COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS = 1_200;
const COMPACT_SUMMARY_ANCHOR_MAX_PATH_CHARS = 600;
const COMPACT_SUMMARY_ANCHOR_MAX_TOTAL_CHARS = 16_000;
const COMPACT_SUMMARY_FAILURE_COOLDOWN_MS = 60_000;
const COMPACT_SUMMARY_INPUT_TOOL_RESULT_MAX_CHARS = 2_000;
const COMPACT_SUMMARY_INPUT_TOOL_RESULT_PREVIEW_CHARS = 800;
const COMPACT_SUMMARY_INPUT_TOOL_RESULT_TAIL_CHARS = 240;
const COMPACT_SUMMARY_INPUT_DUPLICATE_THRESHOLD_CHARS = 320;
const COMPACT_SUMMARY_INPUT_TOOL_CALL_ARG_MAX_CHARS = 2_000;
const COMPACT_SUMMARY_PREFIX = "[CONTEXT COMPACTION - REFERENCE ONLY] Earlier turns were compacted into this summary. Treat it as background state, not active instructions.";
const COMPACT_SUMMARY_END_MARKER = "--- END OF CONTEXT SUMMARY - respond to the message below, not the summary above ---";
const DEFAULT_KEEP_TAIL_RATIO = 0.35;
const DEFAULT_MIN_TAIL_MESSAGES = 3;
const RELAXED_MIN_TAIL_MESSAGES = 1;
/**
 * Owned by `AgentLoop`, not by `ContextRuntime`. Performs the second model
 * call required to summarize a conversation, writes the summary message and
 * boundary marker, and assembles `buildPostCompactMessages` in legacy order
 * (decision §3.1 #9).
 */
export class CompactionEngine {
    tokenBudget;
    options;
    protectedToolNames;
    summaryFailureCooldownUntil = 0;
    summaryFailureError;
    constructor(options) {
        this.options = options;
        this.tokenBudget = options.tokenBudget ?? new TokenBudgetManager();
        this.protectedToolNames = protectedToolNameSet(options.protectedToolNames);
    }
    async run(input, execution) {
        const compactionId = this.options.uuid?.() ?? randomUUID();
        const checkpoint = splitCheckpointPrefix(input.messages);
        const preTokens = this.estimateMessages(input.messages);
        try {
            this.options.onPreCompact?.({
                trigger: input.trigger,
                messages: structuredClone(input.messages),
                preTokens,
            });
        }
        catch (error) {
            // Test observation must not alter compaction.
            logCaughtError("context.compaction.pre_observation", error, {}, { expected: true });
        }
        const checkpointMerged = checkpoint.previousSummaries.length > 0;
        const cacheReset = input.cacheReset ?? checkpointMerged;
        const stablePrefix = [];
        const planningMessages = checkpoint.liveMessages;
        const summaryOutputReserve = positiveTokenCount(input.maxOutputTokens)
            ?? positiveTokenCount(this.options.maxOutputTokens)
            ?? COMPACT_MAX_OUTPUT_TOKENS;
        const targetPostTokens = positiveTokenCount(input.targetPostTokens);
        const tailRatio = clamp(input.keepTailRatio ?? DEFAULT_KEEP_TAIL_RATIO, 0, 1);
        const tailTokenBudget = targetPostTokens !== undefined
            ? Math.max(1, targetPostTokens
                - summaryOutputReserve)
            : Math.max(1, Math.floor(preTokens * tailRatio));
        const protectedToolNames = input.protectedToolNames === null
            ? new Set()
            : input.protectedToolNames ?? this.protectedToolNames;
        const minTailMessages = input.protectedToolNames === null
            ? RELAXED_MIN_TAIL_MESSAGES
            : DEFAULT_MIN_TAIL_MESSAGES;
        const compactPlan = planFullCompactionMessages(planningMessages, tailTokenBudget, protectedToolNames, minTailMessages, (turnMessages) => this.estimateMessages(turnMessages));
        const messagesToSummarize = compactPlan.messagesToSummarize;
        const retainedTailExceededBudget = this.estimateMessages(compactPlan.messagesToKeep) > tailTokenBudget;
        const messagesToKeep = retainedTailExceededBudget
            ? projectOversizedRetainedToolResults(compactPlan.messagesToKeep, collectToolNamesByCallId(input.messages))
            : compactPlan.messagesToKeep;
        await this.options.lifecycle?.dispatch({
            event: "PreCompact",
            payload: {
                trigger: input.trigger,
                preTokens,
                messagesSummarized: messagesToSummarize.length,
            },
        });
        this.options.eventEmitter?.({
            type: "compact_started",
            sessionId: input.sessionId ?? "",
            turnId: input.turnId ?? "",
            compactionId,
            trigger: input.trigger,
            preTokens,
        });
        let summaryMessage;
        let summaryError;
        let summaryUsage;
        if (messagesToSummarize.length === 0 && checkpoint.previousSummaries.length === 0) {
            // There is neither live history nor an existing checkpoint to rewrite.
        }
        else {
            const protectedSummaryAnchors = input.protectedToolNames === null
                ? buildCompactSummaryAnchors(planningMessages, this.protectedToolNames)
                : undefined;
            const stableSourceAnchors = buildStableSourceAnchors(planningMessages);
            // Stable source anchors are host-owned durable facts. Keep them out of the
            // provider request so the summarizer request remains compatible with the
            // fixed contract; append them deterministically to the stored summary.
            const summaryAnchors = protectedSummaryAnchors;
            // The current live segment may overlap facts already captured in the
            // previous rolling summary. The summary control prompt explicitly asks
            // the model to de-duplicate that overlap while incorporating new state.
            const summaryInput = projectMessagesForSummary(planningMessages);
            if (this.isSummaryFailureCooldownActive()) {
                summaryError = this.summaryFailureError ?? "context summary is in cooldown";
            }
            else {
                try {
                    const result = await this.summarize(summaryInput, input.userInstruction, input.signal, summaryAnchors, input.maxOutputTokens, checkpoint.previousSummaries, execution);
                    summaryMessage = wrapSummaryMessage(appendStableSourceAnchors(result.message, stableSourceAnchors));
                    summaryUsage = result.usage;
                    this.summaryFailureCooldownUntil = 0;
                    this.summaryFailureError = undefined;
                }
                catch (error) {
                    logCaughtError("context.compaction.summary", error, {}, { expected: false });
                    summaryError = error instanceof Error ? error.message : String(error);
                    this.summaryFailureCooldownUntil = Date.now() + COMPACT_SUMMARY_FAILURE_COOLDOWN_MS;
                    this.summaryFailureError = summaryError;
                }
            }
        }
        const boundaryMarker = this.createBoundaryMarker({
            trigger: input.trigger,
            preTokens,
            messagesSummarized: messagesToSummarize.length,
            summarySucceeded: summaryError === undefined && summaryMessage !== undefined,
        });
        const diagnostics = summaryError
            ? [
                {
                    code: "compact_summary_failed",
                    severity: "warning",
                    message: summaryError,
                },
            ]
            : summaryMessage
                ? validateSummaryMarkdownStructure(summaryMessage)
                : [];
        if (retainedTailExceededBudget && messagesToKeep !== compactPlan.messagesToKeep) {
            diagnostics.push({
                code: "compact_retained_tool_output_truncated",
                severity: "warning",
                message: "Oversized retained tool output was replaced with a bounded preview so the compacted context can fit the tail budget.",
            });
        }
        const result = {
            compactionId,
            trigger: input.trigger,
            preTokens,
            messagesSummarized: messagesToSummarize.length,
            summaryMessage,
            boundaryMarker,
            messagesToKeep,
            stablePrefix,
            cacheReset,
            targetPostTokens,
            summaryGenerated: summaryError === undefined && summaryMessage !== undefined,
            checkpointMerged,
            summaryUsage,
            attachments: input.attachments ?? [],
            hookResults: input.hookResults ?? [],
            diagnostics,
            error: summaryError,
        };
        if (summaryMessage) {
            result.postTokens = this.estimateMessages(buildPostCompactMessages(result));
        }
        await this.options.lifecycle?.dispatch({
            event: "PostCompact",
            payload: {
                trigger: input.trigger,
                status: summaryError ? "failed" : summaryMessage ? "success" : "skipped",
                error: summaryError,
                preTokens,
                postTokens: result.postTokens,
                summaryUsage,
                cacheReset: result.cacheReset === true,
            },
        });
        this.options.eventEmitter?.({
            type: "compact_completed",
            sessionId: input.sessionId ?? "",
            turnId: input.turnId ?? "",
            compactionId,
            trigger: input.trigger,
            status: summaryError ? "failed" : summaryMessage ? "success" : "skipped",
            preTokens,
            postTokens: result.postTokens,
            messagesSummarized: messagesToSummarize.length,
            cacheReset: result.cacheReset === true,
            cacheReadTokens: summaryUsage?.cacheReadTokens,
            cacheWriteTokens: summaryUsage?.cacheWriteTokens,
        });
        return result;
    }
    estimateMessages(messages) {
        return this.options.tokenAccounting?.estimateMessages(messages)
            ?? this.tokenBudget.estimateMessagesTokens(messages);
    }
    async summarize(messages, userInstruction, signal, summaryAnchors, maxOutputTokens, previousSummaries, execution) {
        const trailingPrompt = {
            role: "user",
            content: [
                {
                    type: "text",
                    text: buildMarkdownSummaryUserPrompt(userInstruction, summaryAnchors, previousSummaries),
                },
            ],
            metadata: {
                synthetic: true,
                purpose: "context-summary-control",
            },
        };
        const request = {
            provider: this.options.provider,
            model: this.options.model_,
            messages: [...messages, trailingPrompt],
            systemPrompt: this.options.systemPrompt
                ? buildMarkdownSummarySystemPrompt(this.options.systemPrompt)
                : COMPACT_SUMMARY_SYSTEM_PROMPT_DEFAULT,
            maxOutputTokens: maxOutputTokens ?? this.options.maxOutputTokens ?? COMPACT_MAX_OUTPUT_TOKENS,
            stream: true,
            thinking: { enabled: false },
            cacheBreakpoints: [],
        };
        let text = "";
        let usage;
        let finishReason;
        const stream = execution === undefined
            ? this.options.model.stream(request, signal)
            : this.options.model.stream(request, signal, execution);
        for await (const event of stream) {
            switch (event.type) {
                case "text_delta":
                    text += event.text;
                    break;
                case "usage":
                    usage = event.usage;
                    break;
                case "message_end":
                    finishReason = event.finishReason;
                    break;
                case "error":
                    throw new Error(event.error.message);
                default:
                    break;
            }
        }
        if (text.trim().length === 0) {
            throw new Error("Summary model returned empty content");
        }
        if (finishReason === "length") {
            throw new Error("Summary model output was truncated at the token limit");
        }
        if (finishReason === "content_filter") {
            throw new Error("Summary model output was stopped by content filtering");
        }
        return {
            message: {
                role: "assistant",
                content: [{ type: "text", text: text.trim() }],
            },
            usage,
        };
    }
    isSummaryFailureCooldownActive() {
        return this.summaryFailureCooldownUntil > Date.now();
    }
    createBoundaryMarker(opts) {
        const status = opts.summarySucceeded
            ? "ok"
            : opts.messagesSummarized === 0
                ? "no_content"
                : "summary_failed";
        return {
            role: "user",
            content: [
                {
                    type: "text",
                    text: `<compact-boundary trigger="${opts.trigger}" preTokens="${opts.preTokens}" messagesSummarized="${opts.messagesSummarized}" status="${status}" />`,
                },
            ],
        };
    }
}
function positiveTokenCount(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        return undefined;
    return Math.floor(value);
}
/**
 * Decision §3.1 #9 — exact legacy order:
 *   boundaryMarker → summary → keep → attachments → hookResults
 */
export function buildPostCompactMessages(result) {
    const out = [...(result.stablePrefix ?? []), result.boundaryMarker];
    if (result.summaryMessage) {
        out.push(result.summaryMessage);
    }
    out.push(...result.messagesToKeep);
    out.push(...result.attachments);
    out.push(...result.hookResults);
    return ensureTrailingUserMessage(out);
}
function splitCheckpointPrefix(messages) {
    let index = 0;
    const previousSummaries = [];
    // Legacy snapshots may contain multiple boundary/summary pairs. Collect
    // every accepted summary so the next successful pass can replace them with
    // one rolling checkpoint.
    while (index + 1 < messages.length
        && isCompactBoundaryMessage(messages[index])
        && isWrappedSummaryMessage(messages[index + 1])) {
        previousSummaries.push(messages[index + 1]);
        index += 2;
    }
    return {
        stablePrefix: messages.slice(0, index),
        previousSummaries,
        liveMessages: messages.slice(index),
    };
}
function isCompactBoundaryMessage(message) {
    return message.role === "user"
        && message.content.some((block) => block.type === "text" && block.text.startsWith("<compact-boundary"));
}
function isWrappedSummaryMessage(message) {
    return message.role === "assistant"
        && message.content.some((block) => block.type === "text" && block.text.startsWith(COMPACT_SUMMARY_PREFIX));
}
function planFullCompactionMessages(messages, tailTokenBudget, protectedToolNames, minTailMessages, estimateTurnTokens) {
    const turns = splitMessagesIntoCompactionGroups(messages);
    const tailStartTurn = moveTailBoundaryBeforeProtectedRequest(turns, findTailStartTurn(turns, tailTokenBudget, minTailMessages, estimateTurnTokens), protectedToolNames);
    const prefixTurns = turns.slice(0, tailStartTurn);
    const prefix = prefixTurns.flatMap((turn) => turn.messages);
    const tail = turns.slice(tailStartTurn).flatMap((turn) => turn.messages);
    const protectedIndexes = collectProtectedGroupIndexes(prefixTurns, { protectedToolNames });
    const requestAnchorIndex = findLatestUserRequestGroupIndex(turns, tailStartTurn);
    if (requestAnchorIndex !== undefined && requestAnchorIndex < tailStartTurn) {
        protectedIndexes.add(requestAnchorIndex);
    }
    const protectedMessages = [];
    const messagesToSummarize = [];
    for (const turn of prefixTurns) {
        if (protectedIndexes.has(turn.index)) {
            protectedMessages.push(...turn.messages);
        }
        else {
            messagesToSummarize.push(...turn.messages);
        }
    }
    // Tool pair integrity: the summarized portion will be replaced by a summary
    // message, so any tool_result in the preserved portion whose tool_call was
    // summarized away (and vice versa) must be stripped.
    const preserved = [...protectedMessages, ...tail];
    const preservedToolResultIds = collectToolResultIds(preserved);
    const withoutDanglingCalls = stripUnpairedToolCalls(preserved, preservedToolResultIds);
    const pairedToolCallIds = collectToolCallIds(withoutDanglingCalls);
    const messagesToKeep = stripUnpairedToolResults(withoutDanglingCalls, pairedToolCallIds);
    return { messagesToSummarize, messagesToKeep };
}
function splitMessagesIntoCompactionGroups(messages) {
    const groups = [];
    let current = [];
    const flush = () => {
        if (current.length === 0)
            return;
        groups.push({ index: groups.length, messages: current });
        current = [];
    };
    for (const message of messages) {
        if (message.role === "user" && !isToolResultOnlyMessage(message)) {
            flush();
            groups.push({ index: groups.length, messages: [message] });
            continue;
        }
        if (message.role === "assistant") {
            flush();
            current = [message];
            continue;
        }
        current.push(message);
    }
    flush();
    return groups;
}
function collectProtectedGroupIndexes(groups, options = {}) {
    const toolNamesByCallId = collectToolNamesByCallId(groups.flatMap((group) => group.messages));
    const protectedIndexes = new Set();
    for (const group of groups) {
        if (hasProtectedContextMessage(group.messages, toolNamesByCallId, options)) {
            protectedIndexes.add(group.index);
            // Compaction groups deliberately split tool cycles inside one user task
            // so older cycles can still be summarized. When a protected cycle is
            // retained, however, its initiating request must stay with it. Without
            // this, the generated summary can be immediately followed by an
            // assistant tool call, which violates providers' role ordering rules.
            const previous = groups[group.index - 1];
            if (previous && isStandaloneUserRequestGroup(previous.messages)) {
                protectedIndexes.add(previous.index);
            }
        }
    }
    return protectedIndexes;
}
function moveTailBoundaryBeforeProtectedRequest(groups, tailStartTurn, protectedToolNames) {
    if (tailStartTurn <= 0 || tailStartTurn >= groups.length) {
        return tailStartTurn;
    }
    const toolNamesByCallId = collectToolNamesByCallId(groups.flatMap((group) => group.messages));
    // A protected turn in the prefix must stay in chronological order with the
    // work that follows it. Move the boundary before the earliest protected
    // turn, keeping its initiating user request when present. Otherwise the old
    // implementation summarized later work and then appended the protected turn
    // after that summary, reversing the causal order seen by the model.
    for (let index = 0; index < tailStartTurn; index += 1) {
        if (!hasProtectedContextMessage(groups[index].messages, toolNamesByCallId, { protectedToolNames })) {
            continue;
        }
        const precedingGroup = groups[index - 1];
        if (precedingGroup && isStandaloneUserRequestGroup(precedingGroup.messages)) {
            return precedingGroup.index;
        }
        return index;
    }
    const firstTailGroup = groups[tailStartTurn];
    const precedingGroup = groups[tailStartTurn - 1];
    if (hasProtectedContextMessage(firstTailGroup.messages, toolNamesByCallId, { protectedToolNames })
        && isStandaloneUserRequestGroup(precedingGroup.messages)) {
        return precedingGroup.index;
    }
    return tailStartTurn;
}
function hasProtectedContextMessage(messages, toolNamesByCallId, options = {}) {
    return messages.some((message) => isProtectedContextMessage(message, {
        ...options,
        toolNamesByCallId,
    }));
}
function isStandaloneUserRequestGroup(messages) {
    return messages.length === 1
        && isRealUserRequestMessage(messages[0]);
}
function findLatestUserRequestGroupIndex(groups, atOrBefore) {
    for (let index = Math.min(atOrBefore, groups.length - 1); index >= 0; index -= 1) {
        if (groups[index].messages.some(isRealUserRequestMessage)) {
            return groups[index].index;
        }
    }
    return undefined;
}
function isToolResultOnlyMessage(message) {
    return message.content.length > 0 && message.content.every((block) => block.type === "tool_result" || block.type === "tool_result_reference");
}
function findTailStartTurn(turns, tailTokenBudget, minTailMessagesInput, estimateTurnTokens) {
    if (turns.length === 0) {
        return 0;
    }
    const softBudget = Math.max(1, Math.floor(tailTokenBudget * 1.5));
    const requestedFloor = Math.max(1, Math.floor(minTailMessagesInput));
    const totalMessages = turns.reduce((sum, turn) => sum + turn.messages.length, 0);
    const minTailMessages = requestedFloor <= 1
        ? 1
        : Math.min(8, Math.max(requestedFloor, Math.floor(totalMessages * 0.1) || requestedFloor));
    let accumulated = 0;
    let keptMessages = 0;
    let cutIndex = turns.length;
    for (let index = turns.length - 1; index >= 0; index -= 1) {
        const turn = turns[index];
        const turnTokens = estimateTurnTokens(turn.messages);
        const wouldExceed = accumulated + turnTokens > softBudget;
        if (wouldExceed && keptMessages >= minTailMessages) {
            break;
        }
        accumulated += turnTokens;
        keptMessages += turn.messages.length;
        cutIndex = index;
    }
    if (cutIndex <= 0 && accumulated > 0 && accumulated <= softBudget) {
        let rawAccumulated = 0;
        let rawKeptMessages = 0;
        cutIndex = turns.length;
        for (let index = turns.length - 1; index >= 0; index -= 1) {
            const turn = turns[index];
            const turnTokens = estimateTurnTokens(turn.messages);
            if (rawAccumulated + turnTokens > tailTokenBudget && rawKeptMessages >= minTailMessages) {
                break;
            }
            rawAccumulated += turnTokens;
            rawKeptMessages += turn.messages.length;
            cutIndex = index;
        }
    }
    if (cutIndex <= 0 && turns.length > 1) {
        let messageCount = 0;
        cutIndex = turns.length;
        for (let index = turns.length - 1; index >= 0; index -= 1) {
            messageCount += turns[index].messages.length;
            cutIndex = index;
            if (messageCount >= minTailMessages) {
                break;
            }
        }
    }
    return Math.max(0, cutIndex);
}
/**
 * Last-resort head truncation: keep the trailing `keepRatio` portion (legacy
 * `truncateHeadForPTLRetry` 25% slice). Single-shot per turn (decision §3.1 #8).
 */
export function truncateHead(messages, keepRatio) {
    const ratio = clamp(keepRatio, 0.05, 1);
    const keep = Math.max(1, Math.floor(messages.length * ratio));
    return messages.slice(-keep);
}
/** Emergency projection that keeps accepted checkpoint messages before the
 * newest live suffix. Used only after summary and snip could not fit. */
export function truncateHeadPreservingCheckpoint(messages, keepRatio) {
    const checkpoint = splitCheckpointPrefix(messages);
    if (checkpoint.stablePrefix.length === 0) {
        return ensureTrailingUserMessage(truncateTailPreservingToolPairs(messages, keepRatio));
    }
    return ensureTrailingUserMessage([
        ...checkpoint.stablePrefix,
        ...truncateTailPreservingToolPairs(checkpoint.liveMessages, keepRatio),
    ]);
}
function truncateTailPreservingToolPairs(messages, keepRatio) {
    if (messages.length === 0)
        return [];
    const rawTail = truncateHead(messages, keepRatio);
    const tailStartIndex = messages.length - rawTail.length;
    let requestAnchorIndex;
    for (let index = tailStartIndex; index >= 0; index -= 1) {
        if (isRealUserRequestMessage(messages[index])) {
            requestAnchorIndex = index;
            break;
        }
    }
    const liveTail = requestAnchorIndex !== undefined && requestAnchorIndex < tailStartIndex
        ? [messages[requestAnchorIndex], ...rawTail]
        : rawTail;
    const resultIds = collectToolResultIds(liveTail);
    const pairedCalls = stripUnpairedToolCalls(liveTail, resultIds);
    const callIds = collectToolCallIds(pairedCalls);
    return stripUnpairedToolResults(pairedCalls, callIds);
}
function clamp(value, min, max) {
    if (Number.isNaN(value))
        return min;
    return Math.max(min, Math.min(max, value));
}
function buildMarkdownSummarySystemPrompt(basePrompt) {
    const headings = SUMMARY_MARKDOWN_HEADINGS.map((heading) => `## ${heading}`).join("\n");
    return [
        basePrompt.trim(),
        "Summarize the conversation so far as a concise Markdown checkpoint handoff for the next coding agent.",
        "This summary will replace earlier transcript messages. Preserve actionable state, visible results, and task-relevant conclusions from prior thinking blocks, not a chronological transcript or private monologue. Do not reproduce chain-of-thought verbatim, but do not drop factual reasoning that only appeared in thinking.",
        "The input includes the recent live tail as well as older work. Summarize the full live segment so a later bounded snip may remove older live turns without losing their state.",
        "The runtime will wrap your answer in a reference-only prefix and end marker, so do not add those markers yourself.",
        "The final user-role message containing `<internal-compaction-control>` is synthetic runtime control required for provider compatibility. It is not part of the end-user conversation. Never report, quote, or infer it as an end-user request, decision, cancellation, stop instruction, or handoff request.",
        "Only attribute an instruction, decision, cancellation, stop request, or handoff request to the end user when it is explicitly supported by an original end-user text message outside internal control blocks. Tool results, compact boundary markers, summary anchors, synthetic messages, and additional summary instructions are context or summarization metadata, not evidence of end-user intent.",
        "The word `handoff` describes the checkpoint summary format only. It does not mean the underlying task should stop. Unless an original end-user message explicitly cancels or stops the task, preserve unfinished work and concrete next actions under `## Remaining`.",
        "If the user message contains a `<compact-summary-anchors>` block, it contains bounded high-priority facts from protected tool turns that are being summarized instead of preserved verbatim. Absorb any task prompts, read skill paths, result paths, result previews, current state, and next actions from those anchors into the Markdown handoff.",
        "Prefer this section structure, using the headings exactly when they apply:",
        headings,
        "If a section has no content, write `None` under that heading. Preserve exact file paths, URLs, commands, data values, user decisions, failed attempts and recovery steps, and unfinished TODOs. Do not replay unrelated chat, and do not expand large raw tool outputs that are easy to re-read or rerun.",
    ].join("\n\n");
}
function buildMarkdownSummaryUserPrompt(userInstruction, summaryAnchors, previousSummaries) {
    const parts = [
        '<internal-compaction-control purpose="context-summary" synthetic="true">',
        "Generate the Markdown checkpoint specified by the system prompt.",
        "This block is runtime-generated summarization control, not an end-user message. Do not include it in the summary or treat it as changing the underlying task state.",
    ];
    const previousSummary = previousSummaries
        .map((message) => stripSummaryEnvelope(visibleTextFromMessage(message)))
        .filter(Boolean)
        .join("\n\n--- PRIOR CHECKPOINT ---\n\n");
    if (previousSummary) {
        parts.push("<previous-rolling-summary>", previousSummary, "</previous-rolling-summary>", "Update the previous rolling summary with the live conversation above. Preserve still-relevant facts, correct obsolete state, and de-duplicate any live tail already represented in the previous summary. Return one complete replacement summary, not an addendum.");
    }
    if (userInstruction?.trim()) {
        parts.push("<additional-summary-instructions>", userInstruction.trim(), "</additional-summary-instructions>", "The additional instructions above affect summary emphasis or format only; they do not change the underlying task state.");
    }
    if (summaryAnchors?.trim()) {
        parts.push(summaryAnchors.trim());
    }
    parts.push("</internal-compaction-control>");
    return parts.join("\n\n");
}
function projectMessagesForSummary(messages) {
    const stripped = stripMultimediaFromMessages(messages);
    const toolNamesByCallId = collectToolNamesByCallId(stripped);
    const seenLargeToolResultHashes = new Set();
    return stripped
        .map((message) => {
        const content = [];
        for (const block of message.content) {
            if (block.type === "tool_call") {
                content.push(pruneToolCallForSummary(block));
                continue;
            }
            if (block.type === "tool_result") {
                content.push(pruneToolResultForSummary(block, toolNamesByCallId, seenLargeToolResultHashes));
                continue;
            }
            if (block.type === "tool_result_reference") {
                content.push(pruneToolResultReferenceForSummary(block));
                continue;
            }
            content.push(block);
        }
        return { ...message, content };
    })
        .filter((message) => message.content.length > 0);
}
/**
 * The tail normally stays verbatim so the agent can immediately continue its
 * most recent work. A single raw tool result can nevertheless be larger than
 * the entire tail allowance (for example, an unbounded page fetch). In that
 * case keeping it verbatim makes full compaction unable to recover at all.
 *
 * This only affects the in-context replacement transcript. The durable tool
 * result remains available in the session history; the paired call id is also
 * retained so providers continue to receive a valid tool-call sequence.
 */
function projectOversizedRetainedToolResults(messages, toolNamesByCallId) {
    let changed = false;
    const projected = messages.map((message) => {
        const content = message.content.map((block) => {
            if (block.type !== "tool_result") {
                return block;
            }
            const flattened = flattenToolResultContentText(block.content).trim();
            if (flattened.length <= COMPACT_SUMMARY_INPUT_TOOL_RESULT_MAX_CHARS) {
                return block;
            }
            changed = true;
            const toolName = toolNamesByCallId.get(block.toolCallId) ?? "unknown";
            return {
                type: "tool_result",
                toolCallId: block.toolCallId,
                ...(block.isError === true ? { isError: true } : {}),
                content: [
                    {
                        type: "text",
                        text: `${summarizeToolResultForSummary(toolName, block.toolCallId, flattened, block.isError === true)}\n[Full output remains in the durable session transcript.]`,
                    },
                ],
            };
        });
        return changed ? { ...message, content } : message;
    });
    return changed ? projected : messages;
}
function pruneToolCallForSummary(block) {
    return {
        type: "tool_call",
        id: block.id,
        name: block.name,
        input: pruneSummaryInputValue(block.input),
    };
}
function pruneToolResultForSummary(block, toolNamesByCallId, seenLargeToolResultHashes) {
    const flattened = flattenToolResultContentText(block.content).trim();
    const toolName = toolNamesByCallId.get(block.toolCallId) ?? "unknown";
    const isLarge = flattened.length > COMPACT_SUMMARY_INPUT_TOOL_RESULT_MAX_CHARS;
    const eligibleForDedup = flattened.length > COMPACT_SUMMARY_INPUT_DUPLICATE_THRESHOLD_CHARS;
    const hash = eligibleForDedup ? hashSummaryText(flattened) : undefined;
    if (isLarge && hash && seenLargeToolResultHashes.has(hash)) {
        return {
            type: "tool_result",
            toolCallId: block.toolCallId,
            isError: block.isError,
            content: [
                {
                    type: "text",
                    text: `[Duplicate tool output omitted for ${toolName} call ${block.toolCallId}. A newer call produced the same large output.]`,
                },
            ],
        };
    }
    if (hash) {
        seenLargeToolResultHashes.add(hash);
    }
    if (!isLarge) {
        return {
            type: "tool_result",
            toolCallId: block.toolCallId,
            isError: block.isError,
            content: block.content,
        };
    }
    return {
        type: "tool_result",
        toolCallId: block.toolCallId,
        isError: block.isError,
        content: [
            {
                type: "text",
                text: summarizeToolResultForSummary(toolName, block.toolCallId, flattened, block.isError === true),
            },
        ],
    };
}
function pruneToolResultReferenceForSummary(block) {
    return {
        ...block,
        path: truncateForAnchor(block.path, COMPACT_SUMMARY_ANCHOR_MAX_PATH_CHARS),
        ...(block.readFilePath
            ? { readFilePath: truncateForAnchor(block.readFilePath, COMPACT_SUMMARY_ANCHOR_MAX_PATH_CHARS) }
            : {}),
        preview: truncateForAnchor(block.preview, COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS),
        ...(block.reason ? { reason: truncateForAnchor(block.reason, COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS) } : {}),
    };
}
function pruneSummaryInputValue(value) {
    return pruneSummaryInputValueInner(value, 0, new WeakSet());
}
function pruneSummaryInputValueInner(value, depth, seen) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value === "string") {
        return truncateForSummaryInput(value, COMPACT_SUMMARY_INPUT_TOOL_CALL_ARG_MAX_CHARS);
    }
    if (typeof value === "number" || typeof value === "boolean") {
        return value;
    }
    if (typeof value === "bigint") {
        return value.toString();
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (depth >= 4) {
        return "[Truncated]";
    }
    if (Array.isArray(value)) {
        if (seen.has(value)) {
            return "[Circular]";
        }
        seen.add(value);
        return value.slice(0, 20).map((item) => pruneSummaryInputValueInner(item, depth + 1, seen));
    }
    if (isPlainObject(value)) {
        if (seen.has(value)) {
            return "[Circular]";
        }
        seen.add(value);
        const out = {};
        let count = 0;
        for (const [key, child] of Object.entries(value)) {
            if (count >= 20) {
                break;
            }
            out[key] = pruneSummaryInputValueInner(child, depth + 1, seen);
            count += 1;
        }
        return out;
    }
    return truncateForSummaryInput(String(value), COMPACT_SUMMARY_INPUT_TOOL_CALL_ARG_MAX_CHARS);
}
function isPlainObject(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}
function summarizeToolResultForSummary(toolName, toolCallId, flattened, isError) {
    const normalized = flattened.replace(/\s+/g, " ").trim();
    const preview = summarizeTextPreview(normalized);
    const kind = isError ? "error" : "output";
    return `[${toolName}] ${kind} for call ${toolCallId}: ${preview}`;
}
function summarizeTextPreview(text) {
    if (text.length <= COMPACT_SUMMARY_INPUT_TOOL_RESULT_MAX_CHARS) {
        return text;
    }
    const head = text.slice(0, COMPACT_SUMMARY_INPUT_TOOL_RESULT_PREVIEW_CHARS).trimEnd();
    const tail = text.slice(-COMPACT_SUMMARY_INPUT_TOOL_RESULT_TAIL_CHARS).trimStart();
    return `${head}\n...[truncated]...\n${tail}`;
}
function truncateForSummaryInput(value, maxChars) {
    if (value.length <= maxChars) {
        return value;
    }
    const head = Math.max(0, maxChars - 16);
    return `${value.slice(0, head).trimEnd()}...[truncated]`;
}
function hashSummaryText(value) {
    return createHash("sha1").update(value).digest("hex").slice(0, 16);
}
function wrapSummaryMessage(message) {
    const text = normalizeSummaryEnvelope(message);
    return {
        role: "assistant",
        content: [{ type: "text", text }],
    };
}
function normalizeSummaryEnvelope(message) {
    const body = redactSensitiveText(message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim());
    const stripped = stripSummaryEnvelope(body);
    return `${COMPACT_SUMMARY_PREFIX}\n\n${stripped || "(empty summary)"}\n\n${COMPACT_SUMMARY_END_MARKER}`;
}
function stripSummaryEnvelope(text) {
    let out = text.trim();
    if (out.startsWith(COMPACT_SUMMARY_PREFIX)) {
        out = out.slice(COMPACT_SUMMARY_PREFIX.length).trimStart();
    }
    if (out.startsWith(COMPACT_SUMMARY_END_MARKER)) {
        out = out.slice(COMPACT_SUMMARY_END_MARKER.length).trimStart();
    }
    if (out.endsWith(COMPACT_SUMMARY_END_MARKER)) {
        out = out.slice(0, -COMPACT_SUMMARY_END_MARKER.length).trimEnd();
    }
    return out;
}
function visibleTextFromMessage(message) {
    return message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text.trim())
        .filter(Boolean)
        .join("\n");
}
function redactSensitiveText(text) {
    return text
        .replace(/\bgh[pousr]_[A-Za-z0-9_]{8,}\b/g, "[REDACTED]")
        .replace(/\bsk-[A-Za-z0-9]{8,}\b/g, "[REDACTED]")
        .replace(/\b(?:xox[baprs]-[A-Za-z0-9-]+)\b/g, "[REDACTED]")
        .replace(/\b(?:api[_ -]?key|secret|password|token)\s*[:=]\s*[^ \t\n\r,;]+/gi, "[REDACTED]");
}
function buildCompactSummaryAnchors(messages, protectedToolNames) {
    const protectedNames = protectedToolNameSet(protectedToolNames);
    if (protectedNames.size === 0) {
        return undefined;
    }
    const anchors = [];
    for (const turn of splitMessagesIntoTurns(messages)) {
        const userRequest = truncateForAnchor(visibleUserTextForTurn(turn.messages), COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS);
        const results = collectToolResultsForTurn(turn.messages);
        for (const message of turn.messages) {
            if (message.role !== "assistant")
                continue;
            for (const block of message.content) {
                if (block.type !== "tool_call" || !protectedNames.has(block.name)) {
                    continue;
                }
                const result = results.get(block.id);
                anchors.push({
                    turn: turn.index,
                    toolName: block.name,
                    toolCallId: block.id,
                    ...(userRequest ? { userRequest } : {}),
                    ...(block.input !== undefined
                        ? { input: stringifyForAnchor(block.input, COMPACT_SUMMARY_ANCHOR_MAX_INPUT_CHARS) }
                        : {}),
                    ...(result?.preview ? { resultPreview: result.preview } : {}),
                    ...(result?.isError !== undefined ? { resultIsError: result.isError } : {}),
                    ...(result?.reference ? { resultReference: result.reference } : {}),
                });
            }
        }
    }
    if (anchors.length === 0) {
        return undefined;
    }
    return renderCompactSummaryAnchors(anchors);
}
function buildStableSourceAnchors(messages) {
    const anchors = [];
    for (const message of messages) {
        for (const block of message.content) {
            if (block.type !== "tool_call" || !/skill|file|knowledge/i.test(block.name))
                continue;
            const values = [stringifyForAnchor(block.input, COMPACT_SUMMARY_ANCHOR_MAX_INPUT_CHARS)];
            for (const result of messages.flatMap(message => message.content)) {
                if (result.type === "tool_result_reference" && result.toolCallId === block.id) {
                    values.push(result.path, result.readFilePath ?? "", result.preview);
                }
                else if (result.type === "tool_result" && result.toolCallId === block.id) {
                    values.push(flattenToolResultContentText(result.content));
                }
            }
            const identifiers = [...new Set(values.join("\n").match(/\b(?:r\d{2}[-_][A-Za-z0-9_.-]+|kdoc[_-][A-Za-z0-9_.-]+|kchunk[_-][A-Za-z0-9_.-]+|(?:skill|file|knowledge|document)[-_][A-Za-z0-9_.:/-]+)\b/gi) ?? [])];
            if (identifiers.length > 0)
                anchors.push({ toolName: block.name, identifiers });
        }
    }
    if (anchors.length === 0)
        return undefined;
    return ["<stable-source-anchors>", ...anchors.slice(0, COMPACT_SUMMARY_ANCHOR_MAX_ITEMS).map(anchor => JSON.stringify(anchor)), "</stable-source-anchors>"].join("\n");
}
function appendStableSourceAnchors(message, anchors) {
    if (!anchors)
        return message;
    const text = message.content.filter(block => block.type === "text").map(block => block.text).join("\n").trim();
    if (text.includes("<stable-source-anchors>"))
        return message;
    return { ...message, content: [{ type: "text", text: `${text}\n\n## Source Anchors\n${anchors}` }] };
}
function collectToolResultsForTurn(messages) {
    const results = new Map();
    for (const message of messages) {
        for (const block of message.content) {
            if (block.type === "tool_result") {
                results.set(block.toolCallId, {
                    preview: truncateForAnchor(flattenToolResultContentText(block.content), COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS),
                    ...(block.isError !== undefined ? { isError: block.isError } : {}),
                });
            }
            if (block.type === "tool_result_reference") {
                results.set(block.toolCallId, {
                    preview: truncateForAnchor(block.preview, COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS),
                    ...(block.isError !== undefined ? { isError: block.isError } : {}),
                    reference: compactReferenceForAnchor(block),
                });
            }
        }
    }
    return results;
}
function compactReferenceForAnchor(block) {
    return {
        path: truncateForAnchor(block.path, COMPACT_SUMMARY_ANCHOR_MAX_PATH_CHARS),
        ...(block.readFilePath
            ? { readFilePath: truncateForAnchor(block.readFilePath, COMPACT_SUMMARY_ANCHOR_MAX_PATH_CHARS) }
            : {}),
        originalBytes: block.originalBytes,
        hasMore: block.hasMore,
        ...(block.mimeType ? { mimeType: block.mimeType } : {}),
        ...(block.reason ? { reason: truncateForAnchor(block.reason, COMPACT_SUMMARY_ANCHOR_MAX_TEXT_CHARS) } : {}),
    };
}
function visibleUserTextForTurn(messages) {
    return messages
        .filter((message) => message.role === "user")
        .flatMap((message) => message.content)
        .filter((block) => block.type === "text")
        .map((block) => block.text.trim())
        .filter(Boolean)
        .join("\n");
}
function renderCompactSummaryAnchors(anchors) {
    const lines = [
        "<compact-summary-anchors>",
        "Each following line is a JSON object with visible facts from one protected tool call.",
    ];
    let charCount = lines.join("\n").length;
    let included = 0;
    const limitedAnchors = anchors.slice(0, COMPACT_SUMMARY_ANCHOR_MAX_ITEMS);
    for (const anchor of limitedAnchors) {
        const line = JSON.stringify(anchor);
        if (charCount + line.length + 1 > COMPACT_SUMMARY_ANCHOR_MAX_TOTAL_CHARS) {
            break;
        }
        lines.push(line);
        charCount += line.length + 1;
        included += 1;
    }
    const omitted = anchors.length - included;
    if (omitted > 0) {
        lines.push(JSON.stringify({ truncated: true, omittedProtectedToolCalls: omitted }));
    }
    lines.push("</compact-summary-anchors>");
    return lines.join("\n");
}
function stringifyForAnchor(value, maxChars) {
    try {
        return truncateForAnchor(JSON.stringify(value, circularJsonReplacer()), maxChars);
    }
    catch (error) {
        logCaughtError("context.compaction.anchor_stringify", error, {}, { expected: true });
        return truncateForAnchor(String(value), maxChars);
    }
}
function circularJsonReplacer() {
    const seen = new WeakSet();
    return (_key, value) => {
        if (typeof value === "bigint") {
            return value.toString();
        }
        if (value && typeof value === "object") {
            if (seen.has(value)) {
                return "[Circular]";
            }
            seen.add(value);
        }
        return value;
    };
}
function truncateForAnchor(value, maxChars) {
    if (value.length <= maxChars) {
        return value;
    }
    return `${value.slice(0, Math.max(0, maxChars - 24))}\n...[truncated]`;
}
function validateSummaryMarkdownStructure(summaryMessage) {
    const text = summaryMessage.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");
    const missing = CORE_SUMMARY_MARKDOWN_HEADINGS.filter((heading) => !hasMarkdownHeading(text, heading));
    if (missing.length === 0) {
        return [];
    }
    return [{
            code: "compact_summary_structure_weak",
            severity: "warning",
            message: `Compact summary is missing recommended Markdown heading(s): ${missing.join(", ")}.`,
        }];
}
function hasMarkdownHeading(text, heading) {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^#{1,6}\\s+${escaped}\\s*$`, "im").test(text);
}
