import { CommitResultUnknownError } from "../runtime/context/CommitReceipt.js";
import { freezeDeep } from "../runtime/context/ContextStore.js";
import { isDeepStrictEqual } from "node:util";
import { logLoopCatch } from "../loop/catchLogging.js";
/** 组合领取、持久化、宿主投影和结束回收，不再复制一份待确认队列。 */
export class TurnSteerDelivery {
    sessionId;
    turnId;
    mailbox;
    host;
    commits = new Map();
    saved = new Map();
    projected = new Set();
    acknowledged = new Set();
    unknown = new Map();
    closing = false;
    closure;
    constructor(sessionId, turnId, mailbox, persist, project) {
        this.sessionId = sessionId;
        this.turnId = turnId;
        this.mailbox = mailbox;
        const inputs = new Map();
        const commit = (itemId, message) => {
            const previous = this.commits.get(itemId);
            if (previous && !isDeepStrictEqual(inputs.get(itemId), message))
                return Promise.reject(new Error("Steer item payload conflict"));
            if (previous && !this.unknown.has(itemId))
                return previous;
            if (this.closing && !previous)
                return Promise.reject(new Error("Steer delivery is closing"));
            this.unknown.delete(itemId);
            const stable = structuredClone(message);
            inputs.set(itemId, structuredClone(stable));
            const pending = Promise.resolve().then(async () => {
                await mailbox.claim(itemId);
                const receipt = await persist(stable, itemId) ?? { receiptId: `${turnId}:steer:${itemId}`, operationId: `${turnId}:steer:${itemId}`,
                    owner: "host.steer", confirmation: "confirmation-only", entries: [] };
                if (receipt.confirmation === "unknown")
                    throw new CommitResultUnknownError(receipt);
                const committed = structuredClone({ message: stable, receipt });
                freezeDeep(committed);
                this.saved.set(itemId, committed);
                return committed;
            }).catch(error => {
                logLoopCatch("turn-steer:commit", error, "warn", { sessionId, turnId });
                if (error instanceof CommitResultUnknownError)
                    this.unknown.set(itemId, error);
                throw error;
            });
            this.commits.set(itemId, pending);
            return pending;
        };
        this.host = {
            commitSteerMessage: commit,
            drainSteerMessages: () => mailbox.drain(),
            drainOrCloseSteerMailbox: () => mailbox.drainOrClose(),
            persistSteerMessage: async (itemId, message) => {
                return (await commit(itemId, message)).message;
            },
            onSteerApplied: (itemId, message) => {
                const committed = this.saved.get(itemId);
                if (!committed || !isDeepStrictEqual(committed.message, message))
                    throw new Error("Steer applied message has no matching saved candidate");
                if (this.acknowledged.has(itemId))
                    return;
                if (!this.projected.has(itemId)) {
                    project(committed.message);
                    this.projected.add(itemId);
                }
                if (!mailbox.ack(itemId))
                    throw new CommitResultUnknownError(committed.receipt);
                this.acknowledged.add(itemId);
            },
        };
    }
    open() {
        this.mailbox.open();
    }
    close() {
        this.closing = true;
        if (this.closure)
            return this.closure.then(() => []);
        return this.closure = this.closeSettled().catch(error => {
            logLoopCatch("turn-steer:close", error, "warn", { sessionId: this.sessionId, turnId: this.turnId });
            this.closure = undefined;
            throw error;
        });
    }
    async closeSettled() {
        // Same-item reconciliation may replace a pending promise during close.
        while (true) {
            const pending = [...this.commits.values()];
            await Promise.allSettled(pending);
            if ([...this.commits.values()].every((value, index) => value === pending[index]))
                break;
        }
        const unknown = this.unknown.values().next().value;
        if (unknown)
            throw unknown;
        for (const [itemId, committed] of this.saved) {
            if (!this.acknowledged.has(itemId))
                throw new CommitResultUnknownError(committed.receipt);
        }
        return (await this.mailbox.close()).map(({ itemId }) => ({
            type: "steer_unapplied",
            sessionId: this.sessionId,
            turnId: this.turnId,
            itemId,
            reason: "turn_ended",
        }));
    }
}
