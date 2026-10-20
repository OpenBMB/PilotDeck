/** 单次模型流：拥有 assembler、块身份和实际路由；重试与提交终态交给主循环。 */
import { randomUUID } from "node:crypto";
import {
  applyModelEventToAssembler, assembleAssistantMessage, createModelMessageAssemblerState, ModelRequestError,
  getModelStreamBlockId,
} from "../../../model/index.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../../modules/protocol.js";
import type { CanonicalUsage } from "../../../model/index.js";
import type { AgentEvent } from "../../protocol/events.js";
import { logLoopCatch } from "../catchLogging.js";

type ResponseSnapshot = {
  assembled: ReturnType<typeof assembleAssistantMessage>;
  executedRequest?: { provider: string; model: string; fingerprint?: string };
  calibrationUsage?: CanonicalUsage;
};
export type ModelResponseOutcome = ResponseSnapshot & (
  | { type: "completed" }
  | { type: "thrown"; error: unknown }
);

/** Cleanup aggregation must not hide an unresolved original model operation. */
export function isModelResultUnknown(error: unknown, seen = new Set<object>()): boolean {
  if (typeof error !== "object" || error === null || seen.has(error)) return false;
  seen.add(error);
  const value = error as { code?: unknown; error?: unknown; cause?: unknown };
  return value.code === "AGENT_LOOP_RESULT_UNKNOWN" || value.code === "RESULT_UNKNOWN"
    || isModelResultUnknown(value.error, seen) || isModelResultUnknown(value.cause, seen)
    || (error instanceof AggregateError && error.errors.some(item => isModelResultUnknown(item, seen)));
}

export function assertModelResponseKnown(response: ModelResponseOutcome): void {
  if (response.type === "thrown" && isModelResultUnknown(response.error)) throw response.error;
  if (isModelResultUnknown(response.assembled.error)) {
    throw new ModelRequestError("AGENT_LOOP_RESULT_UNKNOWN", response.assembled.error!.message, response.assembled.error);
  }
}

export type ModelResponseObserver = {
  before(request: PreparedModelInvocation["request"]): void | Promise<void>;
  after(response: ModelResponseOutcome): void | Promise<void>;
};

/** error 事件仍作为响应交给恢复策略；端口抛错单独返回，并保留可用于取消收尾的部分内容。 */
export async function* streamModelResponse(
  prepared: PreparedModelInvocation,
  context: ModelExecutionContext,
  modelPort: Pick<ModelInvokerPort, "stream">,
  observer?: ModelResponseObserver,
): AsyncGenerator<AgentEvent, ModelResponseOutcome, unknown> {
  await observer?.before(prepared.request);
  const assembler = createModelMessageAssemblerState(randomUUID());
  let executedRequest: ResponseSnapshot["executedRequest"];
  let requestCount = 0;
  let attemptId: string | undefined;
  let attemptIsUnique = false;
  let hasUnscopedUsage = false;
  let scopedUsageIsUnambiguous = true;
  let legacyUsageIsUnambiguous = true;
  const startedAttemptIds = new Set<string>();
  try {
    for await (const event of modelPort.stream({ prepared, context })) {
      if (event.type === "request_started") {
        requestCount += 1;
        attemptId = event.attemptId;
        attemptIsUnique = Boolean(attemptId && !startedAttemptIds.has(attemptId));
        if (attemptId && !attemptIsUnique) scopedUsageIsUnambiguous = false;
        if (attemptId) startedAttemptIds.add(attemptId);
        // 以端口报告的实际路由为准，后续费用归属和预算校准都依赖这份身份。
        executedRequest = {
          provider: event.provider,
          model: event.model,
          fingerprint: event.requestFingerprint,
        };
      }
      if (event.type === "usage") {
        if (!event.usageMode || !event.attemptId) hasUnscopedUsage = true;
        if (event.attemptId && !startedAttemptIds.has(event.attemptId)) scopedUsageIsUnambiguous = false;
        if (requestCount !== 1 || event.attemptId || event.usageMode) legacyUsageIsUnambiguous = false;
      }
      const blockId = event.type === 'text_delta' || event.type === 'thinking_delta'
        ? getModelStreamBlockId(assembler, event.type === 'text_delta' ? 'text' : 'thinking') : undefined;
      yield { type: "model_event", sessionId: context.sessionId, turnId: context.turnId, event,
        ...(blockId ? { blockId } : {}) };
      applyModelEventToAssembler(assembler, event);
      if (event.type === "error") {
        break;
      }
    }
  } catch (error) {
    logLoopCatch("agent-loop:model-stream", error, "error", { sessionId: context.sessionId, turnId: context.turnId, runId: context.runId });
    return { type: "thrown", error, assembled: assembleAssistantMessage(assembler), executedRequest };
  }
  const assembled = assembleAssistantMessage(assembler);
  // Consume the original assembler bucket; never assign aggregate retry usage to one request.
  const calibrationUsage = context.abortSignal?.aborted ? undefined
    : attemptId && attemptIsUnique && !hasUnscopedUsage && scopedUsageIsUnambiguous ? assembler.usageByAttempt.get(attemptId)
    : requestCount === 1 && legacyUsageIsUnambiguous ? assembled.usage : undefined;
  const response: ModelResponseOutcome = { type: "completed", assembled, executedRequest,
    ...(calibrationUsage ? { calibrationUsage: structuredClone(calibrationUsage) } : {}) };
  if (!context.abortSignal?.aborted) await observer?.after(response);
  return response;
}
