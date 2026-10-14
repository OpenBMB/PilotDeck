import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentLoopHost } from "../../loop/AgentLoopInput.js";

/** 每个 turn 的提交收据；不复制 mailbox，仅防止重放重复保存或确认。 */
export class HostSteerCommit {
  private readonly commits = new Map<string, Promise<CanonicalMessage>>();
  private readonly durable = new Map<string, CanonicalMessage>();
  private readonly applied = new Set<string>();

  constructor(
    private readonly steer: AgentLoopHost["steer"],
    private readonly project: (message: CanonicalMessage) => CanonicalMessage,
  ) {}

  persist(itemId: string, message: CanonicalMessage): Promise<CanonicalMessage> {
    const prior = this.commits.get(itemId);
    if (prior) return prior;
    const commit = Promise.resolve().then(async () => {
      if (!this.steer?.persistSteerMessage) throw new Error("Steer requires persist_steer capability.");
      const canonical = this.project(message);
      const saved = await this.steer.persistSteerMessage(itemId, canonical) ?? canonical;
      this.durable.set(itemId, saved);
      return saved;
    });
    this.commits.set(itemId, commit);
    return commit;
  }

  /** 旧 sidecar 未提交即报告 applied 时拒绝；成功确认后才允许对外转发。 */
  confirm(itemId: string, authorize: (itemId: string) => void): CanonicalMessage | undefined {
    const message = this.durable.get(itemId);
    if (!message) throw new Error(`Steer ${itemId} was applied without persist_steer.`);
    if (this.applied.has(itemId)) return undefined;
    authorize(itemId);
    this.steer?.onSteerApplied?.(itemId, message);
    this.applied.add(itemId);
    return message;
  }
}
