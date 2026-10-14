import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentLoopHost } from "../../loop/AgentLoopInput.js";
import type { AgentEvent } from "../../protocol/events.js";
import type { AgentSteerMessage } from "../../protocol/steer.js";

/** 循环只选择消费边界；保存成功后才能更新运行上下文和发出应用事实。 */
export async function* applySteerMessages(input: {
  pending: readonly AgentSteerMessage[];
  messages: CanonicalMessage[];
  steer: AgentLoopHost["steer"];
  sessionId: string;
  turnId: string;
}): AsyncGenerator<AgentEvent, void, unknown> {
  for (const item of input.pending) {
    if (!input.steer?.persistSteerMessage) throw new Error("Steer requires persist_steer capability.");
    const message = await input.steer.persistSteerMessage(item.itemId, item.message) ?? item.message;
    input.messages.push(message);
    yield { type: "steer_applied", sessionId: input.sessionId, turnId: input.turnId, itemId: item.itemId, message };
  }
}
