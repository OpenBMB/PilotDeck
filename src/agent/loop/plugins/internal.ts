import type { CanonicalMessage } from "../../../model/index.js";
import type { PilotDeckToolResult } from "../../../tool/index.js";
import type { RecoveryFrame, RecoveryOutcome } from "../recovery/types.js";
import type { PolicyEffect } from "./protocol.js";

export type PolicyFrame = Pick<RecoveryFrame, "input" | "messages" | "finalMessage"> & Partial<Omit<RecoveryFrame, "input" | "messages" | "finalMessage">> & { results?: PilotDeckToolResult[]; structuredOutput?: unknown; prepared?: import("../../modules/protocol.js").PreparedModelInvocation; modelOutcome?: import("../model/streamModelResponse.js").ModelResponseOutcome; error?: { message: string }; accounting?: unknown };
export type PolicyStage = import("./protocol.js").LoopStage;
export type PolicyHandler = (frame: PolicyFrame) => AsyncGenerator<PolicyEffect, RecoveryOutcome, unknown>;
export function proceed(frame: PolicyFrame): RecoveryOutcome {
  return { type: "proceed", messages: frame.messages, finalMessage: frame.finalMessage };
}
