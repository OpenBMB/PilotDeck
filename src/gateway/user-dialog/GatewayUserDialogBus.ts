import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { GatewayUserDialogRequestEvent, GatewayUserDialogResponseInput, GatewayUserDialogConfirmation } from "../protocol/types.js";
import { DialogGatewayError } from "../dialog/errors.js";

export type GatewayUserDialogKind = "input" | "select" | "confirm" | "form";

export type GatewayUserDialogAnswer =
  | { type: "answered"; value: unknown }
  | { type: "cancelled"; reason?: string };

export type GatewayUserDialogPending = {
  requestId: string;
  dialogKind: GatewayUserDialogKind;
  toolCallId: string;
  toolName: string;
  /** Immutable request snapshot exposed to a reconnecting host renderer. */
  event: GatewayUserDialogRequestEvent;
  /** Validates answered values without consuming a still-pending dialog. */
  accepts(value: unknown): boolean;
  resolve(answer: GatewayUserDialogAnswer): void;
  reject(error: Error): void;
  /** Removes the durable pending record before an answer can resume a tool. */
  onSettled?(): void;
};

export type GatewayUserDialogLease = {
  leaseId: string;
  expiresAt: string;
};

export type GatewayUserDialogLeaseClaim =
  | { claimed: true; lease: GatewayUserDialogLease }
  | { claimed: false; reason: "claimed" | "not_pending"; expiresAt?: string };

/**
 * A non-authoritative change hint for remote renderers. The pending request,
 * lease and answer validation state remain in this bus; consumers that need
 * a snapshot must still call the Gateway list RPC.
 */
export type GatewayUserDialogChange =
  | {
      type: "requested";
      sessionKey: string;
      projectKey?: string;
      request: GatewayUserDialogRequestEvent;
    }
  | {
      type: "lease_changed";
      sessionKey: string;
      projectKey?: string;
      requestId: string;
      action: "claimed" | "released" | "expired";
      expiresAt?: string;
    }
  | {
      type: "settled";
      sessionKey: string;
      projectKey?: string;
      requestId: string;
      reason: string;
    };

export type GatewayUserDialogConsumeResult =
  | { entry: GatewayUserDialogPending }
  | { entry: undefined; reason: "not_pending" | "lease_required" };

export type GatewayUserDialogBusOptions = {
  now?: () => Date;
  uuid?: () => string;
  /** Called after a Gateway-owned dialog state mutation. */
  onChange?: (change: GatewayUserDialogChange) => void;
};

type ActiveLease = GatewayUserDialogLease & { expiresAtMs: number };
type DialogEntry = GatewayUserDialogPending & {
  terminal?: { settledAt: number; result?: GatewayUserDialogResponseInput["result"];
    confirmation?: GatewayUserDialogConfirmation; lease?: ActiveLease };
};
const TERMINAL_TTL_MS = 5 * 60_000;
const TERMINAL_LIMIT = 256;

/** Gateway-owned, per-session pending generic dialog store. */
export class GatewayUserDialogBus {
  private readonly bySession = new Map<string, Map<string, DialogEntry>>();
  private readonly leases = new Map<string, Map<string, ActiveLease>>();
  private readonly now: () => Date;
  private readonly uuid: () => string;
  private readonly onChange?: (change: GatewayUserDialogChange) => void;
  private closed = false;

  constructor(options: GatewayUserDialogBusOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.uuid = options.uuid ?? randomUUID;
    this.onChange = options.onChange;
  }

  register(sessionKey: string, entry: GatewayUserDialogPending): void {
    if (this.closed) throw new DialogGatewayError("USER_DIALOG_OWNER_CLOSED", "Dialog owner is closed.");
    this.prune(sessionKey);
    let bucket = this.bySession.get(sessionKey);
    if (!bucket) {
      bucket = new Map();
      this.bySession.set(sessionKey, bucket);
    }
    if (bucket.has(entry.requestId)) throw new DialogGatewayError("USER_DIALOG_ID_CONFLICT", "Dialog identity is already registered.");
    bucket.set(entry.requestId, { ...entry, event: structuredClone(entry.event) });
    this.emitChange({
      type: "requested",
      sessionKey,
      request: structuredClone(entry.event),
    });
  }

