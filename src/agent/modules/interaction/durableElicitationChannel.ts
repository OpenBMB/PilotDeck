import { randomUUID } from "node:crypto";
import { RuntimeObservation } from "../../runtime/observation/RuntimeObservation.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
import type { AgentSessionEventRecorder } from "../../session/AgentSessionEventRecorder.js";
import type {
  PilotDeckElicitationAnswer,
  PilotDeckElicitationChannel,
  PilotDeckElicitationRequest,
} from "../../../tool/elicitation/PilotDeckElicitationChannel.js";

const DURABLE_ELICITATION_DELEGATE = Symbol("pilotdeck.durable-elicitation-delegate");

export type DurableElicitationChannelOptions = {
  sessionId: string;
  uuid?: () => string;
  observation?: RuntimeObservation;
};

/**
 * Session-owned interaction consumer. The channel remains responsible for
 * transport and answer delivery; this adapter records only the lifecycle
 * bracket so replay can distinguish answered, cancelled, failed, and crash-
 * tail questions without persisting the user's answer payload.
 */
export function createDurableElicitationChannel(
  delegate: PilotDeckElicitationChannel,
  recorder: AgentSessionEventRecorder,
  options: DurableElicitationChannelOptions,
): PilotDeckElicitationChannel {
  const existing = (delegate as DurableElicitationChannelLike)[DURABLE_ELICITATION_DELEGATE];
  if (existing) return delegate;
  const uuid = options.uuid ?? randomUUID;
  const channel: PilotDeckElicitationChannel = {
    async askUser(request: PilotDeckElicitationRequest): Promise<PilotDeckElicitationAnswer> {
      const operationId = uuid();
      const sessionId = options.sessionId;
      const turnId = request.turnId;
      if (!turnId?.trim()) throw new Error("Durable elicitation requires its parent turnId.");
      const current = RuntimeObservation.current();
      const root = options.observation ?? current;
      const fields = { sessionId, turnId, operationId,
        parentOperationId: current?.correlation.operationId, logicalCallId: request.toolCallId };
      const observation = current ? root?.remote(current.correlation, fields) : root?.child(fields);
      const record = (phase: "started" | "confirmed" | "failed" | "result_unknown", reason?: string) => observation?.record("lifecycle", "interaction.question", {
        toolCallId: request.toolCallId, entityChange: { entity: { type: "interaction.question", id: operationId,
          owner: "session.transcript", scope: sessionId }, action: "ask", phase, ...(reason ? { reason } : {}) },
      });
      await recorder.recordQuestionStarted(sessionId, turnId, {
        operationId,
        toolCallId: request.toolCallId,
        toolName: request.toolName,
        questionCount: request.questions.length,
      });
      record("started");
      try {
        const answer = await delegate.askUser(request);
        await recorder.recordQuestionCompleted(sessionId, turnId, {
          operationId,
          status: answer.type === "cancelled" ? "cancelled" : "answered",
          questionCount: request.questions.length,
          ...(answer.type === "cancelled" && answer.reason ? { reason: answer.reason } : {}),
        });
        record("confirmed", answer.type);
        return answer;
      } catch (error) {
        logLoopCatch("elicitation:ask-user", error, "warn", { sessionId, turnId, operationId });
        try {
          await recorder.recordQuestionFailed(sessionId, turnId, {
            operationId,
            error: error instanceof Error ? error.message : String(error),
          });
        } catch (receiptError) {
          logLoopCatch("elicitation:failure-receipt", receiptError, "warn", { sessionId, turnId, operationId });
          record("result_unknown", "failure_receipt_rejected");
          throw new AggregateError([error, receiptError], "Question failed and its failure receipt was rejected.");
        }
        record("failed");
        throw error;
      }
    },
    async dispose(reason?: string): Promise<void> {
      await delegate.dispose?.(reason);
    },
  };
  Object.defineProperty(channel, DURABLE_ELICITATION_DELEGATE, { value: delegate });
  return channel;
}

type DurableElicitationChannelLike = PilotDeckElicitationChannel & {
  [DURABLE_ELICITATION_DELEGATE]?: PilotDeckElicitationChannel;
};
