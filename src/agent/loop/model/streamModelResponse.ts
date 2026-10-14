/** 单次模型流：拥有 assembler、块身份和实际路由；重试与提交终态交给主循环。 */
import { randomUUID } from "node:crypto";
import {
  applyModelEventToAssembler, assembleAssistantMessage, createModelMessageAssemblerState,
  getModelStreamBlockId,
} from "../../../model/index.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../../modules/protocol.js";
import type { AgentEvent } from "../../protocol/events.js";

type ResponseSnapshot = {
  assembled: ReturnType<typeof assembleAssistantMessage>;
  executedRequest?: { provider: string; model: string; fingerprint?: string };
};
export type ModelResponseOutcome = ResponseSnapshot & (
  | { type: "completed" }
  | { type: "thrown"; error: unknown }
);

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
  try {
    for await (const event of modelPort.stream({ prepared, context })) {
      if (event.type === "request_started") {
        // 以端口报告的实际路由为准，后续费用归属和预算校准都依赖这份身份。
        executedRequest = {
          provider: event.provider,
          model: event.model,
          fingerprint: event.requestFingerprint,
        };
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
    return { type: "thrown", error, assembled: assembleAssistantMessage(assembler), executedRequest };
  }
  const assembled = assembleAssistantMessage(assembler);
  const response: ModelResponseOutcome = { type: "completed", assembled, executedRequest };
  if (!context.abortSignal?.aborted) await observer?.after(response);
  return response;
}
