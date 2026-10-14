import { randomUUID } from "node:crypto";
import { countTokens } from "../../../context/index.js";
import type { CanonicalUsage } from "../../../model/index.js";
import { invocationAccounting, type ModelInvocationAccounting } from "../../../model/protocol/accounting.js";
import type { ModelInvokerPort, PreparedModelInvocation } from "../protocol.js";

type Estimate = (usage: CanonicalUsage | undefined, provider: string, model: string) => number | undefined | Promise<number | undefined>;
/** 旧端口和直连模型的单次账单适配；状态随 prepared 生命周期释放。 */
export function withInvocationAccounting(delegate: ModelInvokerPort, estimate?: Estimate): ModelInvokerPort {
  const snapshots = new WeakMap<PreparedModelInvocation, Map<string, ModelInvocationAccounting>>();
  return {
    ...delegate,
    prepare: delegate.prepare.bind(delegate),
    validateSelection: delegate.validateSelection?.bind(delegate),
    async *stream(input) {
      const id = input.context.invocationId ?? `${input.context.runId}:${randomUUID()}`;
      input.context.invocationId = id;
      let usage: CanonicalUsage | undefined;
      let provider = input.prepared.provider, model = input.prepared.model;
      let failed = false;
      let completed = false;
      const content: string[] = [];
      try {
        for await (const event of delegate.stream(input)) {
          if (event.type === "request_started") { provider = event.provider; model = event.model; }
          if (event.type === "usage") usage = event.usage;
          if (event.type === "error") failed = true;
          if (event.type === "text_delta" || event.type === "thinking_delta") content.push(event.text);
          if (event.type === "tool_call_end") content.push(JSON.stringify(event.toolCall.input ?? {}));
          yield event;
        }
        completed = true;
      } catch (error) { failed = true; throw error; }
      finally {
        const native = await delegate.settleInvocation?.(input);
        let accounting = native;
        if (!accounting) {
          const reported = usage && Object.values(usage).some(v => typeof v === "number" && Number.isFinite(v) && v >= 0);
          if (!reported) {
            const inputTokens = countTokens(JSON.stringify(input.prepared.request.messages));
            const outputTokens = countTokens(content.join("\n"));
            usage = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
          }
          const providerCost = usage?.nativeCost;
          const nativeCost = typeof providerCost === "number" && Number.isFinite(providerCost) && providerCost >= 0;
          const cost = nativeCost ? providerCost : await estimate?.(usage, provider, model);
          const costUsd = typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? cost : undefined;
          accounting = invocationAccounting(id, [{ attemptId: `${id}:single`, provider, model,
            status: input.context.abortSignal?.aborted ? "cancelled" : failed ? "failed" : completed ? "completed" : "cancelled",
            usage, usageSource: reported ? "provider" : "estimated", costUsd,
            costSource: nativeCost ? "provider_reported" : costUsd === undefined ? "unknown" : "compatibility_estimate",
          }], "single_attempt_estimate");
        }
        let entries = snapshots.get(input.prepared);
        if (!entries) { entries = new Map(); snapshots.set(input.prepared, entries); }
        if (!entries.has(id)) entries.set(id, accounting);
      }
    },
    async settleInvocation({ prepared, context }) {
      const result = snapshots.get(prepared)?.get(context.invocationId!);
      if (!result) throw new Error("Model invocation must be closed before settlement.");
      return structuredClone(result);
    },
  };
}
