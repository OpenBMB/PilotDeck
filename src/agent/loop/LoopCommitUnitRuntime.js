import { randomUUID } from "node:crypto";
import { logLoopCatch } from "./catchLogging.js";
/** Fixed kernel operations retain their typed inputs and persistence ownership. */
export class LoopCommitUnitRuntime {
    identity;
    events;
    units = {};
    receiptPorts;
    constructor(identity, events, persistence, closePairs) {
        this.identity = identity;
        this.events = events;
        this.receiptPorts = persistence;
        if (persistence?.onDurableMessage || persistence?.commitMessage) {
            this.units["loop.commit.message"] = {
                descriptor: this.descriptor("loop.commit.message", "commitMessage", "iteration"),
                execute: message => persistence.onDurableMessage?.(message),
            };
        }
        if (persistence?.onCompactPersisted || persistence?.commitCompaction) {
            this.units["loop.commit.compaction"] = {
                descriptor: this.descriptor("loop.commit.compaction", "commitCompaction", "iteration"),
                execute: compact => persistence.onCompactPersisted?.(compact),
            };
        }
        this.units["loop.commit.close-pairs"] = {
            descriptor: this.descriptor("loop.commit.close-pairs", "closePairs", "turn"),
            enabled: () => closePairs.enabled(), execute: () => closePairs.execute(),
        };
    }
    describeUnits() {
        return structuredClone(Object.values(this.units).map(unit => unit.descriptor));
    }
    wrap(persistence) {
        return {
            ...persistence,
            ...(this.receiptPorts?.commitMessage ? { commitMessage: (message, operationId) => this.executeReceipt("loop.commit.message", () => this.receiptPorts.commitMessage(message, operationId)) } : {}),
            ...(this.receiptPorts?.commitCompaction ? { commitCompaction: (compact, operationId) => this.executeReceipt("loop.commit.compaction", () => this.receiptPorts.commitCompaction(compact, operationId)) } : {}),
            ...(this.units["loop.commit.message"] ? {
                onDurableMessage: (message) => this.execute("loop.commit.message", message),
            } : {}),
            ...(this.units["loop.commit.compaction"] ? {
                onCompactPersisted: (compact) => this.execute("loop.commit.compaction", compact),
            } : {}),
        };
    }
    async executeReceipt(id, save) {
        const invocation = { ...this.identity, unitId: id, stage: this.units[id].descriptor.stage, invocationId: randomUUID() };
        const started = performance.now();
        this.events.emit({ ...invocation, type: "started" });
        try {
            const receipt = await save();
            this.events.emit({ ...invocation, type: "completed", durationMs: performance.now() - started, decision: "proceed" });
            return receipt;
        }
        catch (error) {
            logLoopCatch("agent-loop:commit-receipt", error, "error", { ...this.identity, unitId: id });
            this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - started, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }
    async execute(id, input) {
        const unit = this.units[id];
        if (!unit)
            throw new Error(`Unregistered Loop commit unit: ${id}`);
        const invocation = { ...this.identity, unitId: id, stage: unit.descriptor.stage, invocationId: randomUUID() };
        if (unit.enabled && !unit.enabled()) {
            this.events.emit({ ...invocation, type: "skipped", durationMs: 0, reason: "precondition" });
            return;
        }
        const startedAt = performance.now();
        this.events.emit({ ...invocation, type: "started" });
        try {
            await unit.execute(input);
            this.events.emit({ ...invocation, type: "completed", durationMs: performance.now() - startedAt, decision: "proceed" });
        }
        catch (error) {
            logLoopCatch("agent-loop:commit-unit", error, "error", { ...this.identity, unitId: id });
            this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - startedAt,
                error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }
    descriptor(id, stage, scope) {
        return { id, stage, scope, owner: "AgentLoop", execution: "awaited", before: [], after: [], order: 1 };
    }
}
