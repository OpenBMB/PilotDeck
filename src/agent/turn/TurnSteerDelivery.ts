import type { CanonicalMessage } from "../../model/index.js";
import type { AgentLoopHost } from "../loop/AgentLoopInput.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentSteerMessage } from "../protocol/steer.js";

/** 绑定当前 turn 的宿主 mailbox；消息状态仅由 mailbox 持有。 */
export type TurnSteerPort = {
  open(): void;
  drain(): Promise<AgentSteerMessage[]>;
  drainOrClose(): Promise<{ messages: AgentSteerMessage[]; closed: boolean }>;
  claim(itemId: string): Promise<void>;
  ack(itemId: string): boolean;
  close(): Promise<AgentSteerMessage[]>;
};

/** 组合领取、持久化、宿主投影和结束回收，不再复制一份待确认队列。 */
export class TurnSteerDelivery {
  readonly host: NonNullable<AgentLoopHost["steer"]>;

  constructor(
    private readonly sessionId: string,
    private readonly turnId: string,
    private readonly mailbox: TurnSteerPort,
    persist: (message: CanonicalMessage) => void | Promise<void>,
    project: (message: CanonicalMessage) => void,
  ) {
    this.host = {
      drainSteerMessages: () => mailbox.drain(),
      drainOrCloseSteerMailbox: () => mailbox.drainOrClose(),
      persistSteerMessage: async (itemId, message) => {
        await mailbox.claim(itemId);
        await persist(message);
      },
      onSteerApplied: (itemId, message) => {
        // ack 与内存投影在同一同步步骤完成；重复确认不重复追加消息。
        if (mailbox.ack(itemId)) project(message);
      },
    };
  }

  open(): void {
    this.mailbox.open();
  }

  async close(): Promise<AgentEvent[]> {
    return (await this.mailbox.close()).map(({ itemId }) => ({
      type: "steer_unapplied",
      sessionId: this.sessionId,
      turnId: this.turnId,
      itemId,
      reason: "turn_ended",
    }));
  }
}
