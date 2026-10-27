import { isDeepStrictEqual } from "node:util";
import { isRuntimeRecord } from "./RuntimeObservation.js";
export function isEntityChange(value) {
    if (!value || typeof value !== "object")
        return false;
    const change = value;
    return !!change.entity && [change.entity.type, change.entity.id, change.entity.owner, change.entity.scope, change.action]
        .every((field) => typeof field === "string" && field.length > 0)
        && ["started", "confirmed", "failed", "result_unknown"].includes(change.phase);
}
/** Shared live query sink. JSONL sinks can consume exactly the same RuntimeRecords. */
export class RuntimeEntityStore {
    capacity;
    downstream;
    records = [];
    reasons = new Map();
    sequences = new Map();
    constructor(capacity = 1024, downstream) {
        this.capacity = capacity;
        this.downstream = downstream;
        if (!Number.isSafeInteger(capacity) || capacity < 1)
            throw new Error("Invalid entity store capacity");
    }
    emit(record) {
        if (!isRuntimeRecord(record)) {
            this.addReason(record, "invalid_entity_record");
            return;
        }
        this.observeSequence(record);
        if (!("entityChange" in record.data))
            return;
        if (!isEntityChange(record.data.entityChange)) {
            this.addReason(record, "invalid_entity_record");
            return;
        }
        const previous = this.records.find((item) => scopeKey(item) === scopeKey(record) && (item.eventId === record.eventId
            || (item.producerId === record.producerId && item.producerSequence === record.producerSequence)));
        if (previous) {
            if (!isDeepStrictEqual(previous, record))
                this.addReason(record, "record_conflict");
            return;
        }
        this.records.push(structuredClone(record));
        try {
            this.downstream?.emit(structuredClone(record));
        }
        catch (error) {
            this.addReason(record, "downstream_failed");
            reportEntitySinkFailure("emit", error);
        }
        if (this.records.length > this.capacity) {
            this.addReason(this.records.shift(), "buffer_overflow");
        }
    }
    async flush() {
        try {
            await this.downstream?.flush?.();
        }
        catch (error) {
            for (const record of this.records)
                this.addReason(record, "downstream_failed");
            reportEntitySinkFailure("flush", error);
        }
    }
    query(query) {
        if (typeof query.sessionId !== "string" || !query.sessionId.trim())
            throw new Error("sessionId is required");
        const scoped = this.records.filter(record => record.correlation.sessionId === query.sessionId
            && (query.projectId === undefined || record.correlation.projectId === query.projectId));
        const keys = new Set(scoped.map(scopeKey));
        if (query.projectId !== undefined)
            keys.add(JSON.stringify([query.projectId, query.sessionId]));
        else
            for (const key of this.reasons.keys()) {
                const [, sessionId] = JSON.parse(key);
                if (sessionId === query.sessionId)
                    keys.add(key);
            }
        const reasons = new Set([...keys].flatMap(key => [...this.reasons.get(key) ?? []]));
        if (query.projectId === undefined && keys.size > 1) {
            return { schemaVersion: 1, durability: "memory", completeness: "incomplete", reasons: ["project_ambiguous"], records: [] };
        }
        for (const state of this.sequences.values()) {
            if (![...state.scopes].some(key => keys.has(key)))
                continue;
            if (state.ranges.length !== 1 || state.ranges[0][0] !== 1)
                reasons.add("sequence_gap");
        }
        const records = scoped.filter((record) => {
            const change = record.data.entityChange;
            return record.correlation.sessionId === query.sessionId
                && (!query.entityType || change.entity.type === query.entityType)
                && (!query.entityId || change.entity.id === query.entityId)
                && (!query.operationId || record.correlation.operationId === query.operationId);
        });
        for (const record of records) {
            if (["incomplete", "unavailable"].includes(String(record.data.completeness))) {
                reasons.add("entity_source_incomplete");
                if (Array.isArray(record.data.reasons))
                    for (const reason of record.data.reasons) {
                        if (typeof reason === "string")
                            reasons.add(reason);
                    }
            }
        }
        return { schemaVersion: 1, durability: "memory", completeness: reasons.size ? "incomplete" : "process_local",
            reasons: [...reasons], records: structuredClone(records) };
    }
    source(scope) {
        const bound = Object.freeze({ ...scope });
        return { id: "runtime-live", publicId: "runtime-live", scope: bound,
            entityTypes: ["*"], read: async (request) => {
                if (!isDeepStrictEqual(request.scope, bound))
                    throw new Error("Live entity source scope mismatch");
                const history = this.query({ ...request, projectId: bound.projectId, sessionId: bound.sessionId });
                const binding = JSON.stringify([bound, request.entityType, request.entityId, request.operationId, request.limit]);
                const cursor = request.cursor ? JSON.parse(Buffer.from(request.cursor, "base64url").toString("utf8")) : undefined;
                if (cursor && (cursor.binding !== binding || typeof cursor.after !== "string" || typeof cursor.anchor !== "string")) {
                    throw new Error("Invalid live entity cursor");
                }
                const anchor = cursor?.anchor ?? history.records.at(-1)?.eventId;
                const anchorIndex = history.records.findIndex(record => record.eventId === anchor);
                const afterIndex = cursor ? history.records.findIndex(record => record.eventId === cursor.after) : -1;
                if (cursor && (anchorIndex < 0 || afterIndex < 0))
                    return { schemaVersion: 1, durability: "memory",
                        completeness: "incomplete", reasons: [...history.reasons, "memory_cursor_history_lost"], records: [] };
                const remaining = history.records.slice(afterIndex + 1, anchorIndex + 1);
                const records = remaining.slice(0, request.limit);
                return { ...history, completeness: history.reasons.length ? "incomplete" : history.records.length ? "process_local" : "unavailable",
                    reasons: [...history.reasons, "memory_history_process_local", ...(!history.records.length ? ["entity_history_unavailable"] : [])],
                    records, ...(remaining.length > records.length ? { nextCursor: Buffer.from(JSON.stringify({ binding,
                            after: records.at(-1).eventId, anchor })).toString("base64url") } : {}) };
            } };
    }
    observeSequence(record) {
        const key = JSON.stringify([record.correlation.projectId ?? null, record.producerId]);
        const state = this.sequences.get(key) ?? { ranges: [], scopes: new Set() };
        state.scopes.add(scopeKey(record));
        // Compact received envelope intervals without retaining diagnostic data.
        const ranges = [...state.ranges, [record.producerSequence, record.producerSequence]];
        ranges.sort((a, b) => a[0] - b[0]);
        state.ranges = [];
        for (const range of ranges) {
            const previous = state.ranges.at(-1);
            if (previous && range[0] <= previous[1] + 1)
                previous[1] = Math.max(previous[1], range[1]);
            else
                state.ranges.push(range);
        }
        if (state.ranges.length > this.capacity) {
            state.ranges.splice(0, state.ranges.length - this.capacity);
            for (const scope of state.scopes)
                this.addScopeReason(scope, "sequence_history_lost");
        }
        this.sequences.set(key, state);
        if (this.sequences.size > this.capacity) {
            const oldest = this.sequences.keys().next().value;
            for (const scope of this.sequences.get(oldest).scopes)
                this.addScopeReason(scope, "sequence_history_lost");
            this.sequences.delete(oldest);
        }
    }
    addReason(record, reason) {
        this.addScopeReason(scopeKey(record), reason);
    }
    addScopeReason(key, reason) {
        const reasons = this.reasons.get(key) ?? new Set();
        reasons.add(reason);
        this.reasons.set(key, reasons);
    }
}
function scopeKey(record) {
    return JSON.stringify([record?.correlation?.projectId ?? null, record?.correlation?.sessionId ?? null]);
}
function reportEntitySinkFailure(operation, error) {
    try {
        process.stderr.write(`[runtime-entity-store:${operation}] level=warn diagnostic failed thrownType=${typeof error}\n`);
    }
    catch { /* stderr is unavailable; do not recurse. */ }
}
