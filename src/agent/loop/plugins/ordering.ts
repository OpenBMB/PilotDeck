import type { LoopPluginInstance, LoopStage } from "./protocol.js";
import { orderLifecycleUnits } from "../../lifecycle/ordering.js";

export function orderPlugins<T extends { id: string; plugin?: LoopPluginInstance }>(entries: readonly T[], stage: LoopStage): T[] {
  return orderLifecycleUnits(entries, entry => entry.plugin?.order?.[stage], `AgentLoop plugin ordering at ${stage}`);
}
