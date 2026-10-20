import { randomUUID } from "node:crypto";
import type { ModelExecutionContext, ModelInvokerPort } from "../modules/protocol.js";
import type { ModelInvocationAccounting } from "../../model/protocol/accounting.js";
import type { MemoryModelCall } from "../../context/memory/MemoryResolver.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { modelExecutionDeadline } from "../modules/llm/modelExecutionDeadline.js";

export const MEMORY_MODEL_NOT_BOUND = "MEMORY_MODEL_NOT_BOUND" as const;
export const MEMORY_MODEL_DISPOSED = "MEMORY_MODEL_DISPOSED" as const;
export const MEMORY_ACCOUNTING_CONSUMER_REQUIRED = "MEMORY_ACCOUNTING_CONSUMER_REQUIRED" as const;
export const MEMORY_EXECUTION_CONTEXT_REQUIRED = "MEMORY_EXECUTION_CONTEXT_REQUIRED" as const;

export type SessionMemoryAccountingConsumer = (
  accounting: ModelInvocationAccounting,
  context: ModelExecutionContext,
) => void | Promise<void>;

export type SessionMemoryModelBinding = Readonly<{
  resolveModelPort(): ModelInvokerPort;
  consumeAccounting: SessionMemoryAccountingConsumer;
  bind(input: { modelPort: ModelInvokerPort; consumeAccounting?: SessionMemoryAccountingConsumer }): void;
  runCall<Result>(call: (port: ModelInvokerPort, consumer: SessionMemoryAccountingConsumer, signal: AbortSignal) => Promise<Result>): Promise<Result>;
  dispose(): Promise<void>;
}>;

export function createSessionMemoryModelBinding(): SessionMemoryModelBinding {
  let modelPort: ModelInvokerPort | undefined;
  let consumer: SessionMemoryAccountingConsumer | undefined;
  let disposed = false;
  let disposePromise: Promise<void> | undefined;
  const active = new Map<AbortController, Promise<unknown>>();
  const resolveModelPort = (): ModelInvokerPort => {
    if (disposed) throw bindingError(MEMORY_MODEL_DISPOSED, "Memory model binding is disposed.");
    if (!modelPort) throw bindingError(MEMORY_MODEL_NOT_BOUND, "Memory model binding is not bound.");
    if (typeof modelPort.settleInvocation !== "function" || !consumer) {
      throw bindingError(MEMORY_ACCOUNTING_CONSUMER_REQUIRED, "Memory settlement and accounting consumer are required.");
    }
    return modelPort;
  };
  const consumeAccounting: SessionMemoryAccountingConsumer = async (accounting, context) => {
    if (disposed) throw bindingError(MEMORY_MODEL_DISPOSED, "Memory accounting binding is disposed.");
    if (!consumer) throw bindingError(MEMORY_ACCOUNTING_CONSUMER_REQUIRED, "Memory accounting consumer is unavailable.");
    await consumer(accounting, context);
  };
  return Object.freeze({
    resolveModelPort,
    consumeAccounting,
    bind(input: { modelPort: ModelInvokerPort; consumeAccounting?: SessionMemoryAccountingConsumer }): void {
      if (disposed) throw bindingError(MEMORY_MODEL_DISPOSED, "Memory model binding is disposed.");
      if (modelPort) throw new Error("Memory model binding is already bound.");
      if (typeof input.modelPort.prepare !== "function" || typeof input.modelPort.stream !== "function") {
        throw new TypeError("Memory model binding requires a model port.");
      }
      if (input.consumeAccounting !== undefined && typeof input.consumeAccounting !== "function") {
        throw bindingError(MEMORY_ACCOUNTING_CONSUMER_REQUIRED, "Memory accounting consumer is invalid.");
      }
      modelPort = input.modelPort;
      consumer = input.consumeAccounting;
    },
    async runCall<Result>(call: (port: ModelInvokerPort, consumer: SessionMemoryAccountingConsumer, signal: AbortSignal) => Promise<Result>): Promise<Result> {
      const port = resolveModelPort();
      const admittedConsumer = consumer!;
      const controller = new AbortController();
      const pending = Promise.resolve().then(() => call(port, admittedConsumer, controller.signal));
      active.set(controller, pending);
      try { return await pending; }
      finally { active.delete(controller); }
    },
    dispose(): Promise<void> {
      if (disposePromise) return disposePromise;
      disposed = true;
      const pending = [...active.values()];
      for (const controller of active.keys()) controller.abort("memory_binding_disposed");
      disposePromise = (async () => {
        const results = await Promise.allSettled(pending);
        modelPort = undefined;
        consumer = undefined;
        const failures = results.filter(result => result.status === "rejected").map(result => {
          logCaughtError("SessionMemoryModelBinding.dispose admitted call", result.reason);
          return result.reason;
        });
        if (failures.length) throw new AggregateError(failures, "Memory model calls failed during disposal.");
      })();
      return disposePromise;
    },
  });
}

