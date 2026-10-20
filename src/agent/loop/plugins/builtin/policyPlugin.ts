import type { PolicyHandler, PolicyFrame } from "../internal.js";
import type { LoopEffect, LoopHandler, LoopSnapshot, LoopStage, DeepReadonly } from "../protocol.js";
import type { MessageRef, SourceMapping } from "../../../runtime/context/ContextStore.js";

const candidateOrigins = new WeakMap<CanonicalMessage, MessageRef>();
import type { CanonicalMessage } from "../../../../model/index.js";
const policyHandlers = new WeakSet<LoopHandler<LoopStage>>();
const policyCapabilities = new WeakMap<object, Pick<PolicyFrame, "prepared"> & {
  execution: PolicyFrame["input"]["execution"];
}>();

/** Only runtime-selected built-in policy snapshots receive local capabilities. */
export function bindPolicyCapabilities(view: LoopSnapshot, frame: PolicyFrame): void {
  policyCapabilities.set(view, { prepared: frame.prepared, execution: frame.input.execution });
}

export function isPolicyHandler(handler: LoopHandler<LoopStage>): boolean {
  return policyHandlers.has(handler);
}

export function candidateSources(messages: readonly CanonicalMessage[]): SourceMapping[] {
  return messages.flatMap((message, outputIndex) => {
    const source = candidateOrigins.get(message);
    return source ? [{ outputIndex, sources: [source] }] : [];
  });
}

/** Translate calculation results into the same commit effects used by installed plugins. */
export function policyHook(stage: LoopStage, handler: PolicyHandler): LoopHandler<LoopStage> {
  const hook: LoopHandler<LoopStage> = async function* (view) {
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
        if (effect.type === "loop_persist") {
          const saved = (yield { type: "commitMessage", message: effect.message }) as DeepReadonly<LoopSnapshot> | undefined;
          const message = saved?.messages.at(-1);
          if (message) {
            const confirmed = structuredClone(message) as CanonicalMessage;
            effect.message.role = confirmed.role;
            effect.message.content = confirmed.content;
            effect.message.metadata = confirmed.metadata;
            const source = saved?.context?.messages.at(-1);
            if (source) candidateOrigins.set(effect.message, { messageId: source.messageId, version: source.version });
          }
        }
        else if (effect.type === "loop_compact") {
          const saved = (yield { type: "compactResult", compact: effect.compact }) as DeepReadonly<LoopSnapshot> | undefined;
          if (saved) {
            // Retained policy windows must continue from the owner-confirmed replacement.
            const messages = structuredClone(saved.messages) as CanonicalMessage[];
            effect.compact.messages.splice(0, effect.compact.messages.length, ...messages);
            messages.forEach((message, index) => {
              const source = saved.context?.messages[index];
              if (source) candidateOrigins.set(message, { messageId: source.messageId, version: source.version });
            });
          }
        }
        else if (effect.type === "loop_status") yield { type: "status", status: effect.status };
        else yield { type: "event", event: effect } as LoopEffect;
      }
    } finally {
      if (!completed) {
        let next = await generator.return(undefined as never);
        while (!next.done) next = await generator.next();
      }
    }
  };
  policyHandlers.add(hook);
  return hook;
}

export function calculationFrame(view: DeepReadonly<LoopSnapshot>): PolicyFrame {
  const copy = structuredClone(view) as LoopSnapshot;
  const capabilities = policyCapabilities.get(view);
  if (copy.prepared && capabilities?.prepared) {
    copy.prepared = { ...capabilities.prepared, ...copy.prepared };
  }
  copy.messages.forEach((message, index) => {
    const source = copy.context?.messages[index];
    if (source) candidateOrigins.set(message, { messageId: source.messageId, version: source.version });
  });
  return { ...copy, input: { ...copy.input, ...(capabilities?.execution ? { execution: {
    ...capabilities.execution, identity: capabilities.execution.identity && { ...capabilities.execution.identity },
  } } : {}) }, assembled: copy.response, assistantMessage: copy.response?.message,
    toolCalls: copy.calls, decision: copy.route ?? (copy.prepared && { provider: copy.prepared.provider, model: copy.prepared.model }),
    routedMaxOutputTokens: copy.routedMaxOutputTokens ?? copy.prepared?.maxOutputTokens };
}
