import type { AgentEvent } from "../protocol/events.js";

const SUBAGENT_STATUS_HEARTBEAT_MS = 2_000;

export type ActiveSubagentStatus = {
  subagentId: string;
  subagentType?: string;
  startedAtMs: number;
  lastHeartbeatMs: number;
  currentToolCallId?: string;
  currentToolName?: string;
};

/** 将子代理工具事件映射到父 turn 的状态，并维护心跳所需的活动表。 */
export function updateSubagentStatusFromEvent(
  input: { sessionId: string; turnId: string },
  activeSubagents: Map<string, ActiveSubagentStatus>,
  event: AgentEvent,
  now: () => Date,
): AgentEvent | undefined {
  if (event.type === "subagent_started") {
    const nowMs = now().getTime();
    activeSubagents.set(event.subagentId, {
      subagentId: event.subagentId,
      subagentType: event.subagentType,
      startedAtMs: nowMs,
      lastHeartbeatMs: nowMs,
    });
    return undefined;
  }

  if (event.type === "subagent_completed") {
    activeSubagents.delete(event.subagentId);
    return undefined;
  }

  if (event.type !== "pre_tool_execute" && event.type !== "post_tool_execute") {
    return undefined;
  }

  const subagentId = subagentIdFromSessionId(event.sessionId);
  if (!subagentId) {
    return undefined;
  }

  const nowMs = now().getTime();
  const state = activeSubagents.get(subagentId) ?? {
    subagentId,
    startedAtMs: nowMs,
    lastHeartbeatMs: nowMs,
  };
  if (event.type === "pre_tool_execute") {
    state.currentToolCallId = event.toolCallId;
    state.currentToolName = event.toolName;
  } else {
    state.currentToolCallId = undefined;
    state.currentToolName = undefined;
  }
  state.lastHeartbeatMs = nowMs;
  activeSubagents.set(subagentId, state);

  return {
    type: "subagent_status",
    sessionId: input.sessionId,
    turnId: input.turnId,
    subagentId,
    subagentType: state.subagentType,
    status: event.type === "pre_tool_execute" ? "tool_started" : "tool_completed",
    toolCallId: event.toolCallId,
    toolName: event.toolName,
    ...(event.type === "post_tool_execute" ? { success: event.success } : {}),
    durationMs: Math.max(0, nowMs - state.startedAtMs),
  };
}

export function* emitSubagentHeartbeats(
  input: { sessionId: string; turnId: string },
  activeSubagents: Map<string, ActiveSubagentStatus>,
  now: () => Date,
): Generator<AgentEvent> {
  const nowMs = now().getTime();
  for (const state of activeSubagents.values()) {
    if (nowMs - state.lastHeartbeatMs < SUBAGENT_STATUS_HEARTBEAT_MS) {
      continue;
    }
    state.lastHeartbeatMs = nowMs;
    yield {
      type: "subagent_status",
      sessionId: input.sessionId,
      turnId: input.turnId,
      subagentId: state.subagentId,
      subagentType: state.subagentType,
      status: state.currentToolName ? "running" : "waiting_model",
      toolCallId: state.currentToolCallId,
      toolName: state.currentToolName,
      durationMs: Math.max(0, nowMs - state.startedAtMs),
    };
  }
}

function subagentIdFromSessionId(sessionId: string): string | undefined {
  const marker = "::sub::";
  const index = sessionId.lastIndexOf(marker);
  if (index < 0) return undefined;
  const subagentId = sessionId.slice(index + marker.length).trim();
  return subagentId.length > 0 ? subagentId : undefined;
}
