import { isDeepStrictEqual } from "node:util";
import { isRuntimeRecord, type RuntimeObservationSink, type RuntimeRecord } from "./RuntimeObservation.js";

/** Namespaced types are open to domains; this envelope does not own their state. */
export interface EntityReference {
  readonly type: string;
  readonly id: string;
  readonly owner: string;
  readonly scope: string;
}
export interface EntityChange {
  readonly entity: EntityReference;
  readonly action: string;
  readonly phase: "started" | "confirmed" | "failed" | "result_unknown";
  readonly reason?: string;
  readonly beforeRevision?: number;
  readonly afterRevision?: number;
  readonly receiptId?: string;
  readonly related?: readonly EntityReference[];
}
export interface EntityQuery {
  sessionId: string;
  projectId?: string;
  sourceId?: string;
  cursor?: string;
  limit?: number;
  entityType?: string;
  entityId?: string;
  operationId?: string;
}
export interface EntityHistory {
  schemaVersion: 1;
  durability: "memory";
  completeness: "process_local" | "incomplete";
  reasons: string[];
  records: RuntimeRecord[];
}

/** Host-resolved identity. A wire selector alone never establishes this binding. */
export interface EntitySourceScope {
  readonly projectId: string;
  readonly sessionId: string;
  readonly actorId?: string;
}

export interface EntitySourceRead {
  readonly scope: EntitySourceScope;
  readonly entityType?: string;
  readonly entityId?: string;
  readonly operationId?: string;
  /** Opaque to the query layer and stable for repeated reads of the same page. */
  readonly cursor?: string;
  readonly limit: number;
}

export interface EntitySourcePage {
  readonly schemaVersion: 1;
  readonly durability: "memory" | "durable";
  readonly completeness: "process_local" | "complete" | "incomplete" | "unavailable";
  readonly reasons: readonly string[];
  readonly records: readonly RuntimeRecord[];
  readonly nextCursor?: string;
  readonly sourceId?: string;
  readonly sources?: readonly string[];
}

/** A read-only adapter over an existing domain owner, never a second history store. */
export interface RuntimeEntitySource {
  readonly id: string;
  readonly entityTypes: readonly string[];
  readonly scope: EntitySourceScope;
  read(request: EntitySourceRead): Promise<EntitySourcePage>;
}

/** Installed by the host after authorization; unavailable domains must stay explicit. */
export type EntitySourceResolver = (
  scope: EntitySourceScope,
) => Promise<readonly RuntimeEntitySource[]>;

export function isEntityChange(value: unknown): value is EntityChange {
  if (!value || typeof value !== "object") return false;
  const change = value as EntityChange;
  return !!change.entity && [change.entity.type, change.entity.id, change.entity.owner, change.entity.scope, change.action]
    .every((field) => typeof field === "string" && field.length > 0)
    && ["started", "confirmed", "failed", "result_unknown"].includes(change.phase);
}

/** Shared live query sink. JSONL sinks can consume exactly the same RuntimeRecords. */
export class RuntimeEntityStore implements RuntimeObservationSink {
  private readonly records: RuntimeRecord[] = [];
  private readonly reasons = new Map<string, Set<string>>();
  private readonly sequences = new Map<string, { ranges: [number, number][]; scopes: Set<string> }>();

