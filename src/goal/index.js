export { GoalConflictError } from "./protocol/errors.js";
export { GOAL_PROJECTION_NAME, createGoalProjectionDefinition, createGoalStateSnapshot, parseGoalStateSnapshot } from "./projection/GoalProjection.js";
export { NativeGoalRuntime, createNativeGoalRuntime } from "./runtime/NativeGoalRuntime.js";