  consume(sessionKey: string, requestId: string, reason = "settled"): GatewayUserDialogPending | undefined {
    const bucket = this.bySession.get(sessionKey);
    if (!bucket) return undefined;
    const entry = bucket.get(requestId);
    if (!entry || entry.terminal) return undefined;
    this.remove(sessionKey, requestId, entry, reason);
    return entry;
  }

  /**
   * Resolves a dialog for an external renderer. A live lease is optional for
   * backwards compatibility, but when one exists its opaque id is required.
   * Native abort/turn cleanup intentionally continues to use `consume()` so
   * it cannot be held hostage by a disconnected renderer.
   */
  consumeForResponse(
    sessionKey: string,
    requestId: string,
    leaseId?: string,
    reason = "answered",
  ): GatewayUserDialogConsumeResult {
    const bucket = this.bySession.get(sessionKey);
    const entry = bucket?.get(requestId);
    if (!entry || entry.terminal) return { entry: undefined, reason: "not_pending" };
    const lease = this.activeLease(sessionKey, requestId);
    if (lease && lease.leaseId !== leaseId) {
      return { entry: undefined, reason: "lease_required" };
    }
    this.remove(sessionKey, requestId, entry, reason);
    return { entry };
  }

  peek(sessionKey: string, requestId: string): GatewayUserDialogPending | undefined {
    this.prune(sessionKey);
    const entry = this.bySession.get(sessionKey)?.get(requestId);
    return entry?.terminal ? undefined : entry;
  }

  hasPending(sessionKey: string, requestId: string): boolean {
    return this.peek(sessionKey, requestId) !== undefined;
  }

  /** Confirms only owner handoff, never tool execution or business consumption. */
  priorResponse(input: GatewayUserDialogResponseInput): { confirmation?: GatewayUserDialogConfirmation; delivered: boolean } | undefined {
    if (this.closed) return { delivered: false };
    this.prune(input.sessionKey);
    const entry = this.bySession.get(input.sessionKey)?.get(input.requestId);
    if (!entry) return undefined;
    this.validateIdentity(entry, input);
    const lease = entry.terminal?.lease ?? this.activeLease(input.sessionKey, input.requestId);
    if (lease && lease.expiresAtMs > this.now().getTime() && lease.leaseId !== input.leaseId) {
      throw new DialogGatewayError("USER_DIALOG_LEASE_REQUIRED", "The original dialog renderer lease is required.");
    }
    const result = structuredClone(input.result);
    if (entry.terminal) {
      if (!entry.terminal.result) return { delivered: false };
      if (!isDeepStrictEqual(entry.terminal.result, result)) {
        throw new DialogGatewayError("USER_DIALOG_RESPONSE_CONFLICT", "A different answer was already accepted.");
      }
      return { delivered: true, ...(entry.terminal.confirmation ? { confirmation: structuredClone(entry.terminal.confirmation) } : {}) };
    }
    return undefined;
  }

