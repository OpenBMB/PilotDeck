import type { ModelExecutionContext } from "../protocol.js";

/** A local cancellation scope over the original absolute operation deadline. */
export function modelExecutionDeadline(context: ModelExecutionContext): {
  signal: AbortSignal | undefined;
  dispose(): void;
} {
  context.abortSignal?.throwIfAborted();
  if (!context.operationDeadline) return { signal: context.abortSignal, dispose() {} };
  const deadline = Date.parse(context.operationDeadline);
  if (!Number.isFinite(deadline)) {
    throw Object.assign(new Error("Model operation deadline is invalid."), { code: "INVALID_DEADLINE" });
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abort = () => controller.abort(context.abortSignal?.reason);
  const checkDeadline = () => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      controller.abort(Object.assign(new Error("Model operation deadline exceeded."), { code: "DEADLINE_EXCEEDED" }));
      return;
    }
    timer = setTimeout(checkDeadline, Math.min(remaining, 2_147_483_647));
    timer.unref();
  };
  context.abortSignal?.addEventListener("abort", abort, { once: true });
  checkDeadline();
  const dispose = () => {
    if (timer) clearTimeout(timer);
    context.abortSignal?.removeEventListener("abort", abort);
  };
  if (controller.signal.aborted) {
    dispose();
    controller.signal.throwIfAborted();
  }
  return { signal: controller.signal, dispose };
}
