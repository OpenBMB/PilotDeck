import type { CanonicalMessage, CanonicalToolCallBlock } from "../../model/index.js";

/** Project only completed writes. The transcript and active tool inputs retain
 * the original source, including prior versions of a repeatedly written file. */
export function projectCompletedWrites(messages: CanonicalMessage[]): CanonicalMessage[] {
  const pending = new Map<string, CanonicalToolCallBlock>();
  const completed = new Set<CanonicalToolCallBlock>();
  const results = new Set<CanonicalMessage["content"][number]>();
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type === "tool_call") {
        pending.delete(block.id);
        if (message.role === "assistant" && (block.name === "write_file" || block.name === "Write")) {
          pending.set(block.id, block);
        }
      } else if (block.type === "tool_result" || block.type === "tool_result_reference") {
        const call = pending.get(block.toolCallId);
        pending.delete(block.toolCallId);
        if (!call || block.isError || message.role !== "user") continue;
        const input = call.input as Record<string, unknown> | null;
        const path = input?.file_path ?? input?.path;
        if (typeof path !== "string" || !path || typeof input?.content !== "string") continue;
        completed.add(call);
        results.add(block);
      }
    }
  }
  if (!completed.size) return messages;
  return messages.map(message => {
    let changed = false;
    const content = message.content.map(block => {
      if (block.type === "tool_call" && completed.has(block)) {
        changed = true;
        const input = block.input as Record<string, unknown>;
        return { ...block, raw: undefined, input: {
          ...input, content: "[Written to disk. Use read_file for the current file contents.]",
        } };
      }
      // The built-in result text includes syntax diagnostics. Only raw.data
      // contains the full source and diff, both reserved for file review.
      if (block.type === "tool_result" && results.has(block) && block.raw !== undefined) {
        changed = true;
        return { ...block, raw: undefined };
      }
      return block;
    });
    return changed ? { ...message, content } : message;
  });
}
