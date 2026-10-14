import type { CanonicalMessage } from "../../model/index.js";

export type AgentSteerMessage = {
  itemId: string;
  message: CanonicalMessage;
  allowedReadFiles?: string[];
};

export type AgentSteerResult = {
  accepted: boolean;
  reason?: "no_active_turn" | "turn_mismatch" | "turn_closing" | "cancelled";
};

export type AgentCancelSteerResult = {
  cancelled: boolean;
  reason?: "no_active_turn" | "turn_mismatch" | "too_late";
};