  respond(input: GatewayUserDialogResponseInput): { confirmation?: GatewayUserDialogConfirmation; delivered: boolean } | undefined {
    const prior = this.priorResponse(input);
    if (prior) return prior;
    const entry = this.bySession.get(input.sessionKey)?.get(input.requestId);
    if (!entry) return undefined;
    const result = structuredClone(input.result);
    if (result.behavior === "answered" && !entry.accepts(result.value)) {
      throw new DialogGatewayError("INVALID_USER_DIALOG_RESPONSE", "Answer does not match the pending dialog contract.");
    }
    const savedResult = structuredClone(result);
    this.remove(input.sessionKey, input.requestId, entry, result.behavior);
    entry.resolve(result.behavior === "answered" ? { type: "answered", value: result.value }
      : { type: "cancelled", ...(result.reason ? { reason: result.reason } : {}) });
    const wait = entry.event.wait;
    const confirmation: GatewayUserDialogConfirmation | undefined = wait ? {
      id: this.uuid(), waitId: wait.id, ...(wait.operationId ? { operationId: wait.operationId } : {}),
      generation: wait.generation, level: "process-local", accepted: true, handoff: "confirmed", consumption: "unavailable",
    } : undefined;
    entry.terminal = { ...entry.terminal!, result: savedResult, ...(confirmation ? { confirmation } : {}) };
    return { delivered: true, ...(confirmation ? { confirmation: structuredClone(confirmation) } : {}) };
  }

  private validateIdentity(entry: DialogEntry, input: GatewayUserDialogResponseInput): void {
    const wait = entry.event.wait;
    if ((input.wait !== undefined && !isDeepStrictEqual(input.wait, wait))
      || (wait && (wait.scope.sessionId !== input.sessionKey
        || (input.projectKey !== undefined && wait.scope.projectKey !== undefined && input.projectKey !== wait.scope.projectKey)))) {
      throw new DialogGatewayError("USER_DIALOG_IDENTITY_MISMATCH", "Dialog owner scope or generation does not match.");
    }
  }

