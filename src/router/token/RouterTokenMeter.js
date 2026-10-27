import { countMessagesTokens, countResponseTokens, } from "../utils/countTokens.js";
/** Native provider preserving PilotDeck's current o200k token semantics. */
export function createNativeRouterTokenMeter() {
    return {
        estimateInput(messages) {
            return countMessagesTokens(messages);
        },
        estimateOutput(events) {
            return countResponseTokens(events);
        },
    };
}
