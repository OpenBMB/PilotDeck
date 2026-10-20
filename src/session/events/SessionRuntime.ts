import { logCaughtError } from "../diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type {
  SessionCommittedEventSubscriber,
  SessionCommittedEventSubscription,
  SessionCommittedEventSubscriptionOptions,
  SessionEventDraft,
  SessionEventReadResult,
  SessionEventStore,
  SessionEventStoreState,
  SessionRuntimeOptions,
} from "./SessionEventStore.js";
import {
  validateSessionEventAppend,
  validateSessionEventLog,
  validateSessionEventStoreState,
} from "./SessionEventLogValidation.js";
import {
  createSessionDomainValidationState,
  validateSessionDomainEvent,
  validateSessionDomainLog,
  type SessionDomainValidationState,
} from "./SessionDomainValidation.js";
import { validateModelInvocationAccounting } from "./ModelInvocationSettlement.js";

type SubscriberContext = { runtime: SessionRuntime; active: boolean };
const subscriberRuntime = new AsyncLocalStorage<readonly SubscriberContext[]>();

export class SessionRuntime implements SessionEventStore {
  private sequence = 0;
  private lastEntryId: string | null = null;
  private commitTail: Promise<void> = Promise.resolve();
  private pendingWrites = 0;
  private unconfirmedWrite: unknown;
  private committedEntries: AgentTranscriptEntry[] = [];
  private entryIds = new Set<string>();
  private domainState: SessionDomainValidationState = createSessionDomainValidationState();
  private readonly subscribers = new Map<symbol, {
    subscriber: SessionCommittedEventSubscriber;
    options: SessionCommittedEventSubscriptionOptions;
  }>();
  private readonly now: () => Date;
  private readonly uuid: () => string;
  private readonly onSubscriberError?: SessionRuntimeOptions["onSubscriberError"];

  constructor(options: SessionRuntimeOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.uuid = options.uuid ?? randomUUID;
    this.onSubscriberError = options.onSubscriberError;
  }

  append(
    sessionId: string,
    turnId: string,
    event: SessionEventDraft,
  ): Promise<AgentTranscriptEntry> {
    try {
      validateSettlementDraft(event);
    } catch (error) {
      logCaughtError("src/session/events/SessionRuntime.ts:61 SessionRuntime.append.validateSettlement", error, { sessionId, turnId });
      return Promise.reject(error);
    }
    let stableEvent: SessionEventDraft;
    try {
      stableEvent = materializeJsonValue(event);
    } catch (error) {
      logCaughtError("src/session/events/SessionRuntime.ts:61 SessionRuntime.append", error, { sessionId: sessionId, turnId: turnId });
      return Promise.reject(error);
    }
    const createdAt = this.now().toISOString();
    const entryId = this.uuid();
    return this.enqueue(async () => {
      const entry = materializeSessionEvent({
        ...stableEvent,
        sessionId,
        turnId,
        sequence: this.sequence + 1,
        createdAt,
        entryId,
        parentEntryId: this.lastEntryId,
      } as AgentTranscriptEntry);
      await this.commit(entry);
      return entry;
    });
  }

