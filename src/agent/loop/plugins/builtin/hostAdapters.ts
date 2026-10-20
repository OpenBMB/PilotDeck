import type { LoopPlugin, LoopHandler, LoopStage, LoopAction } from "../protocol.js";
import type { ModelRecoveryDependencies } from "../../recovery/ModelRecoveryContext.js";
import { findLifecycleBlock, findToolLifecycleBlock } from "../../lifecycleDispatch.js";
import { readRequestedMode } from "../../tools/toolExecution.js";
import { createModelRequestFailedStatus, createLifecycleBlockedStatus } from "../../../status/agentLoopStatus.js";
import { agentError } from "../../../protocol/errors.js";
import { hostLifecycleHook } from "./hostLifecycleBinding.js";

export function hostAdapters(env: ModelRecoveryDependencies, ids: string[]): LoopPlugin[] {
  const lifecycle = (stage: LoopStage, event: Parameters<typeof env.lifecycle.dispatchLifecycle>[1], payload: (view: Parameters<LoopHandler<LoopStage>>[0]) => Record<string, unknown>): LoopHandler<LoopStage> => hostLifecycleHook(stage, async (view, input) => {
    const result = await env.lifecycle.dispatchLifecycle(input, event, structuredClone(payload(view)));
    const block = findLifecycleBlock(result);
    const action: LoopAction = { effects: result.messages.length ? [{ type: "appendContext", messages: result.messages }] : [] };
    if (event === "Stop") action.effects!.push({ type: "event", event: { type: "stop_requested", sessionId: view.sessionId, turnId: view.turnId } });
    if (block) {
      const error = agentError("agent_unsupported_feature", block.reason);
      const stage = event === "BeforeRequestPreparation" ? "before_request_preparation" : event === "Stop" ? "stop" : "post_model_invocation";
      action.effects!.push({ type: "status", status: createLifecycleBlockedStatus({ error, stage }) });
      if (event === "PostModelInvocation") {
        const content = view.response?.message.content.filter(b => b.type === "text") ?? [];
        if (content.some(b => b.text.trim())) action.effects!.unshift({ type: "commitMessage", message: { role: "assistant", content: structuredClone(content) as never } });
        else action.effects!.unshift({ type: "finalMessage" });
      }
      action.decision = { type: "stop", reason: block.reason, termination: { type: "error", stopReason: "tool_error", completedAt: env.now().toISOString(), errors: [error] } };
    }
    return action;
  });
  return [
    { id: "host.lifecycle", apiVersion: 2, create: () => ({
      order: { beforeRequest: { before: ids }, beforeComplete: { after: ids }, modelError: { after: ids } },
      hooks: {
        beforeRequest: lifecycle("beforeRequest", "BeforeRequestPreparation", v => ({ turnId: v.turnId, messages: v.messages })),
        instructionsLoaded: lifecycle("instructionsLoaded", "InstructionsLoaded", v => ({ hasSystemPrompt: !!v.request?.systemPrompt })),
        requestBuilt: lifecycle("requestBuilt", "PreModelRequest", v => ({ provider: v.request?.provider, model: v.request?.model })),
        afterInvocation: lifecycle("afterInvocation", "PostModelInvocation", v => ({ turnId: v.turnId, runId: v.runId, ...(v.accounting ? { accounting: v.accounting } : {}) })),
        modelError: hostLifecycleHook("modelError", async function* (v, input) {
          const failure = v.error ?? (v.response?.error ? { message: v.response.error.message, details: v.response.error } : undefined);
          if (!failure) return {};
          const message = failure.message;
          const hookError = failure.details ?? message;
          await env.lifecycle.dispatchLifecycle(input, "StopFailure", { error: hookError });
          yield { type: "event", event: { type: "stop_failure", sessionId: v.sessionId, turnId: v.turnId, error: message } };
          const error = agentError("agent_model_error", message, failure.details, failure.details?.userHint);
          const termination = { type: "error" as const, stopReason: "model_error" as const, completedAt: env.now().toISOString(), errors: [error], includeStructuredOutput: false };
          yield { type: "status", status: createModelRequestFailedStatus({ error, modelError: structuredClone(failure.details) as import("../../../../model/index.js").CanonicalModelError | undefined }) };
          return { decision: { type: "stop", reason: message, termination } };
        }),
        beforeComplete: lifecycle("beforeComplete", "Stop", v => ({ stopHookActive: false, lastAssistantMessage: v.finalMessage?.content.filter(b => b.type === "text").map(b => b.text).join("") ?? "" })),
      },
    }) },
    { id: "host.tool-results", apiVersion: 2, create: () => ({ order: { afterToolCommit: { before: ids } }, hooks: {
      afterToolCommit: async function* (view) {
        for (const result of view.results ?? []) {
          if (result.type === "success" && result.metadata?.structuredOutput) yield { type: "structuredOutput", value: result.data };
          const mode = readRequestedMode(result.type === "success" ? result.data : undefined);
          if (mode) {
            let effective = mode;
            if (mode === "plan" && env.config.permissionMode !== "plan") env.config.permissionModeBeforePlan = env.config.permissionMode;
            else if (env.config.permissionMode === "plan" && mode !== "plan" && env.config.permissionModeBeforePlan) {
              effective = env.config.permissionModeBeforePlan; env.config.permissionModeBeforePlan = undefined;
            }
            env.config.permissionMode = effective; env.config.permissionContext.mode = effective;
            yield { type: "event", event: { type: "mode_change_requested", sessionId: view.sessionId, turnId: view.turnId, mode: effective } };
          }
        }
        const block = findToolLifecycleBlock(view.results as never ?? []);
        if (block) {
          const error = agentError("agent_unsupported_feature", block.reason);
          yield { type: "status", status: createLifecycleBlockedStatus({ error, stage: "tool_lifecycle" }) };
          return { decision: { type: "stop", reason: block.reason, termination: { type: "error", stopReason: "tool_error", completedAt: env.now().toISOString(), errors: [error] } } };
        }
        return {};
      },
    } }) },
  ];
}