  constructor(private readonly capacity = 1024, private readonly downstream?: RuntimeObservationSink) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Invalid entity store capacity");
  }

  emit(record: RuntimeRecord): void {
    if (!isRuntimeRecord(record)) {
      this.addReason(record, "invalid_entity_record");
      return;
    }
    this.observeSequence(record);
    if (!("entityChange" in record.data)) return;
    if (!isEntityChange(record.data.entityChange)) {
      this.addReason(record, "invalid_entity_record");
      return;
    }
    const previous = this.records.find((item) => scopeKey(item) === scopeKey(record) && (item.eventId === record.eventId
      || (item.producerId === record.producerId && item.producerSequence === record.producerSequence)));
    if (previous) {
      if (!isDeepStrictEqual(previous, record)) this.addReason(record, "record_conflict");
      return;
    }
    this.records.push(structuredClone(record));
    try { this.downstream?.emit(structuredClone(record)); }
    catch (error) { this.addReason(record, "downstream_failed"); reportEntitySinkFailure("emit", error); }
    if (this.records.length > this.capacity) {
      this.addReason(this.records.shift()!, "buffer_overflow");
    }
  }

  async flush(): Promise<void> {
    try { await this.downstream?.flush?.(); }
    catch (error) {
      for (const record of this.records) this.addReason(record, "downstream_failed");
      reportEntitySinkFailure("flush", error);
    }
  }

  query(query: EntityQuery): EntityHistory {
    if (typeof query.sessionId !== "string" || !query.sessionId.trim()) throw new Error("sessionId is required");
    const scoped = this.records.filter(record => record.correlation.sessionId === query.sessionId
      && (query.projectId === undefined || record.correlation.projectId === query.projectId));
    const keys = new Set(scoped.map(scopeKey));
    if (query.projectId !== undefined) keys.add(JSON.stringify([query.projectId, query.sessionId]));
    else for (const key of this.reasons.keys()) {
      const [, sessionId] = JSON.parse(key);
      if (sessionId === query.sessionId) keys.add(key);
    }
    const reasons = new Set([...keys].flatMap(key => [...this.reasons.get(key) ?? []]));
    if (query.projectId === undefined && keys.size > 1) {
      return { schemaVersion: 1, durability: "memory", completeness: "incomplete", reasons: ["project_ambiguous"], records: [] };
    }
    for (const state of this.sequences.values()) {
      if (![...state.scopes].some(key => keys.has(key))) continue;
      if (state.ranges.length !== 1 || state.ranges[0]![0] !== 1) reasons.add("sequence_gap");
    }
    const records = scoped.filter((record) => {
      const change = record.data.entityChange as unknown as EntityChange;
      return record.correlation.sessionId === query.sessionId
        && (!query.entityType || change.entity.type === query.entityType)
        && (!query.entityId || change.entity.id === query.entityId)
        && (!query.operationId || record.correlation.operationId === query.operationId);
    });
    for (const record of records) {
      if (["incomplete", "unavailable"].includes(String(record.data.completeness))) {
        reasons.add("entity_source_incomplete");
        if (Array.isArray(record.data.reasons)) for (const reason of record.data.reasons) {
          if (typeof reason === "string") reasons.add(reason);
        }
      }
    }
    return { schemaVersion: 1, durability: "memory", completeness: reasons.size ? "incomplete" : "process_local",
      reasons: [...reasons], records: structuredClone(records) };
  }

  source(scope: EntitySourceScope): RuntimeEntitySource {
    const bound = Object.freeze({ ...scope });
    return { id: "runtime-live", scope: bound,
      entityTypes: ["agent.handle", "session.execution", "model.attempt", "model.stats.source", "model.stats.producer", "host.unit.invocation", "session.commit"], read: async request => {
      if (!isDeepStrictEqual(request.scope, bound)) throw new Error("Live entity source scope mismatch");
      const history = this.query({ ...request, projectId: bound.projectId, sessionId: bound.sessionId });
      const binding = JSON.stringify([bound, request.entityType, request.entityId, request.operationId, request.limit]);
      const cursor = request.cursor ? JSON.parse(Buffer.from(request.cursor, "base64url").toString("utf8")) as {
        binding: string; after: string; anchor: string;
      } : undefined;
      if (cursor && (cursor.binding !== binding || typeof cursor.after !== "string" || typeof cursor.anchor !== "string")) {
        throw new Error("Invalid live entity cursor");
      }
      const anchor = cursor?.anchor ?? history.records.at(-1)?.eventId;
      const anchorIndex = history.records.findIndex(record => record.eventId === anchor);
      const afterIndex = cursor ? history.records.findIndex(record => record.eventId === cursor.after) : -1;
      if (cursor && (anchorIndex < 0 || afterIndex < 0)) return { schemaVersion: 1, durability: "memory",
        completeness: "incomplete", reasons: [...history.reasons, "memory_cursor_history_lost"], records: [] };
      const remaining = history.records.slice(afterIndex + 1, anchorIndex + 1);
      const records = remaining.slice(0, request.limit);
      return { ...history, completeness: history.reasons.length ? "incomplete" : history.records.length ? "process_local" : "unavailable",
        reasons: [...history.reasons, "memory_history_process_local", ...(!history.records.length ? ["entity_history_unavailable"] : [])],
        records, ...(remaining.length > records.length ? { nextCursor: Buffer.from(JSON.stringify({ binding,
          after: records.at(-1)!.eventId, anchor })).toString("base64url") } : {}) };
    } };
  }

  private observeSequence(record: RuntimeRecord): void {
    const key = JSON.stringify([record.correlation.projectId ?? null, record.producerId]);
    const state = this.sequences.get(key) ?? { ranges: [], scopes: new Set<string>() };
    state.scopes.add(scopeKey(record));
    // Compact received envelope intervals without retaining diagnostic data.
    const ranges: [number, number][] = [...state.ranges, [record.producerSequence, record.producerSequence]];
    ranges.sort((a, b) => a[0] - b[0]);
    state.ranges = [];
    for (const range of ranges) {
      const previous = state.ranges.at(-1);
      if (previous && range[0] <= previous[1] + 1) previous[1] = Math.max(previous[1], range[1]);
      else state.ranges.push(range);
    }
    if (state.ranges.length > this.capacity) {
      state.ranges.splice(0, state.ranges.length - this.capacity);
      for (const scope of state.scopes) this.addScopeReason(scope, "sequence_history_lost");
    }
    this.sequences.set(key, state);
    if (this.sequences.size > this.capacity) {
      const oldest = this.sequences.keys().next().value!;
      for (const scope of this.sequences.get(oldest)!.scopes) this.addScopeReason(scope, "sequence_history_lost");
      this.sequences.delete(oldest);
    }
  }

  private addReason(record: RuntimeRecord, reason: string): void {
    this.addScopeReason(scopeKey(record), reason);
  }

  private addScopeReason(key: string, reason: string): void {
    const reasons = this.reasons.get(key) ?? new Set<string>();
    reasons.add(reason);
    this.reasons.set(key, reasons);
  }
}

function scopeKey(record: RuntimeRecord): string {
  return JSON.stringify([record?.correlation?.projectId ?? null, record?.correlation?.sessionId ?? null]);
}

function reportEntitySinkFailure(operation: string, error: unknown): void {
  try { process.stderr.write(`[runtime-entity-store:${operation}] level=warn diagnostic failed thrownType=${typeof error}\n`); }
  catch { /* stderr is unavailable; do not recurse. */ }
}
