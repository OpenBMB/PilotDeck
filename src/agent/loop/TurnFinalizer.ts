/** 内核终态投影与通知；不决定停止、不拥有消息历史，也不完成宿主 Session。 */
import type { CanonicalMessage } from "../../model/index.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentTurnResult } from "../protocol/result.js";
import type { AgentLoopInput, AgentStatusMessage } from "./AgentLoopInput.js";
import type { AgentTurnCapabilities } from "./AgentTurnCapabilities.js";
import type { TurnStopOutcome, TurnTermination } from "./TurnStopOutcome.js";
import { collectToolCalls } from "./tools/collectToolCalls.js";
import { commitInterruptedToolResults } from "./tools/toolBatchStages.js";
import { readLoopContext } from "../runtime/context/loopContext.js";
import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { logLoopCatch } from "./catchLogging.js";

export type TurnResultOptions = Omit<AgentTurnResult, "sessionId" | "turnId" | "completedAt">;
export type TurnResultSnapshot = Pick<AgentTurnResult, "usage" | "permissionDenials" | "turns" | "startedAt" | "structuredOutput">;
export type TurnCompletion = { result: AgentTurnResult; messages: CanonicalMessage[] };

export class TurnFinalizer {
  constructor(
    private readonly input: AgentLoopInput,
    private readonly capture: AgentTurnCapabilities["contextCapture"],
    private readonly now: () => Date,
  ) { }

  /** 独立于完成流程调用，保留各分支原有的结果构造时点。 */
  createResult(options: TurnResultOptions, completedAt = this.now().toISOString()): AgentTurnResult {
    return {
      ...options,
      sessionId: this.input.turn.sessionId,
      turnId: this.input.turn.turnId,
      completedAt,
    };
  }

  /** 将停止说明与当前统计合并；不接管运行状态或改变停止时点。 */
  createStopResult(termination: TurnTermination, snapshot: TurnResultSnapshot): AgentTurnResult {
    const { includeStructuredOutput, completedAt, ...options } = termination;
    const { structuredOutput, ...statistics } = snapshot;
    return this.createResult({
      ...options,
      ...statistics,
      ...(includeStructuredOutput ? { structuredOutput } : {}),
    }, completedAt);
  }

  completeStop(outcome: TurnStopOutcome, snapshot: TurnResultSnapshot) {
    const result = this.createStopResult(outcome.termination, snapshot);
    return this.complete(result, outcome.messages, outcome.captureErrored, outcome.failure);
  }

  async status(status: AgentStatusMessage): Promise<AgentEvent> {
    await this.input.host?.status?.onAgentStatusMessage?.(status);
    return {
      type: "agent_status", sessionId: this.input.turn.sessionId,
      turnId: this.input.turn.turnId, event: status.event,
      ...(status.kind ? { kind: status.kind } : {}),
      ...(status.text ? { text: status.text } : {}),
      detail: status.detail
    };
  }

  /** capture 标记显式传入：空回复耗尽等兼容路径不能从 result.type 推导。 */
  async *complete(
    result: AgentTurnResult,
    messages: CanonicalMessage[],
    captureErrored: boolean,
    failure?: NonNullable<AgentTurnResult["errors"]>[number],
  ): AsyncGenerator<AgentEvent, TurnCompletion, unknown> {
    const { sessionId, turnId } = this.input.turn;
    const pending = new Map<string, ReturnType<typeof collectToolCalls>[number]>();
    for (const message of messages) {
      for (const call of collectToolCalls(message)) pending.set(call.id, call);
      for (const block of message.content) {
        if (block.type === "tool_result" || block.type === "tool_result_reference") pending.delete(block.toolCallId);
      }
    }
    if (pending.size) {
      yield* commitInterruptedToolResults(this.input, messages, [...pending.values()], this.now, { cwd: "", permissionMode: "default" });
      messages = readLoopContext(this.input)?.messages() ?? messages;
    }
    if (failure) yield { type: "turn_failed", sessionId, turnId, error: failure };
    try {
      await this.capture?.captureTurn({ sessionId, turnId, messages, errored: captureErrored });
    } catch (error) {
      logLoopCatch("agent-loop:turn-capture", error, "warn", { sessionId, turnId });
      // 附加捕获失败不改变已确定结果；持久化与其他必需回调不在此处吞错。
    }
    RuntimeObservation.current()?.record("lifecycle", "loop.finished", { resultType: result.type });
    yield { type: "turn_completed", sessionId, turnId, result };
    return { result, messages };
  }
}
