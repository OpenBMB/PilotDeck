/** 工具批次执行与进度编排；文件状态和授权继续由宿主端口持有。 */
import { type CanonicalToolCall } from "../../../model/index.js";
import type { PilotDeckToolResult, PilotDeckToolRuntimeContext } from "../../../tool/index.js";
import type { AgentExecutionContext, ToolPort } from "../../modules/protocol.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { PermissionMode } from "../../../permission/index.js";
import { waitForEventPump } from "../../stream/eventPump.js";
import {
  emitSubagentHeartbeats,
  updateSubagentStatusFromEvent,
  type ActiveSubagentStatus,
} from "../../stream/subagentStatus.js";
import type { ToolResultObserver } from "../AgentTurnCapabilities.js";

/** 单批执行身份和控制信息，不包含消息、策略或宿主服务。 */
export type ToolBatchExecution = Pick<AgentExecutionContext, "sessionId" | "turnId" | "runId" | "operationDeadline" | "abortSignal">;

export class ToolExecution {
  constructor(
    private readonly toolPort: Pick<ToolPort, "executeAll">,
    private readonly now: () => Date,
    private readonly events?: { drain?: () => AgentEvent[] },
    private readonly observer?: ToolResultObserver,
  ) {}
  /**
   * 工具端口负责批量执行；本层每 500ms 等待/取出缓冲事件，并补充子代理心跳。
   * 批次结束后排空尾部事件、通知结果观察者，再交回主循环进行消息投影。
   */
  async *executeToolsWithEventPump(
    toolCalls: CanonicalToolCall[],
    context: PilotDeckToolRuntimeContext,
    input: ToolBatchExecution,
  ): AsyncGenerator<AgentEvent, PilotDeckToolResult[], unknown> {
    const activeSubagents = new Map<string, ActiveSubagentStatus>();
    let results: PilotDeckToolResult[] | undefined;
    let error: unknown;
    let settled = false;

    const execution = this.toolPort.executeAll(toolCalls, context, input)
      .then((value) => {
        results = value;
      }, (err) => {
        error = err;
      })
      .finally(() => {
        settled = true;
      });

    while (!settled) {
      await waitForEventPump(execution);
      yield* this.drainToolEventBufferForSubagentStatus(input, activeSubagents);
      if (!settled) {
        yield* emitSubagentHeartbeats(input, activeSubagents, this.now);
      }
    }

    // 完成与最后一条进度事件可能同时到达；先排空尾部事件，再处理错误或通知结果观察者。
    yield* this.drainToolEventBufferForSubagentStatus(input, activeSubagents);
    if (error) throw error;
    const completed = results ?? [];
    await this.observer?.onToolResults({
      sessionId: input.sessionId,
      turnId: input.turnId,
      results: completed,
    });
    return completed;
  }

  /** 转发原始工具事件，同时维护活跃子代理集合并生成相应的状态事件。 */
  *drainToolEventBufferForSubagentStatus(
    input: Pick<ToolBatchExecution, "sessionId" | "turnId">,
    activeSubagents: Map<string, ActiveSubagentStatus>,
  ): Generator<AgentEvent> {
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

export function readRequestedMode(value: unknown): PermissionMode | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const requestedMode = (value as Record<string, unknown>).requestedMode;
  return isPermissionMode(requestedMode) ? requestedMode : undefined;
}

export function isPermissionMode(value: unknown): value is PermissionMode {
  return (
    value === "default" ||
    value === "plan" ||
    value === "bypassPermissions"
  );
}
