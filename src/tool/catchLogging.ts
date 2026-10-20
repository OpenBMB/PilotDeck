import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { writeSync } from "node:fs";

/** Record a bounded catch diagnostic without changing the owner's error path. */
export function logCatch(
  level: "debug" | "info" | "warn" | "error",
  name: string,
  error: unknown,
  fields: Readonly<Record<string, unknown>> = {},
  expectedCodes: readonly string[] = [],
): void {
  try {
    const value = error && typeof error === "object" ? error as { name?: unknown; code?: unknown } : undefined;
    const code = typeof value?.code === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(value.code) ? value.code : undefined;
    const errorName = typeof value?.name === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(value.name) ? value.name : typeof error;
    const expected = [...expectedCodes, "ABORT_ERR", "network_abort", "tool_aborted", "permission_cancelled"].includes(code ?? "") || errorName === "AbortError";
    const actualLevel = expected && level === "warn" ? "debug" : level;
    const context = Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
      /^(sessionId|sessionKey|turnId|runId|operationId|requestId|toolCallId|toolName|serverId|providerId|generation|attempt|method)$/.test(key)
      && (typeof value === "string" || typeof value === "number")));
    const details = { ...context, error: { name: errorName, ...(code ? { code } : {}) } };
    const observation = RuntimeObservation.current();
    if (observation) observation.logger().log(actualLevel, name, details);
    else writeSync(2, `${JSON.stringify({ source: "pilotdeck.catch", level: actualLevel, operation: name, ...details })}\n`);
  } catch {
    // Do not recurse into the logger, inspect the thrown value, or replace the owner's error.
    try { writeSync(2, "pilotdeck.catch logging unavailable\n"); } catch { /* fd2 is unavailable; no further logging is possible. */ }
  }
}
