import type {
  ModelExecutionContext,
  ModelInvokerPort,
} from "../modules/protocol.js";
import type { ModelInvocationAccounting } from "../../model/protocol/accounting.js";

export const COMPACTION_MODEL_NOT_BOUND = "COMPACTION_MODEL_NOT_BOUND" as const;
export const COMPACTION_MODEL_DISPOSED = "COMPACTION_MODEL_DISPOSED" as const;
export const COMPACTION_ACCOUNTING_CONSUMER_REQUIRED = "COMPACTION_ACCOUNTING_CONSUMER_REQUIRED" as const;

export type SessionCompactionAccountingConsumer = (
  accounting: ModelInvocationAccounting,
  context: ModelExecutionContext,
) => void | Promise<void>;

export type SessionCompactionModelBinding = Readonly<{
  resolveModelPort(): ModelInvokerPort;
  consumeAccounting: SessionCompactionAccountingConsumer;
  bind(input: {
    modelPort: ModelInvokerPort;
    consumeAccounting?: SessionCompactionAccountingConsumer;
  }): void;
  dispose(): void;
}>;

export function createSessionCompactionModelBinding(): SessionCompactionModelBinding {
  let modelPort: ModelInvokerPort | undefined;
  let consumer: SessionCompactionAccountingConsumer | undefined;
  let disposed = false;

  const resolveModelPort = (): ModelInvokerPort => {
    if (disposed) throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction model binding is disposed.");
    if (!modelPort) throw compactionBindingError(COMPACTION_MODEL_NOT_BOUND, "Compaction model binding is not bound.");
    if (!consumer) throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is unavailable.");
    return modelPort;
  };
  const consumeAccounting: SessionCompactionAccountingConsumer = async (accounting, context) => {
    if (disposed) throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction accounting binding is disposed.");
    if (!consumer) throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is unavailable.");
    await consumer(accounting, context);
  };

  return Object.freeze({
    resolveModelPort,
    consumeAccounting,
    bind(input: { modelPort: ModelInvokerPort; consumeAccounting?: SessionCompactionAccountingConsumer }): void {
      if (disposed) throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction model binding is disposed.");
      if (modelPort) throw new Error("Compaction model binding is already bound.");
      if (typeof input.modelPort.prepare !== "function" || typeof input.modelPort.stream !== "function") {
        throw new TypeError("Compaction model binding requires a model port.");
      }
      if (input.consumeAccounting !== undefined && typeof input.consumeAccounting !== "function") {
        throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is invalid.");
      }
      modelPort = input.modelPort;
      consumer = input.consumeAccounting;
    },
    dispose(): void {
      disposed = true;
      modelPort = undefined;
      consumer = undefined;
    },
  });
}

function compactionBindingError(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}