export function createSessionMemoryModelCall(binding: SessionMemoryModelBinding): MemoryModelCall {
  return async (input) => {
    if (!input.execution || [input.execution.sessionId, input.execution.turnId, input.execution.runId, input.execution.operationId]
      .some(value => typeof value !== "string" || !value.trim())) {
      throw bindingError(MEMORY_EXECUTION_CONTEXT_REQUIRED, "Memory requires the original execution identity and parent operation.");
    }
    return binding.runCall(async (port, consumer, bindingSignal) => {
      const invocationId = `${input.execution.runId}:memory:${randomUUID()}`;
      const execution: ModelExecutionContext = {
        ...input.execution,
        invocationId,
        idempotencyKey: input.execution.idempotencyKey
          ? `${input.execution.idempotencyKey}:${invocationId}`
          : undefined,
        abortSignal: AbortSignal.any([bindingSignal, input.signal, input.execution.abortSignal]
          .filter((signal): signal is AbortSignal => signal !== undefined)),
        modelOverride: { provider: input.provider, model: input.model },
      };
      const deadline = modelExecutionDeadline(execution);
      execution.abortSignal = deadline.signal;
      try {
        execution.abortSignal?.throwIfAborted();
        const prepared = await port.prepare({
          request: {
            provider: input.provider,
            model: input.model,
            systemPrompt: input.systemPrompt,
            messages: [{ role: "user", content: [{ type: "text", text: input.userPrompt }] }],
            stream: true,
          },
          context: execution,
        });
        const parts: string[] = [];
        let iterator: AsyncIterator<import("../../model/index.js").CanonicalModelEvent> | undefined;
        let completed = false;
        const errors: unknown[] = [];
        try {
          iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
          while (true) {
            execution.abortSignal?.throwIfAborted();
            const next = await iterator.next();
            if (next.done) { completed = true; break; }
            execution.abortSignal?.throwIfAborted();
            if (next.value.type === "text_delta") parts.push(next.value.text);
            if (next.value.type === "error") throw next.value.error;
          }
          execution.abortSignal?.throwIfAborted();
        } catch (error) {
          logCaughtError("SessionMemoryModelBinding.stream", error, execution, { expected: execution.abortSignal?.aborted });
          errors.push(error);
        } finally {
          if (!completed && iterator) {
            try {
              let next = iterator.return ? await iterator.return() : await iterator.next();
              while (!next.done) next = await iterator.next();
            } catch (error) {
              logCaughtError("SessionMemoryModelBinding.drain", error, execution);
              errors.push(error);
            }
          }
          try {
            const settleInvocation = port.settleInvocation;
            if (typeof settleInvocation !== "function") {
              throw bindingError(MEMORY_ACCOUNTING_CONSUMER_REQUIRED, "Memory model port cannot settle invocations.");
            }
            const accounting = await settleInvocation.call(port, { prepared, context: execution });
            if (!accounting || accounting.invocationId !== invocationId) {
              throw bindingError(MEMORY_ACCOUNTING_CONSUMER_REQUIRED, "Memory invocation accounting is unavailable.");
            }
            await consumer(accounting, execution);
          } catch (error) {
            logCaughtError("SessionMemoryModelBinding.accounting", error, execution);
            errors.push(error);
          }
          if (errors.length > 0) {
            throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Memory model invocation finalization failed.", { cause: errors[0] });
          }
        }
        return parts.join("");
      } finally { deadline.dispose(); }
    });
  };
}

function bindingError(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}
