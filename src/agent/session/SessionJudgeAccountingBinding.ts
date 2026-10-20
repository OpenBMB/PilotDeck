import type { ModelExecutionContext, ModelInvokerPort } from "../modules/protocol.js";
import type { ModelInvocationIdentity, ModelInvocationSettlementPort } from "../../model/protocol/accounting.js";
import { sameModelInvocationAccounting } from "../../session/events/ModelInvocationSettlement.js";
import { modelInvocationIdentityFromContext } from "../modules/llm/accountingModelInvokerPort.js";
import type { JudgeAccountingOwnerFactory } from "../../router/provider/JudgeAccountingScope.js";

type Consumer = NonNullable<ModelInvokerPort["consumeAccounting"]>;

export function createSessionJudgeAccountingBinding(options: {
  sessionId: string;
  settlementPort: ModelInvocationSettlementPort;
  resolveConsumer: () => Consumer | undefined;
}) {
  let retired = false;
  let disposal: Promise<void> | undefined;
  const active = new Set<Promise<void>>();
  const bind: JudgeAccountingOwnerFactory = parent => {
    if (retired) throw unavailable("Judge accounting owner is retired.");
    const original = modelInvocationIdentityFromContext(parent);
    if (original.sessionId !== options.sessionId) throw unavailable("Judge parent belongs to another session.");
    // Capture this prepare's consumer, but require it only when a judge child is admitted.
    const consumer = options.resolveConsumer();
    let accepting = true;
    let release!: () => void;
    const pending = new Promise<void>(done => { release = done; });
    active.add(pending);
    const assertOpen = () => {
      if (!accepting) throw unavailable("Judge parent preparation has finished.");
    };
    const resolve: ReturnType<JudgeAccountingOwnerFactory>["resolve"] = child => {
      assertOpen();
      if (retired) throw unavailable("Judge accounting owner no longer admits children.");
      const identity = modelInvocationIdentityFromContext(child);
      for (const key of ["sessionId", "turnId", "runId", "operationId"] as const) {
        if (identity[key] !== original[key]) throw unavailable("Judge child belongs to another parent operation.");
      }
      if (identity.invocationId === original.invocationId) throw unavailable("Judge child requires an independent invocation identity.");
      if (typeof consumer !== "function") throw unavailable("Judge accounting requires the original strict observation consumer.");
      const assertIdentity = (candidate: ModelInvocationIdentity) => {
        assertOpen();
        for (const key of ["sessionId", "turnId", "runId", "operationId", "invocationId"] as const) {
          if (candidate[key] !== identity[key]) throw unavailable("Judge scope identity does not match its admitted child.");
        }
      };
      const settlementPort: ModelInvocationSettlementPort = Object.freeze({
        async record(candidate, accounting) {
          assertIdentity(candidate);
          await options.settlementPort.record(identity, accounting);
          assertOpen();
        },
        async query(candidate) {
          assertIdentity(candidate);
          const result = await options.settlementPort.query(identity);
          assertOpen();
          return result;
        },
      });
      return Object.freeze({
        settlementPort,
        consumeAccounting: async (accounting, context) => {
          assertIdentity(modelInvocationIdentityFromContext(context));
          const result = await settlementPort.query(identity);
          if (result.state !== "settled" || !sameModelInvocationAccounting(result.accounting, accounting)) {
            throw unavailable("Judge accounting is not confirmed by its original owner.");
          }
          await consumer(accounting, context);
          assertOpen();
        },
      });
    };
    return Object.freeze({
      resolve,
      dispose() {
        if (!accepting) return;
        accepting = false;
        active.delete(pending);
        release();
      },
    });
  };
  return Object.freeze({
    bind,
    async run<Result>(parent: ModelExecutionContext, invoke: (resolve: ReturnType<JudgeAccountingOwnerFactory>["resolve"]) => Promise<Result>): Promise<Result> {
      const binding = bind(parent);
      try { return await invoke(binding.resolve); }
      finally { await binding.dispose(); }
    },
    dispose(): Promise<void> {
      if (disposal) return disposal;
      retired = true;
      disposal = Promise.all([...active]).then(() => undefined);
      return disposal;
    },
  });
}

function unavailable(message: string): Error {
  return Object.assign(new Error(message), { code: "JUDGE_ACCOUNTING_SCOPE_UNAVAILABLE" });
}
