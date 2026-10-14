import type { ModelRecoveryDependencies } from "../recovery/ModelRecoveryContext.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import type { AgentLoopModelState } from "../model/AgentLoopModelState.js";

export type ModelPolicyServices = Pick<AgentLoopModelState,
  "currentMaxOutputTokens" | "currentMaxContextTokens" | "preRoutingMaxContextTokens" |
  "getReservedOutputTokens" | "getModelTokenLimits" | "budgetCalibrationFor" |
  "applyTokenCapsToRequest" | "updateTokenCaps" | "clearCalibration" | "recordTokenCalibration">;

/** Sidecar-local calculation ports. No persistence or authoritative message state. */
export type LoopServices = Readonly<Pick<ModelRecoveryDependencies,
  "config" | "requests" | "contextCompaction" | "contextRecovery" | "now" | "uuid"> & {
  budget: AgentTurnCapabilities["model"]["budget"];
  metadata: AgentTurnCapabilities["model"]["metadata"];
  modelPolicy?: Readonly<ModelPolicyServices>;
}>;
