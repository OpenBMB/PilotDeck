import type { GatewayTransportClient } from "./transport.js";

export type PilotDeckExecutionEntityHistory = {
  schemaVersion: 1;
  durability: "memory";
  completeness: "process_local" | "incomplete";
  reasons: string[];
  records: Array<{ schemaVersion: 1; eventId: string; producerId: string; producerSequence: number;
    entityId: string; sessionKey: string; generation: number; providerId: string; operationId: string;
    operation: "create" | "stop" | "dispose"; phase: "started" | "confirmed" | "result_unknown" }>;
};

/** Legacy process-local projection; all original gap reasons are retained. */
export function experimentalExecutionEntities(transport: Pick<GatewayTransportClient, "connect" | "request">) {
  return { async query(input: { sessionKey: string } | string): Promise<PilotDeckExecutionEntityHistory> {
    const info = await transport.connect();
    if (!info.capabilities?.includes("execution_entities_query")) throw Object.assign(new Error("Execution entity query is unsupported."), { code: "CAPABILITY_UNAVAILABLE" });
    return await transport.request("execution_entities_query", typeof input === "string" ? { sessionKey: input } : input) as PilotDeckExecutionEntityHistory;
  } };
}
