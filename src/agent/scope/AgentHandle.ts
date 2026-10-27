import { randomUUID } from "node:crypto";
import type { CanonicalMessage } from "../../model/index.js";
import type { AgentEvent } from "../protocol/events.js";
import type { AgentInput, AgentSubmitOptions } from "../protocol/input.js";
import type { AgentSession, AgentSessionRuntimeReloadSnapshot } from "../session/AgentSession.js";
import type { AgentCancelSteerResult, AgentSteerResult } from "../protocol/steer.js";
import type { AgentQueuedTurn } from "../session/AgentTurnInbox.js";
import type { ManualCompactionResult } from "../session/ManualCompactionController.js";
import { createTurnObservation } from "../runtime/observation/TraceStore.js";
import type { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import {
  combineSessionModuleAssemblySnapshots,
  readSessionModuleAssemblySnapshot,
  sessionModuleAssembly,
  sessionModuleAssemblySnapshot,
  type SessionModuleAssemblySnapshot,
} from "../../session/storage/SessionModuleAssembly.js";

export type AgentHandleState = "active" | "draining" | "disposed" | "dispose_failed";

export type AgentHandleOptions = {
  observation?: RuntimeObservation;
  onDispose?: () => void | Promise<void>;
  /**
   * Runs after the handle crosses the admission cutoff and before its owned
   * resources are drained. Scoped owners use this to propagate teardown to
   * dynamically-owned descendants.
   */
  onDisposeStart?: (reason: string) => void | Promise<void>;
  uuid?: () => string;
  onQueuedTurnError?: (error: unknown, turn: AgentQueuedTurn) => void | Promise<void>;
};

export type AgentFollowupOptions = AgentSubmitOptions & {
  itemId?: string;
  /** Owns admission only; cancellation after durable enqueue does not retract accepted input. */
  abortSignal?: AbortSignal;
  /** Revalidates transient caller authority at the durable enqueue boundary. */
  authorizeAdmission?: () => void;
};

/** An idle-only operation owned by a live agent rather than a user turn. */
export type AgentMaintenanceTask<Result> = (signal: AbortSignal) => Promise<Result>;

export type AgentCompactOptions = {
  abortSignal?: AbortSignal;
  turnId?: string;
  workspaceId?: string;
  execution?: Pick<import("../modules/protocol.js").ModelExecutionContext,
    "runId" | "operationId" | "idempotencyKey" | "operationDeadline" | "workspaceId" | "storageConfigVersion" | "invocationLogSink">;
  observation?: RuntimeObservation;
};

export class AgentHandle {
  readonly moduleAssemblyRecords;
  private readonly moduleAssembly: SessionModuleAssemblySnapshot;
  private readonly handleId = randomUUID();
  private handleState: AgentHandleState = "active";
  private activeRuns = 0;
  private idlePromise?: Promise<void>;
  private resolveIdle?: () => void;
  private activeRunIdlePromise?: Promise<void>;
  private resolveActiveRunIdle?: () => void;
  private disposePromise?: Promise<void>;
  private queuedPumpPromise?: Promise<void>;
  private queuedPumpBlocked = false;
  private maintenanceReserved = false;
  private maintenanceController?: AbortController;
  private admissionTail: Promise<void> = Promise.resolve();
  private readonly disposeStartListeners = new Set<(reason: string) => void | Promise<void>>();

  constructor(
    readonly session: AgentSession,
    private readonly options: AgentHandleOptions = {},
  ) {
    this.moduleAssemblyRecords = Object.freeze([Object.freeze({ ...sessionModuleAssembly({ moduleId: "session.handle",
      scope: { kind: "session", id: `${this.sessionId}:${this.handleId}` }, implementationId: "AgentHandle", owner: "AgentHandle",
      port: this, requiredMethods: ["submit", "dispose", "abort", "followup"],
      state: [{ entity: "agent.handle", field: "admission", kind: "authority", source: "AgentHandle",
        revision: "handle instance", persistenceOwner: "process-local lifecycle" }], entities: ["agent.handle"],
      lifecycle: { activate: "Constructor opens admission.", ready: "Session must already be constructed.",
        stopAccepting: "dispose synchronously enters draining.", drain: "Wait admitted commands and active iterators.",
        dispose: "Confirm disposed only after successful owned cleanup.", rollback: "Retain dispose_failed and original rejection." },
    }), instanceId: `session.handle:${this.handleId}`, instancePolicy: "parallel" as const })]);
    const sessionAssembly = readSessionModuleAssemblySnapshot(session);
    if (sessionAssembly && sessionAssembly.bindings.filter(binding => binding.value === session
      && !binding.record.owner.startsWith("borrowed;")).length !== 1) {
      throw new TypeError("Exact selected AgentSession producer binding is required.");
    }
    this.moduleAssembly = combineSessionModuleAssemblySnapshots([
      ...(sessionAssembly ? [sessionAssembly] : []),
      sessionModuleAssemblySnapshot(this.moduleAssemblyRecords,
        this.moduleAssemblyRecords.map(record => ({ value: this, record }))),
    ]);
    this.recordState("created");
  }

  getModuleAssemblySnapshot(): SessionModuleAssemblySnapshot {
    return this.moduleAssembly;
  }

  private recordState(action: string): void {
    this.options.observation?.child({ sessionId: this.sessionId }).record("lifecycle", `agent.handle.${action}`, {
      state: this.handleState,
      entityChange: { entity: { type: "agent.handle", id: this.handleId, owner: "agent-handle", scope: "session" },
        action, phase: this.handleState === "dispose_failed" ? "failed" : this.handleState === "draining" ? "started" : "confirmed",
        ...(this.handleState === "dispose_failed" ? { reason: "owned_cleanup_failed" } : {}) },
    });
  }

  get state(): AgentHandleState {
    return this.handleState;
  }

  get sessionId(): string {
    return this.session.sessionId;
  }

  get inFlight(): number {
    return this.activeRuns;
  }

  async *submit(
    input: AgentInput,
    submitOptions: AgentSubmitOptions = {},
  ): AsyncGenerator<AgentEvent, void, unknown> {
    this.assertActive("submit a turn");
    if (this.activeRuns > 0 || this.pendingTurnCount() > 0 || this.queuedPumpPromise || this.maintenanceReserved) {
      throw new Error("Agent handle already has an active turn.");
    }

    const turnId = submitOptions.turnId ?? this.nextId();
    const observation = createTurnObservation(submitOptions, this.sessionId, turnId);
    const releaseObservation = observation.retainProducer();
    this.activeRuns += 1;
    try {
      yield* this.session.submit(input, { ...submitOptions, turnId, observation });
    } finally {
      this.releaseRun();
      observation.record("lifecycle", "turn.settled", { inFlight: this.activeRuns });
      releaseObservation();
    }
  }

  /**
   * Durably admit one ordinary next-turn input and wake this agent's owner.
   * The returned id identifies admission only; it is not a result handle.
   */
  async followup(
    input: AgentInput,
    options: AgentFollowupOptions = {},
  ): Promise<{ itemId: string; turnId: string }> {
    this.assertActive("enqueue a follow-up turn");
    const {
      itemId: requestedItemId,
      turnId: requestedTurnId,
      abortSignal,
      authorizeAdmission,
      ...submitOptions
    } = options;
    throwIfAdmissionAborted(abortSignal);
    authorizeAdmission?.();
    const itemId = requestedItemId ?? this.nextId();
    const turnId = requestedTurnId ?? this.nextId();
    return this.enqueueAdmission(async () => {
      this.assertActive("enqueue a follow-up turn");
      throwIfAdmissionAborted(abortSignal);
      authorizeAdmission?.();
      const turn: AgentQueuedTurn = { itemId, turnId, input, submitOptions };
      await this.session.enqueueTurn(turn);
      this.queuedPumpBlocked = false;
      this.startQueuedPump();
      return { itemId, turnId };
    });
  }

  pendingTurns(): readonly AgentQueuedTurn[] {
    return this.session.pendingTurns();
  }

  /**
   * Explicit cold-recovery admission for the original durable queue owner.
   * The caller must supply the exact pending item and turn identities; this
   * does not create a replacement inbox item or rerun a completed child.
   */
  recoverQueuedTurn(itemId: string, turnId: string): void {
    this.assertActive("recover a queued turn");
    const pending = this.session.pendingTurns()[0];
    if (!pending || pending.itemId !== itemId || pending.turnId !== turnId) {
      throw new Error(`Queued turn ${itemId} is not the next FIFO admission.`);
    }
    this.queuedPumpBlocked = false;
    this.startQueuedPump();
  }

  /**
   * Reserve the next admission slot for a non-turn maintenance operation.
   * Ordinary follow-ups admitted after this call remain FIFO behind it; a
   * direct turn or a second maintenance request is rejected while it owns the
   * idle slot. Disposal and `abort()` cancel the task through its owned signal.
   */
  runMaintenance<Result>(task: AgentMaintenanceTask<Result>): Promise<Result> {
    this.assertActive("run maintenance");
    if (!this.isIdle() || this.maintenanceReserved) {
      throw new Error("Agent handle is not idle for maintenance.");
    }
    this.maintenanceReserved = true;
    const controller = new AbortController();
    // Publish cancellation ownership before waiting on admissionTail. A
    // concurrent abort/dispose must cancel a reserved maintenance task even
    // when an earlier admission is still draining.
    this.maintenanceController = controller;
    return this.enqueueAdmission(async () => {
      try {
        this.assertActive("run maintenance");
        if (this.activeRuns > 0 || this.pendingTurnCount() > 0 || this.queuedPumpPromise) {
          throw new Error("Agent handle is not idle for maintenance.");
        }
        throwIfAdmissionAborted(controller.signal);
        return await task(controller.signal);
      } finally {
        if (this.maintenanceController === controller) {
          this.maintenanceController = undefined;
        }
        this.maintenanceReserved = false;
        this.notifyIdle();
      }
    });
  }

  /** Run the session-owned manual compaction consumer in the reserved idle slot. */
  compact(options: AgentCompactOptions = {}): Promise<ManualCompactionResult> {
    const turnId = options.turnId ?? this.nextId();
    const observation = createTurnObservation({
      observation: options.observation,
      workspaceId: options.workspaceId ?? options.execution?.workspaceId,
      execution: options.execution,
    }, this.sessionId, turnId);
    const releaseObservation = observation.retainProducer();
    try {
      return this.runMaintenance(async (maintenanceSignal) => {
        const abortSignal = options.abortSignal
          ? AbortSignal.any([maintenanceSignal, options.abortSignal])
          : maintenanceSignal;
        return await observation.run(() => this.session.compact({
          abortSignal,
          turnId,
          execution: options.execution,
          observation,
        }));
      }).finally(releaseObservation);
    } catch (error) {
      logCaughtError("src/agent/scope/AgentHandle.ts:197 compact admission", error, { sessionId: this.sessionId, turnId });
      releaseObservation();
      throw error;
    }
  }

  discardQueuedTurn(itemId: string): Promise<boolean> {
    if (this.handleState !== "active") return Promise.resolve(false);
    return this.enqueueAdmission(() => this.session.discardQueuedTurn(itemId, "cancelled"));
  }

  abort(reason?: string): void {
    if (this.handleState === "disposed" || this.handleState === "dispose_failed") return;
    this.maintenanceController?.abort(reason);
    this.session.abort(reason);
  }

  steer(input: {
    turnId: string;
    itemId: string;
    message: CanonicalMessage;
    allowedReadFiles?: string[];
  }): Promise<AgentSteerResult> {
    if (this.handleState !== "active") {
      return Promise.resolve({ accepted: false, reason: "no_active_turn" });
    }
    return this.session.steer(input);
  }

  cancelSteer(input: { turnId: string; itemId: string }): Promise<AgentCancelSteerResult> {
    if (this.handleState !== "active") {
      return Promise.resolve({ cancelled: false, reason: "no_active_turn" });
    }
    return this.session.cancelSteer(input);
  }

  snapshot(): ReturnType<AgentSession["snapshot"]> {
    return this.session.snapshot();
  }

  snapshotForRuntimeReload(): AgentSessionRuntimeReloadSnapshot {
    return this.session.snapshotForRuntimeReload();
  }

  async *replay(): AsyncGenerator<AgentEvent, void, unknown> {
    yield* this.session.replay();
  }

  whenIdle(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    if (!this.idlePromise) {
      this.idlePromise = new Promise<void>((resolve) => {
        this.resolveIdle = resolve;
      });
    }
    return this.idlePromise;
  }

  /**
   * Register a teardown propagation hook. The hook runs once, after this
   * handle becomes non-admitting and before its own queues/resources drain.
   * This is intentionally a small lifecycle seam rather than exposing the
   * handle's internals to composition code.
   */
  addDisposeStartListener(listener: (reason: string) => void | Promise<void>): () => void {
    if (this.handleState !== "active") {
      void Promise.resolve(listener("agent_handle_already_disposing")).catch((caughtError: unknown) => {
        logCaughtError("src/agent/scope/AgentHandle.ts:262 disposeStartListener", caughtError, { sessionId: this.sessionId });
        return undefined;
      });
      return () => undefined;
    }
    this.disposeStartListeners.add(listener);
    return () => this.disposeStartListeners.delete(listener);
  }

  dispose(reason = "agent_handle_disposed"): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.handleState = "draining";
    this.recordState("draining");
    this.disposePromise = this.finishDispose(reason).catch((error: unknown) => {
      this.handleState = "dispose_failed";
      this.recordState("dispose_failed");
      throw error;
    });
    return this.disposePromise;
  }

  private async finishDispose(reason: string): Promise<void> {
    const errors: unknown[] = [];
    const disposeStart = [
      ...(this.options.onDisposeStart ? [this.options.onDisposeStart] : []),
      ...this.disposeStartListeners,
    ];
    // Preserve the historic synchronous abort cutoff when nobody registered a
    // descendant owner. A needless await here would let an active turn advance
    // before this handle's cancellation is observed.
    if (disposeStart.length > 0) {
      const startResults = await Promise.allSettled(disposeStart.map(async (listener) => listener(reason)));
      for (const result of startResults) {
        if (result.status === "rejected") {
          logCaughtError("src/agent/scope/AgentHandle.ts:290 disposeStart listener", result.reason, { sessionId: this.sessionId });
          errors.push(result.reason);
        }
      }
    }
    if (this.maintenanceReserved) {
      this.maintenanceController?.abort(reason);
    }
    if (this.activeRuns > 0) {
      try {
        this.session.abort(reason);
      } catch (error) {
        logCaughtError("src/agent/scope/AgentHandle.ts:297 session.abort", error, { sessionId: this.sessionId });
        errors.push(error);
      }
    }
    await this.admissionTail;
    if (typeof this.session.discardQueuedTurns === "function") {
      try {
        await this.session.discardQueuedTurns("agent_disposed");
      } catch (error) {
        logCaughtError("src/agent/scope/AgentHandle.ts:305 session.discardQueuedTurns", error, { sessionId: this.sessionId });
        errors.push(error);
      }
    }

    await this.waitForNoActiveRun();
    await this.queuedPumpPromise;
    try {
      await this.options.onDispose?.();
    } catch (error) {
      logCaughtError("src/agent/scope/AgentHandle.ts:314 onDispose", error, { sessionId: this.sessionId });
      errors.push(error);
    }

    if (errors.length > 0) {
      throw new AggregateError(errors, "Failed to dispose agent handle.");
    }
    this.handleState = "disposed";
    this.recordState("disposed");
  }

  private startQueuedPump(): void {
    if (this.queuedPumpPromise !== undefined || this.queuedPumpBlocked) return;
    this.queuedPumpPromise = this.runQueuedPump().finally(() => {
      this.queuedPumpPromise = undefined;
      if (
        this.pendingTurnCount() > 0
        && this.handleState === "active"
        && !this.queuedPumpBlocked
      ) this.startQueuedPump();
      this.notifyIdle();
    });
  }

  private async runQueuedPump(): Promise<void> {
    while (this.handleState === "active") {
      if (this.activeRuns > 0) {
        await this.waitForNoActiveRun();
        continue;
      }
      let turn: AgentQueuedTurn | undefined;
      let iterator: AsyncGenerator<AgentEvent, void, unknown> | undefined;
      let releaseObservation: (() => void) | undefined;
      try {
        const started = await this.enqueueAdmission(async () => {
          if (this.handleState !== "active") return undefined;
          const next = this.session.pendingTurns()[0];
          if (!next) return undefined;
          const observation = createTurnObservation(next.submitOptions, this.sessionId, next.turnId);
          turn = { ...next, submitOptions: { ...next.submitOptions, observation } };
          releaseObservation = observation.retainProducer();
          this.activeRuns += 1;
          const stream = this.session.submitQueuedTurn(turn);
          try {
            const first = await stream.next();
            return { turn, stream, first };
          } catch (error) {
            logCaughtError("src/agent/scope/AgentHandle.ts:371 queued iterator start", error, { sessionId: this.sessionId, turnId: turn?.turnId });
            this.releaseRun();
            throw error;
          }
        });
        if (!started) return;
        turn = started.turn;
        iterator = started.stream;
        while (!(await iterator.next()).done) {
          // Follow-up has admission semantics, not a second result stream.
        }
      } catch (error) {
        logCaughtError("src/agent/scope/AgentHandle.ts:371 queuedPump", error, { sessionId: this.sessionId, turnId: turn?.turnId });
        try {
          if (turn) await this.options.onQueuedTurnError?.(error, turn);
        } catch (caughtError) {
          logCaughtError("src/agent/scope/AgentHandle.ts:374 onQueuedTurnError", caughtError, { sessionId: this.sessionId, turnId: turn?.turnId });
          // Diagnostics cannot change queue ownership or turn settlement.
        }
        this.queuedPumpBlocked = true;
        return;
      } finally {
        if (iterator) {
          this.releaseRun();
          turn?.submitOptions.observation?.record("lifecycle", "turn.settled", { inFlight: this.activeRuns });
        }
        releaseObservation?.();
      }
    }
  }

  private releaseRun(): void {
    this.activeRuns -= 1;
    if (this.activeRuns === 0) {
      this.resolveActiveRunIdle?.();
      this.resolveActiveRunIdle = undefined;
      this.activeRunIdlePromise = undefined;
    }
    this.notifyIdle();
  }

  private waitForNoActiveRun(): Promise<void> {
    if (this.activeRuns === 0) return Promise.resolve();
    if (!this.activeRunIdlePromise) {
      this.activeRunIdlePromise = new Promise<void>((resolve) => {
        this.resolveActiveRunIdle = resolve;
      });
    }
    return this.activeRunIdlePromise;
  }

  private isIdle(): boolean {
    return this.activeRuns === 0
      && this.pendingTurnCount() === 0
      && this.queuedPumpPromise === undefined
      && !this.maintenanceReserved;
  }

  private pendingTurnCount(): number {
    return typeof this.session.pendingTurnCount === "number" ? this.session.pendingTurnCount : 0;
  }

  private notifyIdle(): void {
    if (!this.isIdle()) return;
    this.resolveIdle?.();
    this.resolveIdle = undefined;
    this.idlePromise = undefined;
  }

  private enqueueAdmission<Result>(operation: () => Promise<Result>): Promise<Result> {
    const result = this.admissionTail.then(operation, operation);
    this.admissionTail = result.then(() => undefined, (error: unknown) => {
      logCaughtError("src/agent/scope/AgentHandle.ts:438 admissionTail rejection", error, { sessionId: this.sessionId });
      return undefined;
    });
    return result;
  }

  private nextId(): string {
    return this.options.uuid?.() ?? randomUUID();
  }

  private assertActive(action: string): void {
    if (this.handleState !== "active") {
      throw new Error(`Cannot ${action}; agent handle is ${this.handleState}.`);
    }
  }
}

function throwIfAdmissionAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  throw new Error(`Agent follow-up admission aborted: ${String(signal.reason ?? "aborted")}`);
}

export function asAgentHandle(
  session: AgentSession | AgentHandle,
  options: AgentHandleOptions = {},
): AgentHandle {
  if (session instanceof AgentHandle) return session;
  return new AgentHandle(session, {
    ...options,
    onDispose: async () => {
      const results = await Promise.allSettled([
        typeof (session as { dispose?: unknown }).dispose === "function"
          ? session.dispose()
          : Promise.resolve(),
        options.onDispose?.() ?? Promise.resolve(),
      ]);
      const errors = results
        .filter((result): result is PromiseRejectedResult => result.status === "rejected")
        .map((result) => {
          logCaughtError("src/agent/scope/AgentHandle.ts:476 session disposal", result.reason, { sessionId: session.sessionId });
          return result.reason;
        });
      if (errors.length > 0) {
        throw new AggregateError(errors, "Failed to dispose agent session.");
      }
    },
  });
}
