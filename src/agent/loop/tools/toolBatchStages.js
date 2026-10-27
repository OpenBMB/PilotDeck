import { isTerminalToolError } from "../../status/agentLoopStatus.js";
import { LoopPluginError } from "../plugins/LoopPluginRuntime.js";
import { applyToolResultMessages } from "./applyToolResultMessages.js";
import { createMissingToolResult, ensureToolResultPairing } from "./ensureToolResultPairing.js";
import { collectPermissionDenials, projectToolResults } from "./projectToolResults.js";
import { appendLoopContext, persistLoopMessage } from "../../runtime/context/loopContext.js";
import { isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { logLoopCatch } from "../catchLogging.js";
/** 保留原 try/catch：上下文构造与执行错误均在此转换，终止错误仍抛出。 */
export async function* executeToolBatch(dependencies, input, toolCalls, assembled, execution) {
    let results;
    try {
        const toolContext = dependencies.contextBuilder.build(input);
        if (assembled.finishReason === "length" || assembled.hasRepairedToolCalls) {
            toolContext.outputTruncated = true;
        }
        results = yield* dependencies.tools.executeToolsWithEventPump(toolCalls, toolContext, execution, dependencies.onCompleted);
    }
    catch (error) {
        logLoopCatch("agent-loop:tool-batch", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
        if (isTerminalToolError(error) || isAgentLoopResultUnknownError(error))
            throw error;
        results = toolCalls.map((call) => createMissingToolResult(call, dependencies.now, error instanceof Error ? error.message : String(error), { cwd: dependencies.config.cwd, permissionMode: dependencies.config.permissionMode }));
    }
    return results;
}
/** 执行后取消检查通过才进入：结果保存成功后才应用恢复决策。 */
export async function* commitToolBatch(dependencies, input, state, toolCalls, results, assembled, recovery) {
    let { messages, finalMessage, permissionDenials, structuredOutput } = state;
    yield* dependencies.eventPump.drainEventBuffer();
    // 每个调用都需对应结果；缺失项补成错误，再进行重复失败检测和大文件修复分析。
    const pairedResults = ensureToolResultPairing(toolCalls, results, dependencies.now, "Tool execution did not produce a result.", { cwd: dependencies.config.cwd, permissionMode: dependencies.config.permissionMode });
    const toolBatch = { results: pairedResults };
    const frame = { input, messages, finalMessage, results: toolBatch.results, assembled, toolCalls };
    let beforeCommit;
    try {
        beforeCommit = yield* recovery.dispatch("beforeToolCommit", frame);
    }
    catch (error) {
        logLoopCatch("agent-loop:before-tool-commit", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId });
        if (!(error instanceof LoopPluginError))
            throw error;
        // 工具已执行；策略异常必须先保存原始结果，不能留下悬空的 tool_call。
        frame.results = toolBatch.results;
        beforeCommit = recovery.stop(frame, error.message);
    }
    messages = beforeCommit.messages;
    finalMessage = beforeCommit.finalMessage;
    // Already-executed tools must be committed before honoring a stop/retry decision.
    const preparedResults = frame.results;
    toolBatch.results = preparedResults;
    permissionDenials = [...permissionDenials, ...collectPermissionDenials(preparedResults)];
    // 原始结果用于权限汇总、模式切换和实时事件；模型看到的是下方投影后的消息。
    for (const result of preparedResults) {
        if (input.execution?.abortSignal?.aborted)
            continue;
        yield { type: "tool_result", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
    }
    messages = yield* applyToolResultMessages(input, messages, preparedResults, dependencies.contextToolResults);
    if (beforeCommit.type !== "proceed")
        return { ...beforeCommit, messages, finalMessage, permissionDenials, structuredOutput };
    const committedFrame = { input, messages, finalMessage, structuredOutput, results: toolBatch.results };
    const recovered = yield* recovery.dispatch("afterToolCommit", committedFrame);
    return { ...recovered, permissionDenials, structuredOutput: committedFrame.structuredOutput };
}
/** 模型错误中已经提交的调用必须补齐结果；任何恢复插件运行前都保持消息配对。 */
export async function* commitInterruptedToolResults(input, messages, calls, now, context) {
    const projected = projectToolResults(calls.map(call => createMissingToolResult(call, now, "Model error interrupted tool execution.", context)));
    for (const message of projected) {
        await persistLoopMessage(input, message);
        messages = appendLoopContext(input, messages, [message], "M16.interrupted-pairs");
        yield { type: "tool_results_projected", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message: messages[messages.length - 1] };
    }
}