  /**
   * Atomically reserves a live dialog for one renderer. The Gateway exposes
   * only expiry metadata through list(), never the bearer lease id.
   */
  claim(sessionKey: string, requestId: string, ttlMs: number, renewLeaseId?: string): GatewayUserDialogLeaseClaim {
    const entry = this.peek(sessionKey, requestId);
    if (!entry) return { claimed: false, reason: "not_pending" };
    const existing = this.activeLease(sessionKey, requestId);
    if (existing && existing.leaseId !== renewLeaseId) {
      return { claimed: false, reason: "claimed", expiresAt: existing.expiresAt };
    }
    const expiresAtMs = this.now().getTime() + ttlMs;
    const lease: ActiveLease = {
      leaseId: existing?.leaseId ?? this.uuid(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
    };
    let sessionLeases = this.leases.get(sessionKey);
    if (!sessionLeases) {
      sessionLeases = new Map();
      this.leases.set(sessionKey, sessionLeases);
    }
    sessionLeases.set(requestId, lease);
    this.emitChange({
      type: "lease_changed",
      sessionKey,
      requestId,
      action: "claimed",
      expiresAt: lease.expiresAt,
    });
    return { claimed: true, lease: { leaseId: lease.leaseId, expiresAt: lease.expiresAt } };
  }

  /** Releases a matching live lease without changing the pending dialog. */
  release(sessionKey: string, requestId: string, leaseId: string): boolean {
    const lease = this.activeLease(sessionKey, requestId);
    if (!lease || lease.leaseId !== leaseId) return false;
    this.deleteLease(sessionKey, requestId);
    this.emitChange({ type: "lease_changed", sessionKey, requestId, action: "released" });
    return true;
  }

  /** Returns copies so a renderer cannot mutate the Gateway-owned contract. */
  list(sessionKey: string): Array<GatewayUserDialogRequestEvent & { lease?: { expiresAt: string } }> {
    this.prune(sessionKey);
    return [...(this.bySession.get(sessionKey)?.values() ?? [])]
      .filter(entry => !entry.terminal)
      .map((entry) => {
        const lease = this.activeLease(sessionKey, entry.requestId);
        return {
          ...structuredClone(entry.event),
          ...(lease ? { lease: { expiresAt: lease.expiresAt } } : {}),
        };
      });
  }

  rejectSession(sessionKey: string, reason: string): void {
    const bucket = this.bySession.get(sessionKey);
    if (!bucket) return;
    const pending = [...bucket.values()].filter(entry => !entry.terminal);
    for (const entry of pending) entry.terminal = { settledAt: this.now().getTime() };
    this.leases.delete(sessionKey);
    const errors: unknown[] = [];
    for (const entry of pending) {
      try {
        entry.onSettled?.();
      } catch (caughtError) {
        logCaughtError("gateway/user-dialog/GatewayUserDialogBus.GatewayUserDialogBus.rejectSession:204", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
        // Turn cleanup must still release a blocked native tool. A stale
        // journal is later surfaced as a conservative restart termination.
      }
      try { entry.reject(new Error(reason)); }
      catch (error) { errors.push(error); }
      this.emitChange({ type: "settled", sessionKey, requestId: entry.requestId, reason });
    }
    this.prune(sessionKey);
    if (errors.length) throw new AggregateError(errors, "Failed to reject user dialogs.");
  }

  dispose(reason: string): void {
    this.closed = true;
    const errors: unknown[] = [];
    for (const key of [...this.bySession.keys()]) {
      try { this.rejectSession(key, reason); }
      catch (error) { errors.push(error); }
    }
    this.bySession.clear();
    this.leases.clear();
    if (errors.length) throw new AggregateError(errors, "Failed to dispose user dialogs.");
  }

  pendingCount(sessionKey: string): number {
    return [...(this.bySession.get(sessionKey)?.values() ?? [])].filter(entry => !entry.terminal).length;
  }

  private remove(sessionKey: string, requestId: string, entry: GatewayUserDialogPending, reason: string): void {
    const owned = entry as DialogEntry;
    const terminal = { settledAt: this.now().getTime() } as NonNullable<DialogEntry["terminal"]>;
    owned.terminal = terminal;
    try {
      terminal.lease = this.activeLease(sessionKey, requestId);
      entry.onSettled?.();
    } catch (error) {
      // A failed durable settlement remains retryable, with its original lease.
      if (owned.terminal === terminal) owned.terminal = undefined;
      throw error;
    }
    this.deleteLease(sessionKey, requestId);
    this.emitChange({ type: "settled", sessionKey, requestId, reason });
    this.prune(sessionKey);
  }

  private prune(sessionKey: string): void {
    const bucket = this.bySession.get(sessionKey);
    if (!bucket) return;
    const now = this.now().getTime();
    const terminals = [...bucket].filter(([, entry]) => entry.terminal)
      .sort((left, right) => left[1].terminal!.settledAt - right[1].terminal!.settledAt);
    for (const [index, [id, entry]] of terminals.entries()) {
      if (entry.terminal!.settledAt + TERMINAL_TTL_MS <= now || index < terminals.length - TERMINAL_LIMIT) bucket.delete(id);
    }
    if (!bucket.size) this.bySession.delete(sessionKey);
  }

  private activeLease(sessionKey: string, requestId: string): ActiveLease | undefined {
    const lease = this.leases.get(sessionKey)?.get(requestId);
    if (!lease) return undefined;
    if (lease.expiresAtMs > this.now().getTime()) return lease;
    this.deleteLease(sessionKey, requestId);
    this.emitChange({ type: "lease_changed", sessionKey, requestId, action: "expired" });
    return undefined;
  }

  private deleteLease(sessionKey: string, requestId: string): void {
    const sessionLeases = this.leases.get(sessionKey);
    if (!sessionLeases) return;
    sessionLeases.delete(requestId);
    if (sessionLeases.size === 0) this.leases.delete(sessionKey);
  }

  private emitChange(change: GatewayUserDialogChange): void {
    try {
      this.onChange?.(change);
    } catch (caughtError) {
      logCaughtError("gateway/user-dialog/GatewayUserDialogBus.GatewayUserDialogBus.emitChange:247", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
      // Renderer observation is best effort. It must never affect the
      // native dialog promise, response validation, or cleanup path.
    }
  }
}
