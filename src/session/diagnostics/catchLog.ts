import { writeSync } from "node:fs";

type CatchLogger = {
  debug?(message: string, data?: Record<string, unknown>): void;
  info?(message: string, data?: Record<string, unknown>): void;
  warn?(message: string, data?: Record<string, unknown>): void;
};

/** Internal adapter for A-owned catch paths. Never serializes arbitrary errors or inputs. */
export function logCaughtError(
  operation: string,
  error: unknown,
  context: Record<string, unknown> = {},
  options: { expected?: boolean; logger?: CatchLogger } = {},
): void {
  try {
    const code = safeTag(error && typeof error === "object" && "code" in error ? error.code : undefined);
    const name = safeTag(error && typeof error === "object" && "name" in error ? error.name : undefined);
    const expected = options.expected === true;
    const level = expected ? "debug" : "warn";
    const data: Record<string, unknown> = { operation, level, error: { name, code, thrownType: typeof error } };
    for (const key of ["sessionId", "sessionKey", "turnId", "runId", "operationId", "invocationId", "taskId", "projectKey", "requestId", "entryId", "sequence"]) {
      const value = context[key];
      if (typeof value === "string" || typeof value === "number") data[key] = value;
    }
    const logger = options.logger;
    const emit = expected ? logger?.debug ?? logger?.info : logger?.warn;
    if (emit) emit.call(logger, operation, data);
    else process.stderr.write(`${JSON.stringify(data)}\n`);
  } catch {
    // Bypass a failed logger; never call logCaughtError recursively.
    try { writeSync(2, "[catch-log] diagnostic output failed\n"); }
    catch { /* fd 2 is unavailable: no remaining non-recursive output channel. */ }
  }
}

function safeTag(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(value) ? value : undefined;
}
