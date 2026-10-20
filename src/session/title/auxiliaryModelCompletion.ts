import { randomUUID } from "node:crypto";
import {
  applyModelEventToAssembler,
  assembleAssistantMessage,
  createModelMessageAssemblerState,
  type CanonicalModelRequest,
  type CanonicalModelResponse,
} from "../../model/index.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../agent/modules/protocol.js";
import { logCaughtError } from "../diagnostics/catchLog.js";

export type AuxiliaryModelExecution = Pick<
  ModelExecutionContext,
  "runId" | "operationId" | "idempotencyKey" | "operationDeadline"
>;

export type AuxiliaryModelCompletionInput = {
  modelPort: Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">;
  request: CanonicalModelRequest;
  sessionId: string;
  turnId: string;
  execution?: AuxiliaryModelExecution;
  signal: AbortSignal;
};

/**
 * Completes a UI-only model request through the selected plain model port.
 * Missing parent identity or settlement capability is a fail-closed no-send.
 */
export async function completeAuxiliaryModelRequest(
  input: AuxiliaryModelCompletionInput,
): Promise<CanonicalModelResponse | null> {
  const { execution } = input;
  if (!execution?.runId?.trim() || !execution.operationId?.trim() || typeof input.modelPort.settleInvocation !== "function") {
    return null;
  }

  const context: ModelExecutionContext = {
    sessionId: input.sessionId,
    turnId: input.turnId,
    runId: execution.runId,
    operationId: execution.operationId,
    ...(execution.idempotencyKey !== undefined ? { idempotencyKey: execution.idempotencyKey } : {}),
    ...(execution.operationDeadline !== undefined ? { operationDeadline: execution.operationDeadline } : {}),
    invocationId: `auxiliary-${randomUUID()}`,
    abortSignal: input.signal,
    modelOverride: { provider: input.request.provider, model: input.request.model },
    metadata: input.request.metadata,
  };
  const prepared = await input.modelPort.prepare({ request: input.request, context });
  const assembler = createModelMessageAssemblerState();
  let primaryError: unknown;
  try {
    for await (const event of input.modelPort.stream({ prepared, context })) {
      // Drain every event before settlement so provider cleanup and accounting
      // observe the same terminal stream boundary as a normal model turn.
      applyModelEventToAssembler(assembler, event);
    }
  } catch (error) {
    logCaughtError("src/session/title/auxiliaryModelCompletion.ts:58 stream", error, {
      sessionId: input.sessionId,
      turnId: input.turnId,
      runId: execution.runId,
      operationId: execution.operationId,
    });
    primaryError = error;
  }

  let settlementError: unknown;
  try {
    await input.modelPort.settleInvocation({ prepared, context });
  } catch (error) {
    logCaughtError("src/session/title/auxiliaryModelCompletion.ts:65 settleInvocation", error, {
      sessionId: input.sessionId,
      turnId: input.turnId,
      runId: execution.runId,
      operationId: execution.operationId,
    });
    settlementError = error;
  }
  if (primaryError !== undefined && settlementError !== undefined) {
    throw new AggregateError([primaryError, settlementError], "Auxiliary model invocation failed and settlement failed.");
  }
  if (primaryError !== undefined) throw primaryError;
  if (settlementError !== undefined) throw settlementError;

  const assembled = assembleAssistantMessage(assembler);
  return {
    role: "assistant",
    content: assembled.message.content,
    finishReason: assembled.finishReason,
  };
}
