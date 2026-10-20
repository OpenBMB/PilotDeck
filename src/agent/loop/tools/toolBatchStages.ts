/** 工具阶段组合；取消和最终停止边界由 AgentLoop 明确处理。 */
import type { CanonicalMessage, CanonicalToolCall } from "../../../model/index.js";
import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentPermissionDenial } from "../../protocol/result.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import { isTerminalToolError } from "../../status/agentLoopStatus.js";
import type { AgentEventPump } from "../../stream/eventPump.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import type { AgentTurnContextPort } from "../AgentTurnCapabilities.js";
import { LoopPluginError, type LoopPluginRuntime } from "../plugins/LoopPluginRuntime.js";
import type { ToolContextPort } from "../ToolContextPort.js";
import { applyToolResultMessages } from "./applyToolResultMessages.js";
import { createMissingToolResult, ensureToolResultPairing } from "./ensureToolResultPairing.js";
import { collectPermissionDenials, projectToolResults } from "./projectToolResults.js";
import type { RecoveryOutcome } from "../recovery/types.js";
import type { ModelResponseOutcome } from "../model/streamModelResponse.js";
import { type ToolExecution, type ToolBatchExecution } from "./toolExecution.js";
import { appendLoopContext, persistLoopMessage } from "../../runtime/context/loopContext.js";
import { isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { logLoopCatch } from "../catchLogging.js";

type ToolResponse = Pick<ModelResponseOutcome["assembled"], "finishReason" | "hasRepairedToolCalls">;
type ToolStageState = {
  messages: CanonicalMessage[];
  finalMessage?: CanonicalMessage;
  permissionDenials: AgentPermissionDenial[];
  structuredOutput: unknown;
};
export type ToolCommitOutcome = RecoveryOutcome & Pick<ToolStageState, "permissionDenials" | "structuredOutput">;

/** 保留原 try/catch：上下文构造与执行错误均在此转换，终止错误仍抛出。 */
export async function* executeToolBatch(
  dependencies: {
    contextBuilder: ToolContextPort;
    tools: Pick<ToolExecution, "executeToolsWithEventPump">;
    config: Pick<AgentRuntimeConfig, "cwd" | "permissionMode">;
    now: () => Date;
    onCompleted?: (results: PilotDeckToolResult[]) => void;
  },
  input: AgentLoopInput, toolCalls: CanonicalToolCall[], assembled: ToolResponse, execution: ToolBatchExecution,
): AsyncGenerator<AgentEvent, PilotDeckToolResult[], unknown> {
  let results: PilotDeckToolResult[];
  try {
    const toolContext = dependencies.contextBuilder.build(input);
    if (assembled.finishReason === "length" || assembled.hasRepairedToolCalls) {
      toolContext.outputTruncated = true;
    }
    results = yield* dependencies.tools.executeToolsWithEventPump(
      toolCalls,
      toolContext,
      execution,
      dependencies.onCompleted,
    );
  } catch (error) {
    logLoopCatch("agent-loop:tool-batch", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
    if (isTerminalToolError(error) || isAgentLoopResultUnknownError(error)) throw error;
    results = toolCalls.map((call) =>
      createMissingToolResult(
        call,
        dependencies.now,
        error instanceof Error ? error.message : String(error),
        { cwd: dependencies.config.cwd, permissionMode: dependencies.config.permissionMode },
      ),
    );
  }
  return results;
}

/** 执行后取消检查通过才进入：结果保存成功后才应用恢复决策。 */
export async function* commitToolBatch(
  dependencies: {
    config: Pick<AgentRuntimeConfig, "cwd" | "permissionMode">;
    now: () => Date;
    eventPump: Pick<AgentEventPump, "drainEventBuffer">;
    contextToolResults?: Required<Pick<AgentTurnContextPort, "applyToolResults">>;
  },
  input: AgentLoopInput, state: ToolStageState, toolCalls: CanonicalToolCall[], results: PilotDeckToolResult[],
  assembled: ModelResponseOutcome["assembled"], recovery: Pick<LoopPluginRuntime, "dispatch" | "stop">,
): AsyncGenerator<AgentEvent, ToolCommitOutcome, unknown> {
  let { messages, finalMessage, permissionDenials, structuredOutput } = state;
  yield* dependencies.eventPump.drainEventBuffer();

  // 每个调用都需对应结果；缺失项补成错误，再进行重复失败检测和大文件修复分析。
  const pairedResults = ensureToolResultPairing(
    toolCalls,
    results,
    dependencies.now,
    "Tool execution did not produce a result.",
    { cwd: dependencies.config.cwd, permissionMode: dependencies.config.permissionMode },
  );
  const toolBatch = { results: pairedResults };
  const frame = { input, messages, finalMessage, results: toolBatch.results, assembled, toolCalls };
  let beforeCommit: RecoveryOutcome;
  try { beforeCommit = yield* recovery.dispatch("beforeToolCommit", frame); }
  catch (error) {
    logLoopCatch("agent-loop:before-tool-commit", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
    if (!(error instanceof LoopPluginError)) throw error;
    // 工具已执行；策略异常必须先保存原始结果，不能留下悬空的 tool_call。
    frame.results = toolBatch.results;
    beforeCommit = recovery.stop(frame, error.message);
  }
  messages = beforeCommit.messages; finalMessage = beforeCommit.finalMessage;
  // Already-executed tools must be committed before honoring a stop/retry decision.
  const preparedResults = frame.results;
  toolBatch.results = preparedResults;
  permissionDenials = [...permissionDenials, ...collectPermissionDenials(preparedResults)];
  // 原始结果用于权限汇总、模式切换和实时事件；模型看到的是下方投影后的消息。
  for (const result of preparedResults) {
    if (input.execution?.abortSignal?.aborted) continue;
    yield { type: "tool_result", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
  }

  messages = yield* applyToolResultMessages(input, messages, preparedResults, dependencies.contextToolResults);

  if (beforeCommit.type !== "proceed") return { ...beforeCommit, messages, finalMessage, permissionDenials, structuredOutput };
  const committedFrame = { input, messages, finalMessage, structuredOutput, results: toolBatch.results };
  const recovered = yield* recovery.dispatch("afterToolCommit", committedFrame);
  return { ...recovered, permissionDenials, structuredOutput: committedFrame.structuredOutput };
}

/** 模型错误中已经提交的调用必须补齐结果；任何恢复插件运行前都保持消息配对。 */
export async function* commitInterruptedToolResults(input: AgentLoopInput, messages: CanonicalMessage[], calls: CanonicalToolCall[], now: () => Date,
  context: { cwd: string; permissionMode: AgentRuntimeConfig["permissionMode"] }): AsyncGenerator<AgentEvent, void, unknown> {
  const projected = projectToolResults(calls.map(call => createMissingToolResult(call, now, "Model error interrupted tool execution.", context)));
  for (const message of projected) {
    await persistLoopMessage(input, message);
    messages = appendLoopContext(input, messages, [message], "M16.interrupted-pairs");
    yield { type: "tool_results_projected", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: messages[messages.length - 1] };
  }
}
