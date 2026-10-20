import type { PilotDeckHookEvent } from "./events.js";

/** Host-owned parent and dispatch identity; not a handler idempotency receipt. */
export type HookExecutionIdentity = Readonly<{
  sessionId: string;
  turnId?: string;
  runId: string;
  operationId: string;
  requestId?: string;
  messageId?: string;
  idempotencyKey?: string;
}>;

export function copyHookExecutionIdentity(
  execution: HookExecutionIdentity | undefined,
  scope: { sessionId: string; turnId?: unknown },
): HookExecutionIdentity | undefined {
  if (execution === undefined) return undefined;
  if (!execution || typeof execution !== "object" || Array.isArray(execution)) {
    throw new TypeError("Hook execution identity must be an object.");
  }
  const copy: Record<string, string> = {};
  for (const field of ["sessionId", "runId", "operationId", "turnId", "requestId", "messageId", "idempotencyKey"] as const) {
    const value = execution[field];
    if (value === undefined && field !== "sessionId" && field !== "runId" && field !== "operationId") continue;
    if (typeof value !== "string" || !value.trim()) throw new TypeError(`Hook execution identity requires a non-empty ${field}.`);
    copy[field] = value;
  }
  if (copy.sessionId !== scope.sessionId) throw new TypeError("Hook execution session does not match its host scope.");
  if (copy.turnId !== undefined && scope.turnId !== undefined && copy.turnId !== scope.turnId) {
    throw new TypeError("Hook execution turn does not match its host scope.");
  }
  return Object.freeze(copy) as HookExecutionIdentity;
}

export type PilotDeckHookBaseInput = {
  sessionId: string;
  transcriptPath: string;
  cwd: string;
  permissionMode?: string;
  agentId?: string;
  agentType?: string;
};

export type PilotDeckHookInput = PilotDeckHookBaseInput &
  Record<string, unknown> & {
    hookEventName: PilotDeckHookEvent;
  };

export function createHookInput(
  event: PilotDeckHookEvent,
  base: PilotDeckHookBaseInput,
  payload: Record<string, unknown> = {},
): PilotDeckHookInput {
  return {
    ...base,
    ...payload,
    hookEventName: event,
  };
}

export function toLegacyHookInput(input: PilotDeckHookInput): Record<string, unknown> {
  const {
    hookEventName,
    sessionId,
    transcriptPath,
    permissionMode,
    agentId,
    agentType,
    ...rest
  } = input;

  const legacy: Record<string, unknown> = {
    ...camelRecordToSnake(rest),
    hook_event_name: hookEventName,
    session_id: sessionId,
    transcript_path: transcriptPath,
    cwd: input.cwd,
  };

  if (permissionMode !== undefined) legacy.permission_mode = permissionMode;
  if (agentId !== undefined) legacy.agent_id = agentId;
  if (agentType !== undefined) legacy.agent_type = agentType;
  return legacy;
}

function camelRecordToSnake(record: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    output[camelToSnake(key)] = value;
  }
  return output;
}

function camelToSnake(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
