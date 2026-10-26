import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { AgentLoopPolicy } from "../../loop/AgentLoopInput.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import { consumeTrustedPlanModeRequest } from "../../../tool/builtin/planMode.js";

/**
 * Host-owned live permission-mode state for an external AgentLoop runner.
 *
 * The sidecar can request a mode transition only by returning a successful
 * host-executed capability result. Keeping the state beside the runner makes
 * later host permission/capability/lifecycle callbacks observe the same mode
 * as the AgentLoop kernel without granting authority to a wire payload.
 */
export class HostPermissionModeState {
  constructor(private readonly config: AgentRuntimeConfig) {}

  applyTurnInput(input: Pick<AgentLoopPolicy, "permissionMode" | "basePermissionMode">): void {
    const requestedMode = input.permissionMode;
    if (!requestedMode) return;
    applyPermissionModeTransition(this.config, requestedMode, {
      planBase: input.basePermissionMode,
    });
  }

  applyCapabilityResults(results: readonly PilotDeckToolResult[]): void {
    for (const result of results) {
      if (result.type !== "success") continue;
      this.applyRequestedMode(result.data);
    }
  }

  private applyRequestedMode(value: unknown): void {
    applyTrustedPlanModeResult(this.config, value);
  }
}

/**
 * W3-owned trusted plan-mode transition. Native and sidecar callers must
 * pass the original builtin result data here before cloning or observation.
 * The WeakMap token is consumed exactly once by this function.
 */
export function applyTrustedPlanModeResult(
  config: AgentRuntimeConfig,
  value: unknown,
): AgentRuntimeConfig["permissionMode"] | undefined {
  const requestedMode = consumeTrustedPlanModeRequest(value);
  if (!requestedMode) return undefined;

  return applyPermissionModeTransition(config, requestedMode, { restorePlanBase: true });
}

/** Apply an already-authenticated mode request to the live host config. */
export function applyPermissionModeTransition(
  config: AgentRuntimeConfig,
  requestedMode: AgentRuntimeConfig["permissionMode"],
  options: {
    /** Trusted builtin exit may restore the saved mode; turn input never does. */
    restorePlanBase?: boolean;
    /** Explicit turn policy can supply the base for a newly entered plan cycle. */
    planBase?: AgentRuntimeConfig["permissionMode"];
  } = {},
): AgentRuntimeConfig["permissionMode"] {
  let effectiveMode = requestedMode;
  if (requestedMode === "plan" && config.permissionMode !== "plan") {
    config.permissionModeBeforePlan = options.planBase ?? config.permissionMode;
  } else if (options.restorePlanBase && config.permissionMode === "plan" && requestedMode === "default") {
    effectiveMode = config.permissionModeBeforePlan ?? requestedMode;
  }
  // A direct authenticated turn choice is a new policy selection. It must not
  // inherit a saved base from an older plan cycle.
  if (requestedMode !== "plan") config.permissionModeBeforePlan = undefined;
  config.permissionMode = effectiveMode;
  config.permissionContext.mode = effectiveMode;
  return effectiveMode;
}

/**
 * Sidecar capability-result observer owned by host composition. Keeping this
 * adapter outside transport prevents Module Protocol dispatch from owning
 * permission-mode lifecycle state.
 */
export function createHostPermissionModeResultObserver(
  state: HostPermissionModeState,
): { onCapabilityResults(results: readonly PilotDeckToolResult[]): void } {
  return {
    onCapabilityResults(results) {
      state.applyCapabilityResults(results);
    },
  };
}
