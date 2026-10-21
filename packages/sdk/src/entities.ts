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
      || !Array.isArray(result.reasons) || !Array.isArray(result.records)) throw new Error("Invalid entity query response");
    return result;
  } };
}
