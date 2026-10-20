import type { ModelExecutionContext, ModelInvokerPort } from "../../agent/modules/protocol.js";
import type { ModelAttemptAccounting, ModelInvocationSettlementPort } from "../../model/protocol/accounting.js";

/** Original session/admitted-operation owner; never serialized or project-global. */
export type JudgeAccountingOwner = Readonly<{
  settlementPort: ModelInvocationSettlementPort;
  consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>;
}>;

export type JudgeAccountingScope = JudgeAccountingOwner & Readonly<{
  /** The existing Router instance's M13 observer, once per original attempt. */
  observeAttempt: (attempt: ModelAttemptAccounting, child: ModelExecutionContext) => void;
}>;

/** Valid only during the awaited parent prepare; each child keeps its own identity. */
export type JudgeAccountingBinding = Readonly<{
  resolve: (child: ModelExecutionContext) => JudgeAccountingOwner;
  /** Close child admission after drain, settlement and consumer completion. */
  dispose: () => void | Promise<void>;
}>;

export type JudgeAccountingOwnerFactory = (parent: ModelExecutionContext) => JudgeAccountingBinding;
export type JudgeAccountingResolver = (child: ModelExecutionContext) => JudgeAccountingOwner;
export type ScopedJudgeInvoker = Required<Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">>;
export type JudgeInvokerForExecution = (child: ModelExecutionContext, scope: JudgeAccountingScope) => ScopedJudgeInvoker;