  appendRecorded(entry: AgentTranscriptEntry): Promise<void> {
    if (entry.type === "model_invocation_settled") validateModelInvocationAccounting(entry.accounting);
    let stableEntry: AgentTranscriptEntry;
    try {
      stableEntry = materializeSessionEvent(entry);
    } catch (error) {
      logCaughtError("src/session/events/SessionRuntime.ts:85 SessionRuntime.appendRecorded", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
      return Promise.reject(error);
    }
    return this.enqueue(async () => {
      await this.commit(stableEntry);
    });
  }

  subscribe(
    subscriber: SessionCommittedEventSubscriber,
    options: SessionCommittedEventSubscriptionOptions = {},
  ): SessionCommittedEventSubscription {
    const token = Symbol("session-committed-event-subscriber");
    this.subscribers.set(token, { subscriber, options });
    let active = true;

    return {
      get active() {
        return active;
      },
      dispose: () => {
        if (!active) return;
        active = false;
        this.subscribers.delete(token);
      },
    };
  }

  restore(entries: readonly AgentTranscriptEntry[]): void {
    this.assertIdleRestore();
    const committedEntries = entries.map(materializeSessionEvent);
    const validated = validateSessionEventLog(committedEntries);
    const domainState = validateSessionDomainLog(committedEntries);
    this.committedEntries = committedEntries;
    this.entryIds = validated.entryIds;
    this.sequence = validated.sequence;
    this.lastEntryId = validated.lastEntryId;
    this.domainState = domainState;
    this.unconfirmedWrite = undefined;
  }

  snapshotState(): SessionEventStoreState {
    return {
      sequence: this.sequence,
      lastEntryId: this.lastEntryId,
    };
  }

  restoreState(state: SessionEventStoreState): void {
    this.assertIdleRestore();
    validateSessionEventStoreState(state);
    if (this.committedEntries.length || this.unconfirmedWrite !== undefined) {
      if (this.unconfirmedWrite !== undefined || state.sequence !== this.sequence || state.lastEntryId !== this.lastEntryId) {
        throw new Error("Writer state does not match confirmed session history; restore the validated log");
      }
      return;
    }
    this.sequence = state.sequence;
    this.lastEntryId = state.lastEntryId;
    this.domainState = createSessionDomainValidationState();
  }

  async flush(): Promise<void> {
    this.rejectSubscriberReentry();
    await this.commitTail;
    for (const registration of this.subscribers.values()) {
      await this.inSubscriber(() => registration.options.flush?.());
    }
  }

  async read(): Promise<SessionEventReadResult> {
    await this.flush();
    return { entries: [...this.committedEntries], diagnostics: [] };
  }

  private async commit(entry: AgentTranscriptEntry): Promise<void> {
    if (this.unconfirmedWrite !== undefined) {
      throw new Error("Session persistence is unconfirmed; restore the validated owner log before appending", { cause: this.unconfirmedWrite });
    }
    validateSessionEventAppend(entry, this.sequence, this.entryIds);
    const nextDomainState = validateSessionDomainEvent(this.domainState, entry);
    try {
      await this.publish(entry);
    } catch (error) {
      logCaughtError("src/session/events/SessionRuntime.ts:168 SessionRuntime.commit", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
      this.unconfirmedWrite = error ?? new Error("Unconfirmed subscriber failure");
      throw error;
    }
    this.sequence = entry.sequence;
    this.lastEntryId = entry.entryId ?? this.lastEntryId;
    if (entry.entryId !== undefined) this.entryIds.add(entry.entryId);
    this.committedEntries.push(entry);
    this.domainState = nextDomainState;
  }

  private async publish(entry: AgentTranscriptEntry): Promise<void> {
    for (const [token, registration] of [...this.subscribers]) {
      if (this.subscribers.get(token) !== registration) continue;
      try {
        await this.inSubscriber(() => registration.subscriber(entry));
      } catch (error) {
        logCaughtError("src/session/events/SessionRuntime.ts:184 SessionRuntime.publish", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
        if (registration.options.failureMode === "propagate") {
          throw error;
        }
        try {
          this.onSubscriberError?.(error, entry);
        } catch (caughtError) {
          logCaughtError("src/session/events/SessionRuntime.ts:190 SessionRuntime.publish", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
          // A diagnostic sink must not change committed event semantics.
        }
      }
    }
  }

  private enqueue<Result>(operation: () => Promise<Result>): Promise<Result> {
    if (this.inActiveSubscriber()) {
      return Promise.reject(new Error("Session subscriber cannot reenter the same runtime"));
    }
    this.pendingWrites++;
    const result = this.commitTail.then(operation).finally(() => { this.pendingWrites--; });
    this.commitTail = result.then(
      () => undefined,
      (caughtError: unknown) => { logCaughtError("src/session/events/SessionRuntime.ts:209 SessionRuntime.enqueue rejection continuation", caughtError, {  }); return undefined; },
    );
    return result;
  }

  private rejectSubscriberReentry(): void {
    if (this.inActiveSubscriber()) throw new Error("Session subscriber cannot reenter the same runtime");
  }

  private assertIdleRestore(): void {
    this.rejectSubscriberReentry();
    if (this.pendingWrites) throw new Error("Cannot restore a session while appends are pending");
  }

  protected includeRestoredEntries(entries: readonly AgentTranscriptEntry[]): AgentTranscriptEntry[] {
    validateSessionEventLog(entries);
    const bySequence = new Map(this.committedEntries.map(entry => [entry.sequence, entry]));
    for (const entry of entries) {
      const previous = bySequence.get(entry.sequence);
      if (previous && !isDeepStrictEqual(previous, entry)) {
        throw new Error("Persisted entry conflicts with restored session history");
      }
      bySequence.set(entry.sequence, entry);
    }
    const combined = [...bySequence.values()].sort((first, second) => first.sequence - second.sequence);
    validateSessionEventLog(combined);
    return structuredClone(combined);
  }

  private inSubscriber(callback: () => void | Promise<void>): void | Promise<void> {
    const context = { runtime: this, active: true };
    return subscriberRuntime.run([...(subscriberRuntime.getStore() ?? []), context], () => {
      try {
        const result = callback();
        if (result) {
          return Promise.resolve(result).finally(() => { context.active = false; });
        }
        context.active = false;
        return result;
      } catch (error) {
        logCaughtError("src/session/events/SessionRuntime.ts:244 SessionRuntime.inSubscriber", error, {  });
        context.active = false;
        throw error;
      }
    });
  }

  private inActiveSubscriber(): boolean {
    return subscriberRuntime.getStore()?.some(context => context.runtime === this && context.active) ?? false;
  }
}

function validateSettlementDraft(event: SessionEventDraft): void {
  if (event.type !== "model_invocation_settled") return;
  validateModelInvocationAccounting(event.accounting);
  if (event.accounting.invocationId !== event.invocationId) {
    throw new Error("Model invocation settlement accounting identity does not match the entry.");
  }
}

/** Legacy compatibility name; new code composes SessionRuntime with SessionPersistence. */
export abstract class SequencedSessionEventStore extends SessionRuntime {}

function materializeSessionEvent(entry: AgentTranscriptEntry): AgentTranscriptEntry {
  return materializeJsonValue(entry);
}

function materializeJsonValue<Value>(value: Value): Value {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError("Session event must be JSON serializable.");
  }
  return deepFreeze(JSON.parse(serialized) as Value);
}

function deepFreeze<Value>(value: Value): Value {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) {
    deepFreeze(child);
  }
  return Object.freeze(value);
}
