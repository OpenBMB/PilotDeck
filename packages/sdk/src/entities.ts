import type { GatewayTransportClient } from "./transport.js";

export type PilotDeckEntityQuery = {
  projectId: string;
  sessionId: string;
  entityType?: string;
  entityId?: string;
  operationId?: string;
  sourceId?: string;
  cursor?: string;
  limit?: number;
};

export type PilotDeckEntityRecord = {
  schemaVersion: 1;
  eventId: string;
  producerId: string;
  producerSequence: number;
  timestamp: string;
  kind: "lifecycle" | "mutation" | "commit" | "diagnostic" | "request";
  name: string;
  correlation: Readonly<Record<string, string | number | undefined>>;
  data: { entityChange: { entity: { type: string; id: string; owner: string; scope: string };
    action: string; phase: "started" | "confirmed" | "failed" | "result_unknown";
    beforeRevision?: number; afterRevision?: number; receiptId?: string } };
};

export type PilotDeckEntityHistory = {
  schemaVersion: 1;
  durability: "memory" | "durable";
  completeness: "process_local" | "complete" | "incomplete" | "unavailable";
  reasons: string[];
  records: PilotDeckEntityRecord[];
  nextCursor?: string;
  sourceId?: string;
  sources?: string[];
};

/** Versioned, host-authorized read-only queries; no fallback to unscoped history. */
export function experimentalEntities(transport: Pick<GatewayTransportClient, "connect" | "request">) {
  return { async query(input: PilotDeckEntityQuery): Promise<PilotDeckEntityHistory> {
    if (!input.projectId?.trim() || !input.sessionId?.trim()) throw new Error("Entity query requires projectId and sessionId");
    const info = await transport.connect();
    if (!info.capabilities?.includes("entities_query_v2")) throw Object.assign(new Error("Entity query v2 is unavailable."), { code: "CAPABILITY_UNAVAILABLE" });
    const result = await transport.request("entities_query_v2", input) as PilotDeckEntityHistory;
    if (result?.schemaVersion !== 1 || !["memory", "durable"].includes(result.durability)
      || !["process_local", "complete", "incomplete", "unavailable"].includes(result.completeness)
      || !Array.isArray(result.reasons) || !result.reasons.every(value => typeof value === "string")
      || !Array.isArray(result.records) || !result.records.every(isEntityRecord)
      || result.nextCursor !== undefined && typeof result.nextCursor !== "string"
      || result.sourceId !== undefined && typeof result.sourceId !== "string"
      || result.sources !== undefined && (!Array.isArray(result.sources) || !result.sources.every(value => typeof value === "string"))) throw new Error("Invalid entity query response");
    return result;
  } };
}

function isEntityRecord(value: unknown): value is PilotDeckEntityRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as PilotDeckEntityRecord;
  const id = (field: unknown) => typeof field === "string" && field.length > 0;
  const change = record.data?.entityChange;
  return record.schemaVersion === 1 && id(record.eventId) && id(record.producerId)
    && Number.isSafeInteger(record.producerSequence) && record.producerSequence > 0
    && typeof record.timestamp === "string" && Number.isFinite(Date.parse(record.timestamp))
    && ["lifecycle", "mutation", "commit", "diagnostic", "request"].includes(record.kind) && id(record.name)
    && !!record.correlation && id(record.correlation.traceId) && id(record.correlation.spanId)
    && Object.values(record.correlation).every(field => field === undefined || typeof field === "string" || typeof field === "number" && Number.isFinite(field))
    && !!change?.entity && [change.entity.type, change.entity.id, change.entity.owner, change.entity.scope, change.action].every(id)
    && ["started", "confirmed", "failed", "result_unknown"].includes(change.phase)
    && [change.beforeRevision, change.afterRevision].every(field => field === undefined || Number.isSafeInteger(field) && field >= 0)
    && (change.receiptId === undefined || id(change.receiptId));
}
