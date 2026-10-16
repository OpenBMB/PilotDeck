import type { AgentLoopHost } from "../AgentLoopInput.js";
import type { CanonicalMessage } from "../../../model/index.js";
import type { DeepReadonly, LoopSnapshot, LoopStage, StageAction } from "./protocol.js";
import type { AgentEvent } from "../../protocol/events.js";
import {
  LifecycleUnitEvents as SharedLifecycleUnitEvents,
  type LifecycleUnitDescriptor as SharedLifecycleUnitDescriptor,
  type LifecycleUnitEvent as SharedLifecycleUnitEvent,
  type LifecycleUnitEventHandler as SharedLifecycleUnitEventHandler,
} from "../../lifecycle/lifecycleUnits.js";

export type LifecycleUnitDescriptor<S extends string = LoopStage> = SharedLifecycleUnitDescriptor<S>;
export type LifecycleUnitEvent<S extends string = LoopStage> = SharedLifecycleUnitEvent<S>;
export type LifecycleUnitEventHandler<S extends string = LoopStage> = SharedLifecycleUnitEventHandler<S>;

export class LifecycleUnitEvents extends SharedLifecycleUnitEvents<LoopStage> {
  constructor() { super("[agent-loop:unit-observer]"); }
}

/** Internal capabilities are never included in external plugin services or snapshots. */
export interface InternalLifecycleUnit {
  readonly id: string;
  readonly owner: string;
  readonly stage: "beforeRequest" | "beforeComplete";
  readonly before: readonly string[];
  readonly after?: readonly string[];
  readonly policy: {
    readonly cancellation: "commit-boundary";
    readonly failure: "propagate";
    readonly retry: "internal";
  };
  execute(snapshot: DeepReadonly<LoopSnapshot>, capabilities: Readonly<{
    steer: AgentLoopHost["steer"];
  }>): AsyncGenerator<InternalUnitEffect, InternalUnitAction, unknown>;
}

export interface InternalUnitAction {
  decision?: { type: "retry"; reason: Extract<AgentEvent, { type: "turn_continued" }>["reason"] };
}

export type InternalUnitEffect = NonNullable<StageAction<"beforeRequest" | "beforeComplete">["effects"]>[number] | {
  type: "committedSteer";
  itemId: string;
  message: CanonicalMessage;
  receipt?: import("../../runtime/context/CommitReceipt.js").CommitReceipt;
};
