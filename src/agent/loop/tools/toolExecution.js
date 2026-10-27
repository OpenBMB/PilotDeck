import { assertPilotDeckToolResults } from "../../../tool/index.js";
import { waitForEventPump } from "../../stream/eventPump.js";
import { emitSubagentHeartbeats, updateSubagentStatusFromEvent, } from "../../stream/subagentStatus.js";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";
import { isTerminalToolError } from "../../status/agentLoopStatus.js";
import { AgentLoopResultUnknownError, isAgentLoopResultUnknownError } from "../../modules/transport/operationLedger.js";
import { logLoopCatch } from "../catchLogging.js";
import { applyTrustedPlanModeResults } from "../plugins/builtin/hostAdapters.js";
import { consumeTrustedPlanModeRequest } from "../../../tool/builtin/planMode.js";
export class ToolExecution {
    toolPort;
    now;
    events;
    observer;
    config;
    constructor(toolPort, now, events, observer, config) {
        this.toolPort = toolPort;
        this.now = now;
        this.events = events;
        this.observer = observer;
        this.config = config;
    }
    /**
     * 工具端口负责批量执行；本层每 500ms 等待/取出缓冲事件，并补充子代理心跳。
     * 批次结束后排空尾部事件、通知结果观察者，再交回主循环进行消息投影。
     */
    async *executeToolsWithEventPump(toolCalls, context, input, onCompleted) {
        const activeSubagents = new Map();
        let results;
        let error;
        let settled = false;
        const execution = this.toolPort.executeAll(toolCalls, context, input)
            .then((value) => {
            try {
                assertPilotDeckToolResults(value, toolCalls);
            }
            catch {
                throw new AgentLoopResultUnknownError("ToolPort returned an invalid tool result after dispatch.");
            }
            results = value;
        }).catch((err) => {
            logLoopCatch("agent-loop:tool-execution-rejected", err, rejectionLogLevel(input), {
                sessionId: input.sessionId, turnId: input.turnId, runId: input.runId,
            });
            error = err;
        })
            .finally(() => {
            settled = true;
        });
        try {
            while (!settled) {
                await waitForEventPump(execution);
                yield* this.drainToolEventBufferForSubagentStatus(input, activeSubagents);
                if (!settled) {
                    yield* emitSubagentHeartbeats(input, activeSubagents, this.now);
                }
            }
            // 完成与最后一条进度事件可能同时到达；先排空尾部事件，再处理错误或通知结果观察者。
            yield* this.drainToolEventBufferForSubagentStatus(input, activeSubagents);
            if (error)
                throw error;
            const completed = results ?? [];
            // Consume host-local builtin authority before observers/plugins clone results.
            if (this.config) {
                for (const mode of applyTrustedPlanModeResults(this.config, completed)) {
                    yield { type: "mode_change_requested", sessionId: input.sessionId, turnId: input.turnId, mode };
                }
            }
            try {
                await this.observer?.onToolResults({
                    sessionId: input.sessionId,
                    turnId: input.turnId,
                    results: structuredClone(completed),
                });
            }
            catch (failure) {
                logLoopCatch("agent-loop:tool-execution", failure, "warn", { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId });
                if (isAgentLoopResultUnknownError(failure))
                    throw failure;
                RuntimeObservation.current()?.record("diagnostic", "tool.result-observer.failed", {
                    error: failure instanceof Error ? failure.message : String(failure),
                });
            }
            return completed;
        }
        finally {
            // Closing the event stream does not cancel or drain an already started tool.
            await execution;
            if (isTerminalToolError(error) || isAgentLoopResultUnknownError(error))
                throw error;
            if (results)
                onCompleted?.(results);
        }
    }
    /** 转发原始工具事件，同时维护活跃子代理集合并生成相应的状态事件。 */
    *drainToolEventBufferForSubagentStatus(input, activeSubagents) {
        const events = this.events?.drain?.() ?? [];
        for (const event of events) {
            const statusEvent = updateSubagentStatusFromEvent(input, activeSubagents, event, this.now);
            yield event;
            if (statusEvent) {
                yield statusEvent;
            }
        }
    }
}
function rejectionLogLevel(input) {
    try {
        return input.abortSignal?.aborted ? "debug" : "warn";
    }
    catch {
        // Diagnostic selection must not change the execution result.
        return "warn";
    }
}
export function readRequestedMode(value) {
    return consumeTrustedPlanModeRequest(value);
}
export function isPermissionMode(value) {
    return (value === "default" ||
        value === "plan" ||
        value === "bypassPermissions");
}
