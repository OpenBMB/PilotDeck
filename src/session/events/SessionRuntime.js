import { logCaughtError } from "../diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { validateSessionEventAppend, validateSessionEventLog, validateSessionEventStoreState, } from "./SessionEventLogValidation.js";
import { createSessionDomainValidationState, validateSessionDomainEvent, validateSessionDomainLog, } from "./SessionDomainValidation.js";
import { validateModelInvocationAccounting } from "./ModelInvocationSettlement.js";
const subscriberRuntime = new AsyncLocalStorage();
export class SessionRuntime {
    sequence = 0;
    lastEntryId = null;
    commitTail = Promise.resolve();
    pendingWrites = 0;
    unconfirmedWrite;
    committedEntries = [];
    entryIds = new Set();
    domainState = createSessionDomainValidationState();
    subscribers = new Map();
    now;
    uuid;
    onSubscriberError;
    constructor(options = {}) {
        this.now = options.now ?? (() => new Date());
        this.uuid = options.uuid ?? randomUUID;
        this.onSubscriberError = options.onSubscriberError;
    }
    append(sessionId, turnId, event) {
        try {
            validateSettlementDraft(event);
        }
        catch (error) {
            logCaughtError("src/session/events/SessionRuntime.ts:61 SessionRuntime.append.validateSettlement", error, { sessionId, turnId });
            return Promise.reject(error);
        }
        let stableEvent;
        try {
            stableEvent = materializeJsonValue(event);
        }
        catch (error) {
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
            });
            await this.commit(entry);
            return entry;
        });
    }
    appendRecorded(entry) {
        if (entry.type === "model_invocation_settled")
            validateModelInvocationAccounting(entry.accounting);
        let stableEntry;
        try {
            stableEntry = materializeSessionEvent(entry);
        }
        catch (error) {
            logCaughtError("src/session/events/SessionRuntime.ts:85 SessionRuntime.appendRecorded", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
            return Promise.reject(error);
        }
        return this.enqueue(async () => {
            await this.commit(stableEntry);
        });
    }
    subscribe(subscriber, options = {}) {
        const token = Symbol("session-committed-event-subscriber");
        this.subscribers.set(token, { subscriber, options });
        let active = true;
        return {
            get active() {
                return active;
            },
            dispose: () => {
                if (!active)
                    return;
                active = false;
                this.subscribers.delete(token);
            },
        };
    }
    restore(entries) {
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
    snapshotState() {
        return {
            sequence: this.sequence,
            lastEntryId: this.lastEntryId,
        };
    }
    restoreState(state) {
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
    async flush() {
        this.rejectSubscriberReentry();
        await this.commitTail;
        for (const registration of this.subscribers.values()) {
            await this.inSubscriber(() => registration.options.flush?.());
        }
    }
    async read() {
        await this.flush();
        return { entries: [...this.committedEntries], diagnostics: [] };
    }
    async commit(entry) {
        if (this.unconfirmedWrite !== undefined) {
            throw new Error("Session persistence is unconfirmed; restore the validated owner log before appending", { cause: this.unconfirmedWrite });
        }
        validateSessionEventAppend(entry, this.sequence, this.entryIds);
        const nextDomainState = validateSessionDomainEvent(this.domainState, entry);
        try {
            await this.publish(entry);
        }
        catch (error) {
            logCaughtError("src/session/events/SessionRuntime.ts:168 SessionRuntime.commit", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
            this.unconfirmedWrite = error ?? new Error("Unconfirmed subscriber failure");
            throw error;
        }
        this.sequence = entry.sequence;
        this.lastEntryId = entry.entryId ?? this.lastEntryId;
        if (entry.entryId !== undefined)
            this.entryIds.add(entry.entryId);
        this.committedEntries.push(entry);
        this.domainState = nextDomainState;
    }
    async publish(entry) {
        for (const [token, registration] of [...this.subscribers]) {
            if (this.subscribers.get(token) !== registration)
                continue;
            try {
                await this.inSubscriber(() => registration.subscriber(entry));
            }
            catch (error) {
                logCaughtError("src/session/events/SessionRuntime.ts:184 SessionRuntime.publish", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                if (registration.options.failureMode === "propagate") {
                    throw error;
                }
                try {
                    this.onSubscriberError?.(error, entry);
                }
                catch (caughtError) {
                    logCaughtError("src/session/events/SessionRuntime.ts:190 SessionRuntime.publish", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence });
                    // A diagnostic sink must not change committed event semantics.
                }
            }
        }
    }
    enqueue(operation) {
        if (this.inActiveSubscriber()) {
            return Promise.reject(new Error("Session subscriber cannot reenter the same runtime"));
        }
        this.pendingWrites++;
        const result = this.commitTail.then(operation).finally(() => { this.pendingWrites--; });
        this.commitTail = result.then(() => undefined, (caughtError) => { logCaughtError("src/session/events/SessionRuntime.ts:209 SessionRuntime.enqueue rejection continuation", caughtError, {}); return undefined; });
        return result;
    }
    rejectSubscriberReentry() {
        if (this.inActiveSubscriber())
            throw new Error("Session subscriber cannot reenter the same runtime");
    }
    assertIdleRestore() {
        this.rejectSubscriberReentry();
        if (this.pendingWrites)
            throw new Error("Cannot restore a session while appends are pending");
    }
    includeRestoredEntries(entries) {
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
    inSubscriber(callback) {
        const context = { runtime: this, active: true };
        return subscriberRuntime.run([...(subscriberRuntime.getStore() ?? []), context], () => {
            try {
                const result = callback();
                if (result) {
                    return Promise.resolve(result).finally(() => { context.active = false; });
                }
                context.active = false;
                return result;
            }
            catch (error) {
                logCaughtError("src/session/events/SessionRuntime.ts:244 SessionRuntime.inSubscriber", error, {});
                context.active = false;
                throw error;
            }
        });
    }
    inActiveSubscriber() {
        return subscriberRuntime.getStore()?.some(context => context.runtime === this && context.active) ?? false;
    }
}
function validateSettlementDraft(event) {
    if (event.type !== "model_invocation_settled")
        return;
    validateModelInvocationAccounting(event.accounting);
    if (event.accounting.invocationId !== event.invocationId) {
        throw new Error("Model invocation settlement accounting identity does not match the entry.");
    }
}
/** Legacy compatibility name; new code composes SessionRuntime with SessionPersistence. */
export class SequencedSessionEventStore extends SessionRuntime {
}
function materializeSessionEvent(entry) {
    return materializeJsonValue(entry);
}
function materializeJsonValue(value) {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
        throw new TypeError("Session event must be JSON serializable.");
    }
    return deepFreeze(JSON.parse(serialized));
}
function deepFreeze(value) {
    if (!value || typeof value !== "object" || Object.isFrozen(value))
        return value;
    for (const child of Object.values(value)) {
        deepFreeze(child);
    }
    return Object.freeze(value);
}
