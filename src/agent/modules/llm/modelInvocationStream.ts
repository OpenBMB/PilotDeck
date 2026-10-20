import type { CanonicalModelEvent, CanonicalModelRequest } from "../../../model/protocol/canonical.js";
import type { ModelInvocationAccounting } from "../../../model/protocol/accounting.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../protocol.js";
import { sameModelInvocationAccounting } from "../../../session/events/ModelInvocationSettlement.js";
import { modelInvocationIdentityFromContext } from "./accountingModelInvokerPort.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import { logLoopCatch } from "../../loop/catchLogging.js";

export type ModelInvocationStreamInput = Readonly<{
  modelPort: ModelInvokerPort;
  request: CanonicalModelRequest;
  context: ModelExecutionContext;
  signal?: AbortSignal;
}>;

export async function finalizeModelInvocation(input: {
  modelPort: ModelInvokerPort;
  prepared: PreparedModelInvocation;
  context: ModelExecutionContext;
}): Promise<ModelInvocationAccounting> {
  const { modelPort: port, prepared, context } = input;
  assertFinalization(port);
  const identity = modelInvocationIdentityFromContext(context);
  const accounting = await port.settleInvocation!({ prepared, context });
  if (!accounting || accounting.invocationId !== identity.invocationId) {
    throw unavailable("Model invocation has no matching original accounting.");
  }
  const confirmed = await port.queryInvocationAccounting!(identity);
  if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
    throw unavailable("Model invocation accounting is not confirmed by its original owner.");
  }
  await port.consumeAccounting!(accounting, context);
  return accounting;
}

/** Uses the admitted invocation identity; admission and owner disposal stay with the caller. */
export async function* streamModelInvocation(input: ModelInvocationStreamInput): AsyncIterable<CanonicalModelEvent> {
  const { modelPort: port } = input;
  const controller = new AbortController();
  const context = { ...input.context, abortSignal: AbortSignal.any(
    [controller.signal, input.context.abortSignal, input.signal].filter((signal): signal is AbortSignal => signal !== undefined),
  ) };
  let deadline: ReturnType<typeof modelExecutionDeadline> | undefined;
  let prepared: PreparedModelInvocation | undefined;
  let iterator: AsyncIterator<CanonicalModelEvent> | undefined;
  let completed = false;
  const errors: unknown[] = [];
  const record = (stage: string, error: unknown, cleanup = false) => {
    const cancelled = input.context.abortSignal?.aborted || input.signal?.aborted
      || deadline?.signal?.aborted && !controller.signal.aborted;
    logLoopCatch(`model:invocation-${stage}`, error, cleanup ? "warn" : cancelled ? "debug" : "error", context);
    errors.push(error);
  };
  try {
    modelInvocationIdentityFromContext(context);
    assertFinalization(port);
    deadline = modelExecutionDeadline(context);
    context.abortSignal = deadline.signal!;
    const usageModes = port.preparedUsageModes?.filter(mode => mode === "snapshot" || mode === "delta");
    prepared = await port.prepare({ request: input.request, context, ...(usageModes?.length ? { usageModes } : {}) });
    context.abortSignal.throwIfAborted();
    iterator = port.stream({ prepared, context })[Symbol.asyncIterator]();
    while (true) {
      context.abortSignal.throwIfAborted();
      const next = await iterator.next();
      if (next.done) { completed = true; break; }
      context.abortSignal.throwIfAborted();
      yield next.value;
    }
    context.abortSignal.throwIfAborted();
  } catch (error) { record("stream", error); }
  finally {
    if (!completed && iterator) {
      controller.abort(context.abortSignal.reason ?? "model_invocation_stream_closed");
      try {
        let next = iterator.return ? await iterator.return() : await iterator.next();
        while (!next.done) next = await iterator.next();
      } catch (error) { record("drain", error, true); }
    }
    if (prepared) {
      try { await finalizeModelInvocation({ modelPort: port, prepared, context }); }
      catch (error) { record("finalize", error); }
    }
    deadline?.dispose();
    const failures = [...new Set(errors)];
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Model invocation finalization failed.", { cause: failures[0] });
  }
}

function assertFinalization(port: ModelInvokerPort): void {
  if (typeof port.settleInvocation !== "function" || typeof port.queryInvocationAccounting !== "function"
    || typeof port.consumeAccounting !== "function") throw unavailable("Model invocation requires original settlement, query and strict consumer.");
}

function unavailable(message: string): Error {
  return Object.assign(new Error(message), { code: "MODEL_INVOCATION_ACCOUNTING_UNCONFIRMED" });
}
