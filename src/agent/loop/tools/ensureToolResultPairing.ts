import type { CanonicalToolCall } from "../../../model/index.js";
import type { PilotDeckToolErrorResult, PilotDeckToolResult } from "../../../tool/index.js";
import { buildToolErrorRecovery } from "../../../tool/execution/errorRecovery.js";

export type MissingToolResultRecoveryContext = {
  cwd?: string;
  permissionMode?: string;
};

export function ensureToolResultPairing(
  calls: CanonicalToolCall[],
  results: PilotDeckToolResult[],
  now: () => Date = () => new Date(),
  message = "Tool execution did not produce a result.",
  recoveryContext?: MissingToolResultRecoveryContext,
): PilotDeckToolResult[] {
  const callIds = new Set<string>();
  for (const call of calls) {
    if (callIds.has(call.id)) throw new Error(`Duplicate tool call identity: ${call.id}`);
    callIds.add(call.id);
  }
  const resultsByCallId = new Map<string, PilotDeckToolResult>();
  for (const result of results) {
    if (!callIds.has(result.toolCallId)) throw new Error(`Orphan tool result: ${result.toolCallId}`);
    if (resultsByCallId.has(result.toolCallId)) throw new Error(`Duplicate tool result: ${result.toolCallId}`);
    resultsByCallId.set(result.toolCallId, result);
  }

  const paired: PilotDeckToolResult[] = [];

  for (const call of calls) {
    paired.push(
      resultsByCallId.get(call.id)
        ?? createMissingToolResult(call, now, message, recoveryContext),
    );
  }

  return paired;
}

export function createMissingToolResult(
  call: CanonicalToolCall,
  now: () => Date = () => new Date(),
  message = "Tool execution did not produce a result.",
  recoveryContext?: MissingToolResultRecoveryContext,
): PilotDeckToolErrorResult {
  const timestamp = now().toISOString();
  const recovery = buildToolErrorRecovery({
    code: "tool_execution_failed",
    toolName: call.name,
    message,
    cwd: recoveryContext?.cwd ?? ".",
    permissionMode: recoveryContext?.permissionMode ?? "default",
  });
  return {
    type: "error",
    toolCallId: call.id,
    toolName: call.name,
    error: {
      code: "tool_execution_failed",
      message,
    },
    content: [{ type: "text", text: recovery.message }],
    metadata: {
      recovery: recovery.advice,
    },
    startedAt: timestamp,
    completedAt: timestamp,
  };
}
