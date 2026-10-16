import type { PolicyHandler, PolicyFrame } from "../internal.js";
import type { LoopEffect, LoopHandler, LoopSnapshot, LoopStage, DeepReadonly } from "../protocol.js";
import type { MessageRef, SourceMapping } from "../../../runtime/context/ContextStore.js";

const candidateOrigins = new WeakMap<CanonicalMessage, MessageRef>();
import type { CanonicalMessage } from "../../../../model/index.js";

export function candidateSources(messages: readonly CanonicalMessage[]): SourceMapping[] {
  return messages.flatMap((message, outputIndex) => {
    const source = candidateOrigins.get(message);
    return source ? [{ outputIndex, sources: [source] }] : [];
  });
}

/** Translate calculation results into the same commit effects used by installed plugins. */
export function policyHook(stage: LoopStage, handler: PolicyHandler): LoopHandler<LoopStage> {
  return async function* (view) {
    const frame = calculationFrame(view);
    const generator = handler(frame);
    let completed = false;
    try {
      while (true) {
        const next = await generator.next();
        if (next.done) {
          completed = true;
          const outcome = next.value;
          yield { type: "replaceContext", messages: outcome.messages, sources: candidateSources(outcome.messages) };
          yield { type: "finalMessage", message: outcome.finalMessage };
          if (stage === "requestRouted" && frame.request) yield { type: "request", request: frame.prepared?.request ?? frame.request };
          if (outcome.type === "stop") return { decision: { type: "stop", reason: outcome.failure?.message ?? "Policy completed", error: outcome.termination.type === "error", termination: outcome.termination, captureErrored: outcome.captureErrored } };
          if (outcome.type === "retry") return { decision: { type: "retry", reason: "model_error", advance: false, notify: false } };
          return {};
        }
        const effect = next.value;
        if (effect.type === "assistant_message") continue;
        if (effect.type === "loop_persist") yield { type: "commitMessage", message: effect.message };
        else if (effect.type === "loop_compact") yield { type: "compactResult", compact: effect.compact };
        else if (effect.type === "loop_status") yield { type: "status", status: effect.status };
        else yield { type: "event", event: effect } as LoopEffect;
      }
    } finally { if (!completed) await generator.return(undefined as never); }
  };
}

export function calculationFrame(view: DeepReadonly<LoopSnapshot>): PolicyFrame {
  const copy = structuredClone(view) as LoopSnapshot;
  copy.messages.forEach((message, index) => {
    const source = copy.context?.messages[index];
    if (source) candidateOrigins.set(message, { messageId: source.messageId, version: source.version });
  });
  return { ...copy, input: copy.input, assembled: copy.response, assistantMessage: copy.response?.message,
    toolCalls: copy.calls, decision: copy.route ?? (copy.prepared && { provider: copy.prepared.provider, model: copy.prepared.model }),
    routedMaxOutputTokens: copy.routedMaxOutputTokens ?? copy.prepared?.maxOutputTokens };
}
