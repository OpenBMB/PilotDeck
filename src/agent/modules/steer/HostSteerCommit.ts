import type { CanonicalMessage } from "../../../model/index.js";
import type { AgentLoopHost } from "../../loop/AgentLoopInput.js";
import { isDeepStrictEqual } from "node:util";
import { CommitResultUnknownError } from "../../runtime/context/CommitReceipt.js";
import { freezeDeep } from "../../runtime/context/ContextStore.js";
import { logLoopCatch } from "../../loop/catchLogging.js";

/** 每个 turn 的提交收据；不复制 mailbox，仅防止重放重复保存或确认。 */
export class HostSteerCommit {
  private readonly commits = new Map<string, Promise<CanonicalMessage>>();
  private readonly inputs = new Map<string, CanonicalMessage>();
  private readonly durable = new Map<string, CanonicalMessage>();
  private readonly applied = new Set<string>();
  private readonly authorized = new Set<string>();
  private readonly unknown = new Set<string>();
  private readonly receipts = new Map<string, import("../../runtime/context/CommitReceipt.js").CommitReceipt>();

  constructor(
    private readonly steer: AgentLoopHost["steer"],
    private readonly project: (message: CanonicalMessage) => CanonicalMessage,
  ) {}

  persist(itemId: string, message: CanonicalMessage): Promise<CanonicalMessage> {
    const prior = this.commits.get(itemId);
    if (prior && !isDeepStrictEqual(this.inputs.get(itemId), message)) return Promise.reject(new Error("Steer item payload conflict"));
    if (prior && !this.unknown.has(itemId)) return prior;
    this.unknown.delete(itemId);
    const stable = structuredClone(message);
    this.inputs.set(itemId, structuredClone(stable));
    const commit = Promise.resolve().then(async () => {
      const canonical = this.project(stable);
      let saved: CanonicalMessage;
      if (this.steer?.commitSteerMessage) {
        const committed = await this.steer.commitSteerMessage(itemId, canonical);
        saved = committed.message;
        this.receipts.set(itemId, freezeDeep(structuredClone(committed.receipt)));
        if (committed.receipt.confirmation === "unknown") throw new CommitResultUnknownError(committed.receipt);
      } else {
        if (!this.steer?.persistSteerMessage) throw new Error("Steer requires persist_steer capability.");
        saved = await this.steer.persistSteerMessage(itemId, canonical) ?? canonical;
      }
      const durable = structuredClone(saved);
      freezeDeep(durable);
      this.durable.set(itemId, durable);
      return durable;
    }).catch(error => {
      logLoopCatch("host-steer:commit", error, "warn");
      if (error instanceof CommitResultUnknownError) this.unknown.add(itemId);
      throw error;
    });
    this.commits.set(itemId, commit);
    return commit;
  }

  receipt(itemId: string) { return this.receipts.get(itemId); }

  /** 旧 sidecar 未提交即报告 applied 时拒绝；成功确认后才允许对外转发。 */
  confirm(itemId: string, authorize: (itemId: string) => void): CanonicalMessage | undefined {
    const message = this.durable.get(itemId);
    if (!message) throw new Error(`Steer ${itemId} was applied without persist_steer.`);
    if (this.applied.has(itemId)) return undefined;
    if (!this.authorized.has(itemId)) {
      authorize(itemId);
      this.authorized.add(itemId);
    }
    this.steer?.onSteerApplied?.(itemId, message);
    this.applied.add(itemId);
    return message;
  }
}
