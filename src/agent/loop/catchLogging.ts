import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";

/** Best-effort catch diagnostics; logging must never replace the business error. */
export function logLoopCatch(
  name: string,
  error: unknown,
  level: "debug" | "info" | "warn" | "error" = "warn",
  fields: Readonly<Record<string, unknown>> = {},
): void {
  try {
    const payload = {
      ...safeFields(fields),
      error: safeErrorDetails(error),
    };
    const observation = RuntimeObservation.current();
    if (observation) observation.logger().log(level, name, payload);
    else {
      process.stderr.write(`${JSON.stringify({ operation: name, level, ...payload })}\n`);
    }
  } catch (loggingError) {
    try { process.stderr.write("pilotdeck.loop logging failed\n"); }
    catch { /* Diagnostic failure must not recurse. */ }
  }
}

function safeErrorDetails(error: unknown): { name?: string; code?: string; thrownType: string } {
  const value = error && (typeof error === "object" || typeof error === "function")
    ? error as { name?: unknown; code?: unknown }
    : undefined;
  let rawName: unknown;
  let rawCode: unknown;
  try { rawName = value?.name; } catch { rawName = undefined; }
  try { rawCode = value?.code; } catch { rawCode = undefined; }
  const details: { name?: string; code?: string; thrownType: string } = {
    thrownType: typeof error,
  };
  const name = safeTag(rawName);
  const code = safeTag(rawCode);
  if (name) details.name = name;
  if (code) details.code = code;
  return details;
}

function safeFields(fields: Readonly<Record<string, unknown>>): Record<string, string | number | boolean> {
  const output: Record<string, string | number | boolean> = {};
  try {
    for (const [key, value] of Object.entries(fields)) {
      if (/^(sessionId|sessionKey|turnId|runId|operationId|invocationId|unitId|pluginId|stage|path)$/.test(key)
        && (typeof value === "string" || typeof value === "number" || typeof value === "boolean")) {
        output[key] = value;
      }
    }
  } catch {
    return {};
  }
  return output;
}

function safeTag(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(value) ? value : undefined;
}
