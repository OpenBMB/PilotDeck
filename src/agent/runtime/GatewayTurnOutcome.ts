import type { GatewayEvent } from "../../gateway/protocol/types.js";

export type GatewayTurnOutcome = {
  outcome: "completed" | "failed" | "aborted" | "result_unknown";
  error?: { code: string; message: string };
};

/** Classify the original host result, never infer success from iterator EOF. */
export function classifyGatewayTurn(events: readonly GatewayEvent[]): GatewayTurnOutcome {
  const unknown = events.find(event => event.type === "error" && (event.code === "result_unknown" || event.code === "RESULT_UNKNOWN"));
  if (unknown?.type === "error") return { outcome: "result_unknown", error: { code: "result_unknown", message: unknown.message } };
  const failure = events.find(event => event.type === "error");
  const terminal = [...events].reverse().find(event => event.type === "turn_completed");
  if (failure?.type === "error") return {
    outcome: failure.code === "agent_aborted" ? "aborted" : "failed",
    error: { code: failure.code ?? "turn_failed", message: failure.message },
  };
  if (terminal?.type !== "turn_completed") return { outcome: "result_unknown", error: {
    code: "result_unknown", message: "Turn ended without a confirmed host terminal result; query the original run.",
  } };
  if (terminal.resultType === "success" || (!terminal.resultType && terminal.finishReason === "completed")) return { outcome: "completed" };
  const aborted = terminal.resultType === "aborted" || terminal.finishReason.startsWith("aborted_");
  return { outcome: aborted ? "aborted" : "failed", error: {
    code: terminal.errors?.[0]?.code ?? terminal.finishReason,
    message: terminal.errors?.[0]?.message ?? `Turn ended with ${terminal.resultType ?? terminal.finishReason}.`,
  } };
}
