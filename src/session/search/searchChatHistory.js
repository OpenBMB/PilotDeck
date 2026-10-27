import { parseChatSearchArgs } from "./ChatSearchArgs.js";
import { searchNodeSessionHistory } from "./NodeSessionSearchPort.js";
export { parseChatSearchArgs };
/**
 * @deprecated Application consumers must receive SessionSearchPort through
 * composition. This facade preserves existing direct embeddings.
 */
export function searchChatHistory(options) {
    return searchNodeSessionHistory(options);
}
