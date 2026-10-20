import { randomUUID } from "node:crypto";
import type { CanonicalMessage } from "../../model/index.js";
import { LifecycleUnitEvents, type LifecycleUnitDescriptor } from "../lifecycle/lifecycleUnits.js";
import type { AgentLoopHost } from "./AgentLoopInput.js";
import type { LoopStage } from "./plugins/protocol.js";
import type { CommitReceipt } from "../runtime/context/CommitReceipt.js";
import { logLoopCatch } from "./catchLogging.js";

export type LoopCommitStage = "commitMessage" | "commitCompaction" | "closePairs";
export type AgentLoopUnitStage = LoopStage | LoopCommitStage;

interface CommitInputs {
  "loop.commit.message": CanonicalMessage;
  "loop.commit.compaction": Parameters<NonNullable<NonNullable<AgentLoopHost["persistence"]>["onCompactPersisted"]>>[0];
  "loop.commit.close-pairs": void;
}

type CommitUnits = { [K in keyof CommitInputs]?: {
  descriptor: LifecycleUnitDescriptor<LoopCommitStage>;
  enabled?: () => boolean;
  execute(input: CommitInputs[K]): void | Promise<void>;
} };

/** Fixed kernel operations retain their typed inputs and persistence ownership. */
export class LoopCommitUnitRuntime {
  private readonly units: CommitUnits = {};
  private readonly receiptPorts: AgentLoopHost["persistence"];

  constructor(
    private readonly identity: { sessionId: string; turnId: string; runId: string },
    private readonly events: LifecycleUnitEvents<AgentLoopUnitStage>,
    persistence: AgentLoopHost["persistence"],
    closePairs: { enabled(): boolean; execute(): Promise<void> },
  ) {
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

  describeUnits(): LifecycleUnitDescriptor<LoopCommitStage>[] {
    return structuredClone(Object.values(this.units).map(unit => unit.descriptor));
  }

  wrap(persistence: AgentLoopHost["persistence"]): AgentLoopHost["persistence"] {
    return {
      ...persistence,
      ...(this.receiptPorts?.commitMessage ? { commitMessage: (message: CanonicalMessage, operationId: string) =>
        this.executeReceipt("loop.commit.message", () => this.receiptPorts!.commitMessage!(message, operationId)) } : {}),
      ...(this.receiptPorts?.commitCompaction ? { commitCompaction: (compact: CommitInputs["loop.commit.compaction"], operationId: string) =>
        this.executeReceipt("loop.commit.compaction", () => this.receiptPorts!.commitCompaction!(compact, operationId)) } : {}),
      ...(this.units["loop.commit.message"] ? {
        onDurableMessage: (message: CanonicalMessage) => this.execute("loop.commit.message", message),
      } : {}),
      ...(this.units["loop.commit.compaction"] ? {
        onCompactPersisted: (compact: CommitInputs["loop.commit.compaction"]) => this.execute("loop.commit.compaction", compact),
      } : {}),
    };
  }

  private async executeReceipt(id: "loop.commit.message" | "loop.commit.compaction", save: () => Promise<CommitReceipt>): Promise<CommitReceipt> {
    const invocation = { ...this.identity, unitId: id, stage: this.units[id]!.descriptor.stage, invocationId: randomUUID() };
    const started = performance.now();
    this.events.emit({ ...invocation, type: "started" });
    try {
      const receipt = await save();
      this.events.emit({ ...invocation, type: "completed", durationMs: performance.now() - started, decision: "proceed" });
      return receipt;
    } catch (error) {
      logLoopCatch("agent-loop:commit-receipt", error, "error", { ...this.identity, unitId: id });
      this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - started, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  async execute<K extends keyof CommitInputs>(id: K, input: CommitInputs[K]): Promise<void> {
    const unit = this.units[id];
    if (!unit) throw new Error(`Unregistered Loop commit unit: ${id}`);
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
    } catch (error) {
      logLoopCatch("agent-loop:commit-unit", error, "error", { ...this.identity, unitId: id });
      this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - startedAt,
        error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  private descriptor(id: keyof CommitInputs, stage: LoopCommitStage,
    scope: "turn" | "iteration"): LifecycleUnitDescriptor<LoopCommitStage> {
    return { id, stage, scope, owner: "AgentLoop", execution: "awaited", before: [], after: [], order: 1 };
  }
}
