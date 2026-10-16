import { findToolLifecycleBlock } from "../../lifecycleDispatch.js";
/** 内置恢复策略按职责注册；共享的计量/临时提示上下文只在启用恢复时创建。 */
import { agentError } from "../../../protocol/errors.js";
import { createToolErrorLoopStatus } from "../../../status/agentLoopStatus.js";
import { LargeFileRepair, type LargeFileRepairDecision } from "../../recovery/LargeFileRepair.js";
import { ModelRecoveryContext, type ModelRecoveryDependencies } from "../../recovery/ModelRecoveryContext.js";
import { responseIntegrity } from "../../recovery/responseIntegrity.js";
import { outputBeforeCommit } from "../../recovery/outputBeforeCommit.js";
import { outputBeforeStop } from "../../recovery/outputBeforeStop.js";
import { modelErrorRecovery } from "../../recovery/modelErrorRecovery.js";
import { ToolFailureRecovery, CIRCUIT_BREAKER_GRACE_PROMPT } from "../../recovery/toolFailureRecovery.js";
import type { RecoveryFrame } from "../../recovery/types.js";
import { proceed, type PolicyHandler, type PolicyFrame } from "../internal.js";

import type { LoopPlugin, LoopPluginInstance, LoopStage } from "../protocol.js";
import { policyHook, calculationFrame, candidateSources } from "./policyPlugin.js";

export function createRecoveryPolicies(ids: ReadonlySet<string>, dependencies: ModelRecoveryDependencies): LoopPlugin[] {
  const recoveryIds = ["pilotdeck.response-integrity", "pilotdeck.output-recovery", "pilotdeck.model-recovery", "pilotdeck.large-file-repair", "pilotdeck.tool-recovery"];
  if (!recoveryIds.some(id => ids.has(id))) return [];
  const env = new ModelRecoveryContext(dependencies);
  const repair = ids.has("pilotdeck.large-file-repair") ? new LargeFileRepair() : undefined;
  let pendingRepair: LargeFileRepairDecision | undefined;
  const policies: LoopPlugin[] = [];
  const add = (definition: { id: string; hooks: Partial<Record<LoopStage, PolicyHandler>>; prepareResults?: (results: import("../../../../tool/index.js").PilotDeckToolResult[], frame: PolicyFrame) => import("../../../../tool/index.js").PilotDeckToolResult[] }) => {
    const hooks: NonNullable<LoopPluginInstance["hooks"]> = {};
    for (const [stage, handler] of Object.entries(definition.hooks)) (hooks as Record<string, unknown>)[stage] = policyHook(stage as LoopStage, handler!);
    if (definition.prepareResults) hooks.beforeToolCommit = view => ({ effects: [{ type: "toolResults", results: definition.prepareResults!(structuredClone(view.results) as never, calculationFrame(view)) }] });
    if (!policies.length) hooks.requestConsumed = view => {
      const messages = env.consumePrompts(calculationFrame(view).messages);
      return { effects: [{ type: "replaceContext", messages, sources: candidateSources(messages) }] };
    };
    policies.push({ id: definition.id, apiVersion: 2, create: () => ({ hooks, order: definition.id === "pilotdeck.large-file-repair" ? { beforeToolCommit: { after: ["pilotdeck.tool-recovery"] } } : undefined }) });
  };
  if (ids.has("pilotdeck.response-integrity")) add({ id: "pilotdeck.response-integrity", hooks: {
    beforeMessageCommit: frame => responseIntegrity(env, frame as RecoveryFrame),
  } });
  if (ids.has("pilotdeck.output-recovery")) add({ id: "pilotdeck.output-recovery", hooks: {
    beforeMessageCommit: frame => outputBeforeCommit(env, frame as RecoveryFrame, repair),
    beforeStop: frame => outputBeforeStop(env, frame as RecoveryFrame),
  } });
  if (ids.has("pilotdeck.model-recovery")) add({ id: "pilotdeck.model-recovery", hooks: {
    modelError: frame => modelErrorRecovery(env, frame as RecoveryFrame),
  } });
  if (repair) add({ id: "pilotdeck.large-file-repair", hooks: {
    async *beforeMessageCommit(frame) {
      if (!ids.has("pilotdeck.output-recovery") && frame.assembled?.hasRepairedToolCalls) {
        const decision = repair.recoverFromRepairedTruncation(frame.toolCalls ?? []);
        if (decision) return yield* env.applyRepairDecision(frame.input, frame.messages, frame.finalMessage, decision, repair.recommendedMaxOutputTokens, { stripCurrentAssistant: false });
      }
      return proceed(frame);
    },
    async *afterToolCommit(frame) {
      const results = frame.results ?? [];
      const decision = pendingRepair ?? (!findToolLifecycleBlock(results) && results.length > 0 && results.every(r => r.type === "error" && r.error.code === "invalid_tool_input") && repair.hasPendingRepair ? repair.onInvalidToolInput() : undefined);
      pendingRepair = undefined;
      if (decision) return yield* env.applyRepairDecision(frame.input, frame.messages, frame.finalMessage, decision, repair.recommendedMaxOutputTokens);
      return proceed(frame);
    },
    async *beforeStop(frame) {
      const decision = repair.onNoToolCalls();
      if (decision) return yield* env.applyRepairDecision(frame.input, frame.messages, frame.finalMessage, decision, repair.recommendedMaxOutputTokens);
      return proceed(frame);
    },
  }, prepareResults(results, frame) {
    pendingRepair = repair.analyzeToolResults(results, {
      outputTruncated: frame.assembled?.finishReason === "length" || frame.assembled?.hasRepairedToolCalls === true,
      repairedToolCalls: frame.assembled?.hasRepairedToolCalls === true,
      finishReason: frame.assembled?.finishReason,
    });
    return results;
  } });
  if (ids.has("pilotdeck.tool-recovery")) {
    const tools = new ToolFailureRecovery();
    add({ id: "pilotdeck.tool-recovery", prepareResults: results => tools.annotate(results), hooks: {
      async *afterToolCommit(frame) {
        const results = frame.results ?? [];
        if (results.length > 0 && results.every(r => r.type === "error" && r.error.code === "invalid_tool_input")) {
          const action = tools.observeInvalid(results);
          if (action === "prompt") {
            const messages = env.appendPrompt(frame.messages, CIRCUIT_BREAKER_GRACE_PROMPT, "circuit_breaker_grace");
            yield { type: "turn_continued", sessionId: frame.input.turn.sessionId, turnId: frame.input.turn.turnId, reason: "model_error" };
            return { type: "retry", messages, finalMessage: frame.finalMessage };
          }
          if (action === "stop") {
            const error = agentError("agent_tool_error_loop", `Terminated: ${tools.repeatedInvalidCount} consecutive turns with identical tool input validation failures (same tool + same error). The model appears stuck in a loop.`, undefined, "The model is repeatedly producing invalid tool calls. Consider switching to a more capable model via settings.");
            yield await env.emitStatus(createToolErrorLoopStatus({ error, repeatedFailures: tools.repeatedInvalidCount }));
            return { type: "stop", messages: frame.messages, finalMessage: frame.finalMessage,
              termination: env.termination({ type: "error", stopReason: "tool_error", finalMessage: frame.finalMessage, includeStructuredOutput: true, errors: [error] }), captureErrored: true, failure: error };
          }
        } else { tools.resetAfterNonInvalidBatch(results); env.state.resetAfterToolProgress(); }
        return proceed(frame);
      },
    } });
  }
  // All policies in this run share one transient prompt owner, consumed once.
  return policies;
}
