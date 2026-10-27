import type { PilotDeckPlanTodoStateHandle } from "../protocol/types.js";

/**
 * Session-bound plan/todo capability consumed by the agent runtime.
 *
 * Domain-owned handle shapes are shared by request policy and tool adapters.
 */
export type PlanTodoPort = {
  forSession(sessionId: string): PilotDeckPlanTodoStateHandle;
};
