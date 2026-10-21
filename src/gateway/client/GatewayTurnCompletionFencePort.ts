/** Exact completion handle for one Gateway-submitted turn. */
export type GatewayTurnCompletionHandle = {
  readonly runId: string;
  readonly signal: AbortSignal;
  readonly done: Promise<void>;
  readonly confirmation?: Promise<"normal_path_completed" | "unknown">;
};

/**
 * Volatile drain fence between Gateway turn abort and the submit generator's
 * final Router cleanup. It never admits turns or owns Router state.
 */
export type GatewayTurnCompletionFencePort = {
  begin(sessionKey: string, runId: string): GatewayTurnCompletionHandle;
  isCurrent(sessionKey: string, handle: GatewayTurnCompletionHandle): boolean;
  cancel(sessionKey: string, reason?: string, runId?: string): boolean;
  complete(sessionKey: string, handle: GatewayTurnCompletionHandle): void;
  waitForCompletion(sessionKey: string): Promise<void>;
  capture?(sessionKey: string, runId: string): GatewayTurnCompletionHandle | undefined;
  settleConfirmation?(handle: GatewayTurnCompletionHandle, outcome: "normal_path_completed" | "unknown"): void;
};
