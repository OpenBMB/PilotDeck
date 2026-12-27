import { AsyncLocalStorage } from "node:async_hooks";

type Stage = "pluginRefreshMs" | "pythonWaitMs" | "sshWaitMs" | "mcpWaitMs" | "checkpointMs"
  | "instructionMs" | "memoryWaitMs" | "promptMs" | "tokenBudgetMs" | "routingMs";

export type TurnTiming = {
  start: number;
  stages: Record<string, number>;
  runId: string;
  sessionKey: string;
};

// Kept local to the pump. Never put diagnostics into provider headers or model inputs.
export const turnTiming = new AsyncLocalStorage<TurnTiming>();

export function startStage(stage: Stage): () => void {
  const timing = turnTiming.getStore();
  if (!timing || timing.stages.dispatchMs !== undefined) return () => {};
  const start = performance.now();
  return () => {
    timing.stages[stage] = (timing.stages[stage] ?? 0) + Math.round(performance.now() - start);
  };
}

export function recordDispatch(sessionId: string, turnId: string): void {
  const timing = turnTiming.getStore();
  if (!timing || timing.sessionKey !== sessionId || timing.runId !== turnId || timing.stages.dispatchMs !== undefined) return;
  timing.stages.dispatchMs = Math.round(performance.now() - timing.start);
  if (timing.stages.dispatchMs >= 200) console.info("[gateway:turn-timing]", JSON.stringify({
    runId: timing.runId, phase: "dispatch", ...timing.stages,
  }));
}
