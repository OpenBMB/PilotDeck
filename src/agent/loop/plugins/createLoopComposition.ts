import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";
import { AgentLoopModelState } from "../model/AgentLoopModelState.js";
import { AgentLoopRequestBuilder } from "../model/AgentLoopRequestBuilder.js";
import { AgentLoopRequestPreparation } from "../model/AgentLoopRequestPreparation.js";
import { LifecycleDispatcher } from "../lifecycleDispatch.js";
import type { LoopPluginState } from "./protocol.js";
import { applyRunModeOverride } from "../../../plan-todo/runtime/runModePolicy.js";
import { applyAgentPermissionOverrides } from "../../turn/permissionOverrides.js";
import type { AgentLoopInput } from "../AgentLoopInput.js";
import { assembleLoopPlugins } from "./assembly.js";
import { expandedLoopPlugins } from "./config.js";
import { LoopPluginRuntime } from "./LoopPluginRuntime.js";
import type { LoopPlugin } from "./protocol.js";
import type { AgentEventPump } from "../../stream/eventPump.js";
import type { RunContext } from "../RunContext.js";
import type { TurnFinalizer } from "../TurnFinalizer.js";
import type { AgentStatusMessage } from "../AgentLoopInput.js";
import { parseAgentLoopModelSessionStateProjection } from "../../modules/transport/agentLoopModelStateProjection.js";
import type { ModelPolicyServices } from "./services.js";
import { SteerLifecycle } from "../../modules/steer/SteerLifecycle.js";

/** Product assembly owns policy services; the loop only invokes the resulting stages. */
export function createLoopComposition(config: AgentRuntimeConfig, capabilities: AgentTurnCapabilities, restored: LoopPluginState) {
  const enhanced = expandedLoopPlugins(config.agentLoop).some(p => p.id.startsWith("pilotdeck."));
  let signal: AbortSignal | undefined;
  let modelState: AgentLoopModelState | undefined;
  let modelPort: AgentLoopModelState | undefined;
  const activeModelState = () => {
    if (!enhanced) throw new Error("Model policy state is not enabled in minimal mode");
    if (!modelState) {
      const state = restored["pilotdeck.model-state"];
      if (state && state.version !== 1) throw new Error(`Unsupported model policy state version: ${state.version}`);
      modelState = new AgentLoopModelState(config, capabilities.model.metadata, parseAgentLoopModelSessionStateProjection(state?.value));
    }
    return modelPort ??= new Proxy(modelState, { get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (signal?.aborted && ["updateTokenCaps", "recordTokenCalibration", "clearCalibration"].includes(String(key))) return;
        return Reflect.apply(value, target, args);
      };
    } });
  };
  const modelReads = {
    currentMaxOutputTokens: (provider: string, model: string) => enhanced
      ? activeModelState().currentMaxOutputTokens(provider, model)
      : config.isSubagent && config.subagentModel ? undefined : config.maxOutputTokens,
    budgetCalibrationFor: (provider?: string, model?: string) => enhanced ? activeModelState().budgetCalibrationFor(provider, model) : undefined,
  };
  const lifecycle = new LifecycleDispatcher(config, capabilities.hooks.lifecycle);
  const requests = new AgentLoopRequestBuilder(config, {
    requestPolicy: capabilities.requestPolicy, contextPreparation: capabilities.contextPreparation,
    model: capabilities.model, modelState: modelReads, lifecycle, events: capabilities.events,
  });
  const preparation = new AgentLoopRequestPreparation(requests, capabilities.model.metadata, capabilities.model.execution, lifecycle);
  const modelPolicy = enhanced ? Object.freeze(Object.fromEntries([
    "currentMaxOutputTokens", "currentMaxContextTokens", "preRoutingMaxContextTokens", "getReservedOutputTokens",
    "getModelTokenLimits", "budgetCalibrationFor", "applyTokenCapsToRequest", "updateTokenCaps", "clearCalibration", "recordTokenCalibration",
  ].map(key => [key, (...args: unknown[]) => {
    const state = activeModelState();
    return Reflect.apply(Reflect.get(state, key), state, args);
  }]))) as unknown as Readonly<ModelPolicyServices> : undefined;
  return {
    preparation,
    runtime(external: readonly LoopPlugin[], state: LoopPluginState, run: RunContext["state"], finalizer: TurnFinalizer, eventPump: AgentEventPump, now: () => Date) {
      const iteration = { read: () => run.turnCount, advance: () => { run.turnCount++; } };
      const steer = new SteerLifecycle(iteration);
      const env = { config, get modelState() { return activeModelState(); }, lifecycle, requests, contextCompaction: capabilities.contextCompaction,
        contextRecovery: capabilities.contextRecovery, eventPump, now, uuid: () => capabilities.clock.uuid?.(),
        emitStatus: async (status: AgentStatusMessage) => ({ type: "loop_status" as const, status }) };
      return new LoopPluginRuntime({ now, emitStatus: status => finalizer.status(status), options: expandedLoopPlugins(config.agentLoop),
        beforeStage: { beforeRequest: frame => steer.beforeRequest(frame), beforeComplete: frame => steer.beforeComplete(frame) },
        services: Object.freeze({ config: structuredClone(config), requests, contextCompaction: capabilities.contextCompaction,
          contextRecovery: capabilities.contextRecovery, now, uuid: env.uuid, budget: capabilities.model.budget, metadata: capabilities.model.metadata, modelPolicy }),
        sync: frame => { run.messages = frame.messages; if ("finalMessage" in frame) run.finalMessage = frame.finalMessage; if (frame.structuredOutput !== undefined) run.structuredOutput = frame.structuredOutput; },
      }, assembleLoopPlugins(env, capabilities.model.budget, external), state, iteration);
    },
    begin(input: AgentLoopInput) {
      signal = input.execution?.abortSignal;
      modelState?.beginRun();
      applyRunModeOverride(config, input.policy?.runMode);
      applyAgentPermissionOverrides(config, input.policy ?? {});
    },
  };
}
