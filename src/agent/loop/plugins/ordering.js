import { orderLifecycleUnits } from "../../lifecycle/ordering.js";
export function orderPlugins(entries, stage) {
    return orderLifecycleUnits(entries, entry => entry.plugin?.order?.[stage], `AgentLoop plugin ordering at ${stage}`);
}
