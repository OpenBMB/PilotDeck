import { randomUUID } from "node:crypto";
import { LifecycleUnitEvents, type LifecycleUnitDescriptor } from "../lifecycle/lifecycleUnits.js";
import { orderLifecycleUnits } from "../lifecycle/ordering.js";
import { logLoopCatch } from "../loop/catchLogging.js";

export type HostTurnStage = "hostStart" | "hostInput" | "hostInputHooks" | "hostFinalize" | "hostSettle";

/** Host-only closures bind narrow capabilities, never a mutable Session or Loop frame. */
export interface HostTurnUnit {
  readonly id: string;
  readonly owner: string;
  readonly stage: HostTurnStage;
  readonly before?: readonly string[];
  readonly after?: readonly string[];
  readonly enabled?: () => boolean;
  execute(): void | Promise<void>;
  /** TurnRunner owns recovery and diagnostics; an unhandled failure propagates. */
  onFailure?(error: unknown): void;
}

interface ResolvedHostTurnUnit {
  readonly descriptor: LifecycleUnitDescriptor<HostTurnStage>;
  readonly unit: HostTurnUnit;
}

export class HostTurnUnitRuntime {
  private units = new Map<HostTurnStage, ResolvedHostTurnUnit[]>();

  constructor(
    private readonly identity: { sessionId: string; turnId: string; runId: string },
    private readonly events: LifecycleUnitEvents<HostTurnStage>,
  ) {}

  initialize(definitions: readonly HostTurnUnit[]): void {
    this.units.clear();
    if (new Set(definitions.map(unit => unit.id)).size !== definitions.length) {
      throw new Error("Duplicate host lifecycle unit identity");
    }
    const resolved = new Map<HostTurnStage, ResolvedHostTurnUnit[]>();
    for (const stage of ["hostStart", "hostInput", "hostInputHooks", "hostFinalize", "hostSettle"] as const) {
      const ordered = orderLifecycleUnits(definitions.filter(unit => unit.stage === stage), unit => unit, `host unit ordering at ${stage}`);
      resolved.set(stage, ordered.map((unit, index) => ({
        unit,
        descriptor: {
          id: unit.id, owner: unit.owner, scope: "turn", stage, execution: "awaited",
          before: [...unit.before ?? []], after: [...unit.after ?? []], order: index + 1,
        },
      })));
    }
    this.units = resolved;
  }

  describeUnits(): LifecycleUnitDescriptor<HostTurnStage>[] {
    return structuredClone([...this.units.values()].flatMap(units => units.map(unit => unit.descriptor)));
  }

  async dispatch(stage: HostTurnStage): Promise<void> {
    const units = this.units.get(stage) ?? [];
    for (const [index, { descriptor, unit }] of units.entries()) {
      const invocation = { ...this.identity, unitId: descriptor.id, stage, invocationId: randomUUID() };
      if (unit.enabled && !unit.enabled()) {
        this.events.emit({ ...invocation, type: "skipped", durationMs: 0, reason: "precondition" });
        continue;
      }
      const startedAt = performance.now();
      this.events.emit({ ...invocation, type: "started" });
      try {
        // Commit and cleanup must settle even when the turn's abort signal fires.
        await unit.execute();
        this.events.emit({ ...invocation, type: "completed", durationMs: performance.now() - startedAt, decision: "proceed" });
      } catch (error) {
        logLoopCatch("host-turn:unit", error, "warn", invocation);
        this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - startedAt,
          error: error instanceof Error ? error.message : String(error) });
        try {
          if (!unit.onFailure) throw error;
          unit.onFailure(error);
        } catch (unhandled) {
          logLoopCatch("host-turn:unit-failure-handler", unhandled, "warn", invocation);
          for (const remaining of units.slice(index + 1)) {
            this.events.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(),
              type: "skipped", durationMs: 0, reason: "failed" });
          }
          throw unhandled;
        }
      }
    }
  }
}
