import type { PilotDeckPlanTodoStateHandle } from "../../tool/protocol/types.js";

/**
 * Session-bound plan/todo capability consumed by the agent runtime.
 *
 * The port deliberately returns the existing tool-facing handle shape so the
 * request policy and tool adapters can consume it without owning persistence.
 */
export type PlanTodoPort = {
  forSession(sessionId: string): PilotDeckPlanTodoStateHandle;
};
