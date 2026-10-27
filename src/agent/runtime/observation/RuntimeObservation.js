import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
export function isRuntimeRecord(value) {
    if (!value || typeof value !== "object")
        return false;
    const record = value;
    const id = (item) => typeof item === "string" && item.length > 0;
    return record.schemaVersion === 1 && id(record.eventId) && id(record.producerId)
        && Number.isSafeInteger(record.producerSequence) && Number(record.producerSequence) > 0
        && typeof record.timestamp === "string" && Number.isFinite(Date.parse(record.timestamp))
        && id(record.name) && ["lifecycle", "mutation", "commit", "diagnostic", "request"].includes(String(record.kind))
        && !!record.data && typeof record.data === "object" && !Array.isArray(record.data)
        && !!record.correlation && id(record.correlation.traceId) && id(record.correlation.spanId);
}
const processProducerId = `runtime-${process.pid}-${randomUUID()}`;
const scopes = new AsyncLocalStorage();
/** Observations are copies; failure here never changes the owner's business result. */
export class RuntimeObservation {
    sink;
    producer;
    correlation;
    unitSpans = new Map();
    seenUnitEvents = new Set();
    retainProducer() {
        if (this.producer.owners++ === 0)
            this.record("lifecycle", "producer.started");
        let released = false;
        return () => {
            if (released)
                return;
            released = true;
            if (--this.producer.owners === 0) {
                this.record("lifecycle", "producer.ended", { droppedRecords: this.droppedRecords });
                void this.flush();
            }
        };
    }
    constructor(correlation = {}, sink, producer = { id: `${processProducerId}-${randomUUID()}`, sequence: 0, lostRecords: 0, owners: 0 }) {
        this.sink = sink;
        this.producer = producer;
        this.correlation = Object.freeze({ ...correlation, traceId: correlation.traceId ?? randomUUID(), spanId: correlation.spanId ?? randomUUID() });
    }
    static current() { return scopes.getStore(); }
    get droppedRecords() { return this.producer.lostRecords; }
    /** Capability only; this does not probe delivery or establish durability. */
    hasDeliveryConsumer() { return typeof this.sink?.deliver === "function"; }
    run(callback) { return scopes.run(this, callback); }
    child(fields = {}) {
        return new RuntimeObservation({ ...this.correlation, ...fields, ...this.trustedScope(),
            spanId: randomUUID(), parentSpanId: this.correlation.spanId }, this.sink, this.producer);
    }
    remote(correlation, fields = {}) {
        return new RuntimeObservation({ ...correlation, ...fields, ...this.trustedScope(),
            parentSpanId: correlation.spanId, spanId: randomUUID() }, this.sink, this.producer);
    }
    trustedScope() {
        return { projectId: this.correlation.projectId, workspaceId: this.correlation.workspaceId, actorId: this.correlation.actorId };
    }
    record(kind, name, data = {}, correlation = this.correlation) {
        try {
            this.sink?.emit(this.createRecord(kind, name, data, correlation));
        }
        catch (error) {
            this.producer.lostRecords++;
            reportObservationFailure("record", error);
        }
    }
    /**
     * Deliver one observation through a sink's strict local acceptance path.
     * This intentionally does not call `record`, which remains best effort.
     */
    async deliver(kind, name, data, correlation = this.correlation) {
        const deliver = this.sink?.deliver;
        if (typeof deliver !== "function") {
            throw Object.assign(new Error("Runtime observation requires a local delivery consumer."), {
                code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE",
            });
        }
        await deliver.call(this.sink, this.createRecord(kind, name, data, correlation));
    }
    accept(record) {
        try {
            this.sink?.emit(structuredClone(record));
        }
        catch (error) {
            this.producer.lostRecords++;
            reportObservationFailure("accept", error);
        }
    }
    logger() {
        return { log: (level, name, fields = {}) => this.record("diagnostic", name, { level, fields }) };
    }
    span(name, fields = {}) {
        const child = this.child(fields);
        const started = performance.now();
        child.record("lifecycle", `${name}.started`);
        let ended = false;
        return {
            correlation: child.correlation,
            end: outcome => {
                if (ended)
                    return;
                ended = true;
                child.record("lifecycle", `${name}.${outcome}`, { durationMs: performance.now() - started });
            },
        };
    }
    lifecycle(event) {
        const key = `${event.invocationId}:${event.type}`;
        if (this.seenUnitEvents.has(key))
            return;
        this.seenUnitEvents.add(key);
        const spanId = this.unitSpans.get(event.invocationId) ?? randomUUID();
        if (event.type === "started")
            this.unitSpans.set(event.invocationId, spanId);
        else
            this.unitSpans.delete(event.invocationId);
        const entityChange = {
            entity: { type: "host.unit.invocation", id: event.invocationId, owner: "host", scope: "session" },
            related: [{ type: "host.unit", id: event.unitId, owner: "host", scope: "session" }],
            action: event.type,
            phase: event.type === "started" ? "started" : event.type === "completed" ? "confirmed" : "failed",
            ...(event.type === "cancelled" || event.type === "failed" ? { reason: event.type }
                : event.type === "skipped" ? { reason: event.reason } : {}),
        };
        this.record("lifecycle", `unit.${event.type}`, { ...event, entityChange }, {
            ...this.correlation, sessionId: event.sessionId, turnId: event.turnId, runId: event.runId,
            parentSpanId: this.correlation.spanId, spanId, unitId: event.unitId, unitInvocationId: event.invocationId,
        });
    }
    async flush() {
        try {
            await this.sink?.flush?.();
        }
        catch (error) {
            this.producer.lostRecords++;
            reportObservationFailure("flush", error);
        }
    }
    createRecord(kind, name, data, correlation) {
        return Object.freeze({
            schemaVersion: 1, eventId: randomUUID(), producerId: this.producer.id,
            producerSequence: ++this.producer.sequence, timestamp: new Date().toISOString(), kind, name,
            correlation: Object.freeze({ ...correlation }), data: structuredClone(data),
        });
    }
}
function reportObservationFailure(operation, error) {
    try {
        process.stderr.write(`[runtime-observation:${operation}] level=warn diagnostic failed thrownType=${typeof error}\n`);
    }
    catch { /* stderr is unavailable; never recurse through the logger. */ }
}
/** Bind each generator step, including return/throw cleanup, to the owning scope. */
export async function* observeGenerator(observation, generator) {
    let done = false;
    try {
        while (true) {
            const next = await observation.run(() => generator.next());
            if (next.done) {
                done = true;
                return next.value;
            }
            yield next.value;
        }
    }
    finally {
        if (!done) {
            let next = await observation.run(() => generator.return(undefined));
            // A finally block can yield before its remaining cleanup has drained.
            while (!next.done)
                next = await observation.run(() => generator.next());
        }
    }
}
