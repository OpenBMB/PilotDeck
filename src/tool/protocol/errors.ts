export const PILOTDECK_TOOL_ERROR_CODES = [
  "tool_not_found", "tool_unavailable", "invalid_tool_input",
  "permission_denied", "permission_cancelled", "permission_required",
  "tool_execution_failed", "result_unknown", "tool_aborted", "tool_timeout",
  "result_too_large", "path_not_allowed", "file_not_found", "file_conflict",
  "unsupported_tool", "setup_required", "plan_mode_violation", "ask_mode_violation",
] as const;

export type PilotDeckToolErrorCode = (typeof PILOTDECK_TOOL_ERROR_CODES)[number];

export function isPilotDeckToolErrorCode(value: unknown): value is PilotDeckToolErrorCode {
  return typeof value === "string" && PILOTDECK_TOOL_ERROR_CODES.some(code => code === value);
}

export type PilotDeckToolError = {
  code: PilotDeckToolErrorCode;
  message: string;
  cause?: unknown;
  details?: Record<string, unknown>;
  outcome?: "result_unknown";
};

export function isPilotDeckToolError(value: unknown): value is PilotDeckToolError {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const error = value as Record<string, unknown>;
  return isPilotDeckToolErrorCode(error.code) && typeof error.message === "string"
    && (error.outcome === undefined || error.outcome === "result_unknown")
    && (error.details === undefined || (error.details !== null
      && typeof error.details === "object" && !Array.isArray(error.details)));
}

export class PilotDeckToolRuntimeError extends Error {
  readonly code: PilotDeckToolErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: PilotDeckToolErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "PilotDeckToolRuntimeError";
    this.code = code;
    this.details = details;
  }
}

export function toolError(
  code: PilotDeckToolErrorCode,
  message: string,
  details?: Record<string, unknown>,
): PilotDeckToolError {
  return { code, message, details, ...(code === "result_unknown" ? { outcome: "result_unknown" as const } : {}) };
}

export function normalizeToolError(error: unknown): PilotDeckToolError {
  if (error && typeof error === "object") {
    const value = error as { code?: unknown; outcome?: unknown; details?: unknown; message?: unknown };
    const details = value.details && typeof value.details === "object" && !Array.isArray(value.details)
      ? value.details as Record<string, unknown> : undefined;
    if (value.outcome === "result_unknown" || details?.outcome === "result_unknown"
      || ["result_unknown", "RESULT_UNKNOWN", "AGENT_LOOP_RESULT_UNKNOWN"].includes(String(value.code))) {
      return toolError("result_unknown", typeof value.message === "string" ? value.message : "Tool execution outcome is unknown.", {
        ...details,
        ...(typeof value.code === "string" ? { sourceCode: value.code } : {}),
        outcome: "result_unknown",
      });
    }
  }
  if (error instanceof PilotDeckToolRuntimeError) {
    return toolError(error.code, error.message, error.details);
  }

  if (error instanceof Error) {
    return {
      code: "tool_execution_failed",
      message: error.message,
      cause: error,
    };
  }

  return {
    code: "tool_execution_failed",
    message: "Tool execution failed with a non-Error value.",
    cause: error,
  };
}
