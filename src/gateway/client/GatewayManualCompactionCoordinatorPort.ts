import type { GatewayEvent } from "../protocol/types.js";
import type { ModelExecutionContext } from "../../agent/modules/protocol.js";

/** Original command identity; the durable compaction owner supplies its operation. */
export type GatewayManualCompactionExecution = Pick<ModelExecutionContext, "runId" | "idempotencyKey" | "operationDeadline">;

/** One validated `/compact` command accepted by the Gateway command surface. */
export type GatewayManualCompactionInput = {
  sessionKey: string;
  runId: string;
  timeoutMs?: number;
  execution?: GatewayManualCompactionExecution;
};

/**
 * Projects the session-owned manual compaction operation into the Gateway
 * stream. It does not admit normal turns or own Router/Session state.
 */
export type GatewayManualCompactionCoordinatorPort = {
  execute(input: GatewayManualCompactionInput): AsyncIterable<GatewayEvent>;
};
