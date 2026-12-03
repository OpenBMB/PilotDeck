import { writeSync } from "node:fs";

/** Best-effort diagnostics for execution adapters; never alter the error path. */
export function logCatch(
  level: string,
  operation: string,
  error: unknown,
  _fields: Readonly<Record<string, unknown>> = {},
  expectedCodes: readonly string[] = [],
): void {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (expectedCodes.includes(code ?? "") || level === "debug") return;
  try {
    writeSync(2, `${JSON.stringify({ source: "pilotdeck.execution", level, operation, code })}\n`);
  } catch { /* Diagnostics must not replace the original error. */ }
}
