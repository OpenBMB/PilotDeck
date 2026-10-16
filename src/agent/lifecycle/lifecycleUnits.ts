import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";

export interface LifecycleUnitDescriptor<S extends string = string> {
  readonly id: string;
  readonly scope: "session" | "turn" | "iteration";
  readonly stage: S;
  readonly execution: "awaited";
  readonly owner: string;
  readonly before: readonly string[];
  readonly after: readonly string[];
  /** One-based execution position within the stage. */
  readonly order: number;
}

interface UnitInvocation<S extends string> {
  readonly sessionId: string;
  readonly turnId: string;
  readonly runId: string;
  readonly unitId: string;
  readonly stage: S;
  readonly invocationId: string;
}

export type LifecycleUnitEvent<S extends string = string> = UnitInvocation<S> & (
  | { readonly type: "started" }
  | { readonly type: "completed"; readonly durationMs: number; readonly decision: "proceed" | "retry" | "stop" }
  | { readonly type: "failed"; readonly durationMs: number; readonly error: string }
  | { readonly type: "cancelled"; readonly durationMs: number }
  | { readonly type: "skipped"; readonly durationMs: 0; readonly reason: "retry" | "stop" | "failed" | "cancelled" | "precondition" }
);
export type LifecycleUnitEventHandler<S extends string = string> = (event: LifecycleUnitEvent<S>) => void | Promise<void>;

export class LifecycleUnitEvents<S extends string = string> {
  private readonly handlers = new Set<LifecycleUnitEventHandler<S>>();

  constructor(private readonly warningPrefix = "[lifecycle:unit-observer]") {}

  subscribe(handler: LifecycleUnitEventHandler<S>): () => void {
    this.handlers.add(handler);
    return () => { this.handlers.delete(handler); };
  }

  emit(event: LifecycleUnitEvent<S>): void {
    RuntimeObservation.current()?.lifecycle(event);
    for (const handler of [...this.handlers]) {
      try {
        const result = handler(Object.freeze({ ...event }));
        if (result) void Promise.resolve(result).catch(error => this.warn(error));
      } catch (error) { this.warn(error); }
    }
  }

  private warn(error: unknown): void {
    try { console.warn(this.warningPrefix, error); } catch { /* Diagnostics cannot fail execution. */ }
  }
}
