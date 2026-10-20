import type { ModelInvokerPort } from "../protocol.js";
import type { AgentSessionEventRecorder } from "../../session/AgentSessionEventRecorder.js";

export function createDurableModelInvokerPort(
  delegate: ModelInvokerPort,
  recorder: AgentSessionEventRecorder,
  recordingSessionId?: string,
): ModelInvokerPort {
  return {
    ...(delegate.usageMode ? { usageMode: delegate.usageMode } : {}),
    ...(delegate.preparedUsageModes ? { preparedUsageModes: delegate.preparedUsageModes } : {}),
    ...(typeof delegate.queryInvocationAccounting === "function"
      ? { queryInvocationAccounting: delegate.queryInvocationAccounting.bind(delegate) }
      : {}),
    validateSelection: delegate.validateSelection?.bind(delegate),
    settleInvocation: delegate.settleInvocation?.bind(delegate),
    prepare: (input) => delegate.prepare(input),
    async *stream(input) {
      const { turnId } = input.context;
      const sessionId = recordingSessionId ?? input.context.sessionId;
      await recorder.recordModelRequest(sessionId, turnId, input.prepared);
      for await (const event of delegate.stream(input)) {
        await recorder.recordModelEvent(sessionId, turnId, event);
        yield event;
      }
    },
  };
}
