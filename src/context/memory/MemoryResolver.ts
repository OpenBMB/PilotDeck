import type { CanonicalMessage } from "../../model/index.js";
import type { ModelExecutionContext } from "../../agent/modules/protocol.js";

export type MemoryModelCall = (input: {
  provider: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
  execution: Pick<ModelExecutionContext,
    "sessionId" | "turnId" | "runId" | "operationId" | "idempotencyKey" | "operationDeadline" | "abortSignal">;
}) => Promise<string>;

export type MemoryModelExecution = Parameters<MemoryModelCall>[0]["execution"];

export type IndependentMemoryScope = Readonly<{
  execution: MemoryModelExecution & { sessionId: string; turnId: string; runId: string; operationId: string };
  modelCall: MemoryModelCall;
}>;

export type WithIndependentMemoryOperation = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
) => Promise<T>;

export type ContextMemoryMessage = {
  msgId?: string;
  role: string;
  content: string;
};

export type MemoryRetrieveInput = {
  query: string;
  sessionId: string;
  projectRoot: string;
  recentMessages: CanonicalMessage[];
  signal?: AbortSignal;
  /** Session-bound model execution; absent means retrieval is unavailable. */
  modelCall?: MemoryModelCall;
  modelExecution?: MemoryModelExecution;
  modelCallRequired?: boolean;
};

export type MemoryRetrieveResult = {
  systemContext?: string;
  diagnostics: MemoryDiagnostic[];
  metadata?: Record<string, unknown>;
};

export type MemoryCaptureTurnInput = {
  sessionId: string;
  projectRoot: string;
  messages: CanonicalMessage[];
  errored: boolean;
};

export type MemoryDiagnostic = {
  code: "memory_disabled" | "memory_provider_error" | "memory_context_empty" | "memory_model_unavailable";
  message: string;
  severity: "info" | "warning" | "error";
};

export type MemoryResolver = {
  retrieve(input: MemoryRetrieveInput): Promise<MemoryRetrieveResult>;
  captureTurn(input: MemoryCaptureTurnInput): Promise<void>;
};

export type CanonicalMessagesToMemoryMessagesOptions = {
  includeForkCarryover?: boolean;
};

export function canonicalMessagesToMemoryMessages(
  messages: CanonicalMessage[],
  options: CanonicalMessagesToMemoryMessagesOptions = {},
): ContextMemoryMessage[] {
  return messages.flatMap((message, index) => {
    if (options.includeForkCarryover === false && message.metadata?.forkCarryover) {
      return [];
    }

    const entries: Array<Omit<ContextMemoryMessage, "msgId">> = [];
    const pushEntry = (role: string, text: string) => {
      const content = text.trim();
      if (!content) return;
      const previous = entries.at(-1);
      if (previous?.role === role) {
        previous.content = `${previous.content}\n${content}`;
        return;
      }
      entries.push({ role, content });
    };

    for (const block of message.content) {
      if (block.type === "text") {
        pushEntry(message.role, block.text);
      } else if (block.type === "tool_result") {
        pushEntry(
          "tool",
          block.content.map((item) => item.type === "text" ? item.text : `[${item.type}]`).join("\n"),
        );
      } else if (block.type === "tool_result_reference") {
        pushEntry("tool", block.preview);
      } else if (block.type === "media_reference") {
        pushEntry("tool", block.preview);
      }
    }

    return entries.map((entry, entryIndex) => ({
      msgId: entries.length === 1 ? `message-${index}` : `message-${index}:${entryIndex}`,
      role: entry.role,
      content: entry.content,
    }));
  });
}
