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
  private readonly reasons = new Set<string>();

  constructor(private readonly capacity = 1024, private readonly downstream?: RuntimeObservationSink) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Invalid entity store capacity");
  }

  emit(record: RuntimeRecord): void {
    if (!isRuntimeRecord(record) || !isEntityChange(record.data.entityChange)) {
      this.reasons.add("invalid_entity_record");
      return;
    }
    const previous = this.records.find((item) => item.eventId === record.eventId
      || (item.producerId === record.producerId && item.producerSequence === record.producerSequence));
    if (previous) {
      if (!isDeepStrictEqual(previous, record)) this.reasons.add("record_conflict");
      return;
    }
    this.records.push(structuredClone(record));
    try { this.downstream?.emit(structuredClone(record)); }
    catch (error) { this.reasons.add("downstream_failed"); reportEntitySinkFailure("emit", error); }
    if (this.records.length > this.capacity) {
      this.records.shift();
      this.reasons.add("buffer_overflow");
    }
  }

  async flush(): Promise<void> {
    try { await this.downstream?.flush?.(); }
    catch (error) { this.reasons.add("downstream_failed"); reportEntitySinkFailure("flush", error); }
  }

  query(query: EntityQuery): EntityHistory {
    if (typeof query.sessionId !== "string" || !query.sessionId.trim()) throw new Error("sessionId is required");
    const reasons = new Set(this.reasons);
    const sequences = new Map<string, number[]>();
    for (const record of this.records) {
      const values = sequences.get(record.producerId) ?? [];
      values.push(record.producerSequence);
      sequences.set(record.producerId, values);
    }
    for (const values of sequences.values()) {
      values.sort((a, b) => a - b);
      if (values[0] !== 1 || values.some((value, i) => i > 0 && value !== values[i - 1]! + 1)) reasons.add("sequence_gap");
    }
    const records = this.records.filter((record) => {
      const change = record.data.entityChange as unknown as EntityChange;
      return record.correlation.sessionId === query.sessionId
        && (!query.entityType || change.entity.type === query.entityType)
        && (!query.entityId || change.entity.id === query.entityId)
        && (!query.operationId || record.correlation.operationId === query.operationId);
    });
    return { schemaVersion: 1, durability: "memory", completeness: reasons.size ? "incomplete" : "process_local",
      reasons: [...reasons], records: structuredClone(records) };
  }
}

function reportEntitySinkFailure(operation: string, error: unknown): void {
  try { process.stderr.write(`[runtime-entity-store:${operation}] level=warn diagnostic failed thrownType=${typeof error}\n`); }
  catch { /* stderr is unavailable; do not recurse. */ }
}
