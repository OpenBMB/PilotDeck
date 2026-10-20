/** 压缩边界与替换消息的宿主持久化适配；失败必须交回主循环终止恢复。 */
import { COMPACTION_BUDGET_CONTRACT_ERROR_CODE, type CompactionResult } from "../../../context/index.js";
import { type CanonicalMessage } from "../../../model/index.js";
import type { AgentControlBoundaryTranscriptEntry } from "../../../session/transcript/TranscriptEntry.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import { type AgentTurnContextPort } from "../AgentTurnCapabilities.js";
import type { CommitReceipt } from "../../runtime/context/CommitReceipt.js";
import { isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { logLoopCatch } from "../catchLogging.js";

/**
 * 将压缩边界与替换消息交给宿主一起保存，并标记快照身份。
 * 持久化失败不能按普通估算失败忽略，否则内存上下文与可恢复历史会不一致。
 */
export async function persistCompactSnapshot(
  input: AgentLoopInput,
  compact: Extract<Awaited<ReturnType<NonNullable<AgentTurnContextPort["tryAutoCompact"]>>>, { type: "compacted" }>,
  operationId?: string,
): Promise<CommitReceipt | void> {
  if ((!input.host?.persistence?.onCompactPersisted && !input.host?.persistence?.commitCompaction) || !compact.result) {
    return;
  }
  const boundary: AgentControlBoundaryTranscriptEntry["boundary"] = {
    kind: "compact",
    subtype: "compact_boundary",
    compactMetadata: {
      compactionId: compact.result.compactionId,
      trigger: compact.result.trigger,
      preTokens: compact.result.preTokens,
      postTokens: compact.snapshot.tokens,
      messagesSummarized: compact.result.messagesSummarized,
      ...(compact.result.targetPostTokens !== undefined ? { targetTokens: compact.result.targetPostTokens } : {}),
      summaryGenerated: compactionSummaryGenerated(compact.result),
      checkpointMerged: compact.result.checkpointMerged ?? compact.result.cacheReset === true,
      finalRatio: compact.snapshot.ratio,
      extra: {
        tier: compact.tier,
        summarySucceeded: compactionSummarySucceeded(compact.result),
        ...(compact.result.cacheReset ? { cacheReset: true } : {}),
        ...(compact.error
          ? {
            finalBudgetTokens: compact.snapshot.maxContextTokens,
            finalUsedTokens: compact.snapshot.tokens,
            finalBudgetRatio: compact.snapshot.ratio,
          }
          : {}),
        ...(compact.error ? { error: compact.error } : {}),
      },
    },
  };
  try {
    markCompactReplacementMessages(compact.messages, compact.result.compactionId);
    const candidate = {
      boundary,
      messages: compact.messages,
    };
    if (operationId && input.host?.persistence?.commitCompaction) return await input.host.persistence.commitCompaction(candidate, operationId);
    await input.host?.persistence?.onCompactPersisted?.(candidate);
  } catch (error) {
    logLoopCatch("agent-loop:compaction-persist", error, "error", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId });
    if (isAgentLoopResultUnknownError(error)) throw error;
    throw new CompactionPersistenceError(error);
  }
}

/** 标记消息所属的压缩快照，供宿主区分历史追加消息与上下文替换消息。 */
function markCompactReplacementMessages(messages: CanonicalMessage[], compactionId: string): void {
  for (const message of messages) {
    message.metadata = {
      ...(message.metadata ?? {}),
      compactReplacement: true,
      compactSnapshotId: compactionId,
    };
  }
}

function compactionSummarySucceeded(result: CompactionResult): boolean {
  return result.error === undefined
    && result.summaryMessage !== undefined;
}

function compactionSummaryGenerated(result: CompactionResult): boolean {
  return result.summaryGenerated
    ?? result.summaryMessage !== undefined;
}


export function logAutoCompactFailure(
  stage: string,
  input: { sessionId: string; turnId: string },
  error: unknown,
): void {
  logLoopCatch("agent:auto-compact", error, "warn", { ...input, stage });
}

/** Persistence is durable state, unlike a best-effort compaction estimate. */
export class CompactionPersistenceError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "CompactionPersistenceError";
  }
}

function isCompactionPersistenceError(error: unknown): error is CompactionPersistenceError {
  return error instanceof CompactionPersistenceError;
}

export function isFatalCompactionError(error: unknown): boolean {
  return isCompactionPersistenceError(error)
    || (typeof error === "object" && error !== null
      && (error as { code?: unknown }).code === COMPACTION_BUDGET_CONTRACT_ERROR_CODE);
}
