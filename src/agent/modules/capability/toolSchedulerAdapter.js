import { assertPilotDeckToolContextOptions, assertPilotDeckToolResults } from "../../../tool/index.js";
import { withOperationDeadlineBudget } from "./executionDeadline.js";
/** Native provider adapter from PilotDeck's ToolScheduler to the stable ToolPort definition. */
export function createToolSchedulerPort(registry, scheduler) {
    return {
        list: () => registry.list(),
        executeAll: async (calls, context, execution) => {
            assertPilotDeckToolContextOptions(context);
            const results = await scheduler.executeAll(calls, withOperationDeadlineBudget(context, execution));
            assertPilotDeckToolResults(results, calls);
            return results;
        },
    };
}
