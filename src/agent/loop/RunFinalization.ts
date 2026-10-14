/** 从当前运行状态投影终态；不持有状态，也不决定各阶段的停止条件。 */
import { agentError } from "../protocol/errors.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentTurnResult } from "../protocol/result.js";
import { createLifecycleBlockedStatus } from "../status/agentLoopStatus.js";
import type { AgentStatusMessage } from "./AgentLoopInput.js";
import type { RunContext } from "./RunContext.js";
import type { TurnCompletion, TurnResultSnapshot } from "./TurnFinalizer.js";
import type { TurnStopOutcome } from "./TurnStopOutcome.js";

type ResultContext = {
  state: Pick<RunContext["state"], "messages" | "usage" | "permissionDenials" | "turnCount" | "finalMessage">
    & Partial<Pick<RunContext["state"], "structuredOutput">>;
  startedAt: string;
  finalizer: Pick<RunContext["finalizer"], "createResult">;
};
type CompletionContext = ResultContext & {
  finalizer: Pick<RunContext["finalizer"], "createResult" | "status" | "complete">;
};
type RunResultOptions = Pick<AgentTurnResult, "type" | "stopReason" | "errors"> & {
  turns?: number;
  includeStructuredOutput: boolean;
};

function resultSnapshot(run: Pick<ResultContext, "state" | "startedAt">): TurnResultSnapshot {
  return {
    usage: run.state.usage,
    permissionDenials: run.state.permissionDenials,
    turns: run.state.turnCount,
    startedAt: run.startedAt,
    structuredOutput: run.state.structuredOutput,
  };
}

/** 每次调用读取最新状态；结构化输出的属性存在性和轮次覆盖由调用方明确指定。 */
export function createRunResult(run: ResultContext, options: RunResultOptions): AgentTurnResult {
  const { includeStructuredOutput, turns, ...termination } = options;
  const { structuredOutput, ...statistics } = resultSnapshot(run);
  return run.finalizer.createResult({
    ...statistics,
    ...termination,
    turns: turns ?? statistics.turns,
    finalMessage: run.state.finalMessage,
    ...(includeStructuredOutput ? { structuredOutput } : {}),
  });
}

export function completeRunStop(
  run: Pick<ResultContext, "state" | "startedAt"> & { finalizer: Pick<RunContext["finalizer"], "completeStop"> },
  outcome: TurnStopOutcome,
) {
  return run.finalizer.completeStop(outcome, resultSnapshot(run));
}

export async function* completeAborted(
  run: CompletionContext,
  readAbortStatus?: () => AgentStatusMessage | undefined,
): AsyncGenerator<AgentEvent, TurnCompletion, unknown> {
  const result = createRunResult(run, {
    type: "aborted", stopReason: "aborted_streaming", includeStructuredOutput: false,
  });
  // 状态读取与回调必须在结果构造之后，保留原完成时间和预算快照时点。
  const status = readAbortStatus?.();
  if (status) yield await run.finalizer.status(status);
  return yield* run.finalizer.complete(result, run.state.messages, false);
}

export async function* completeLifecycleBlocked(
  run: CompletionContext,
  reason: string,
  stage: string,
): AsyncGenerator<AgentEvent, TurnCompletion, unknown> {
  const error = agentError("agent_unsupported_feature", reason);
  const result = createRunResult(run, {
    type: "error", stopReason: "tool_error", errors: [error], includeStructuredOutput: true,
  });
  yield await run.finalizer.status(createLifecycleBlockedStatus({ error, stage }));
  return yield* run.finalizer.complete(result, run.state.messages, true, error);
}
