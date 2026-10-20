import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../modules/protocol.js";
import type { ModelInvocationSettlementPort } from "../../model/protocol/accounting.js";
import { modelInvocationIdentityFromContext } from "../modules/llm/accountingModelInvokerPort.js";
import { sameModelInvocationAccounting } from "../../session/events/ModelInvocationSettlement.js";
import type { AuxiliaryModelOwnerFactory } from "../loop/AgentTurnCapabilities.js";

export function createSessionAuxiliaryModelOwner(options: {
  sessionId: string;
  modelPort: ModelInvokerPort;
  settlementPort: ModelInvocationSettlementPort;
  resolveConsumer: () => ModelInvokerPort["consumeAccounting"];
}) {
  let retired = false;
  let disposal: Promise<void> | undefined;
  const active = new Map<AbortController, Promise<void>>();
  return Object.freeze({
    bind(parent: ModelExecutionContext): ReturnType<AuxiliaryModelOwnerFactory> {
      if (retired) throw unavailable("Auxiliary model owner is retired.");
      const original = { ...parent };
      if ([original.sessionId, original.turnId, original.runId, original.operationId]
        .some(value => typeof value !== "string" || !value.trim()) || original.sessionId !== options.sessionId) {
        throw unavailable("Auxiliary model requires its original session and parent operation.");
      }
      const consumer = options.resolveConsumer();
      const delegate = options.modelPort;
      if (typeof delegate.prepare !== "function" || typeof delegate.stream !== "function"
        || typeof delegate.settleInvocation !== "function" || typeof delegate.queryInvocationAccounting !== "function"
        || typeof consumer !== "function") {
        throw unavailable("Auxiliary model requires its original settlement, query and strict consumer.");
      }
      let accepting = true;
      let childId: string | undefined;
      let release!: () => void;
      const controller = new AbortController();
      const finished = new Promise<void>(resolve => { release = resolve; });
      active.set(controller, finished);
      const prepared = new WeakSet<PreparedModelInvocation>();
      const assertOpen = () => {
        if (!accepting) throw unavailable("Auxiliary model binding has finished.");
      };
      const execution = (child: ModelExecutionContext): ModelExecutionContext => {
        assertOpen();
        const identity = modelInvocationIdentityFromContext(child);
        for (const key of ["sessionId", "turnId", "runId", "operationId"] as const) {
          if (identity[key] !== original[key]) throw unavailable("Auxiliary child belongs to another parent operation.");
        }
        if (identity.invocationId === original.invocationId || (childId && identity.invocationId !== childId)) {
          throw unavailable("Auxiliary binding requires one independent child invocation.");
        }
        childId ??= identity.invocationId;
        return { ...original, ...child, operationDeadline: original.operationDeadline,
          abortSignal: AbortSignal.any([controller.signal, original.abortSignal, child.abortSignal]
            .filter((signal): signal is AbortSignal => signal !== undefined)) };
      };
      const checkPrepared = (value: PreparedModelInvocation) => {
        if (!prepared.has(value)) throw unavailable("Auxiliary preparation belongs to another binding.");
      };
      const modelPort: ModelInvokerPort = {
        ...(delegate.usageMode ? { usageMode: delegate.usageMode } : {}),
        ...(delegate.preparedUsageModes ? { preparedUsageModes: delegate.preparedUsageModes } : {}),
        validateSelection: delegate.validateSelection?.bind(delegate),
        async prepare(input) {
          if (retired) throw unavailable("Auxiliary model owner is retired.");
          const context = execution(input.context);
          context.abortSignal?.throwIfAborted();
          const result = await delegate.prepare({ ...input, context });
          assertOpen();
          prepared.add(result);
          return result;
        },
        stream(input) {
          checkPrepared(input.prepared);
          const context = execution(input.context);
          context.abortSignal?.throwIfAborted();
          return delegate.stream({ ...input, context });
        },
        async settleInvocation(input) {
          checkPrepared(input.prepared);
          const result = await delegate.settleInvocation!({ ...input, context: execution(input.context) });
          assertOpen();
          return result;
        },
        async queryInvocationAccounting(input) {
          execution(input);
          const result = await options.settlementPort.query(modelInvocationIdentityFromContext(input));
          assertOpen();
          return result;
        },
        async consumeAccounting(accounting, input) {
          const context = execution(input);
          const confirmed = await options.settlementPort.query(modelInvocationIdentityFromContext(context));
          assertOpen();
          if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
            throw unavailable("Auxiliary accounting is not confirmed by its original owner.");
          }
          await consumer(accounting, context);
          assertOpen();
        },
      };
      return Object.freeze({ modelPort: Object.freeze(modelPort), dispose() {
        if (!accepting) return;
        accepting = false;
        active.delete(controller);
        release();
      } });
    },
    dispose(): Promise<void> {
      if (disposal) return disposal;
      retired = true;
      const pending = [...active.values()];
      for (const controller of active.keys()) controller.abort("auxiliary_model_owner_disposed");
      disposal = Promise.all(pending).then(() => undefined);
      return disposal;
    },
  });
}

function unavailable(message: string): Error {
  return Object.assign(new Error(message), { code: "AUXILIARY_MODEL_OWNER_UNAVAILABLE" });
}
