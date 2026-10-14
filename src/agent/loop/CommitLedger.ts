import type { CanonicalMessage, CanonicalToolCall } from "../../model/index.js";
import type { AgentLoopInput } from "./AgentLoopInput.js";
import { collectToolCalls } from "./tools/collectToolCalls.js";
import { projectToolResults } from "./tools/projectToolResults.js";
import { createMissingToolResult } from "./tools/ensureToolResultPairing.js";

/** Tracks durable calls independently of replaceable model context. */
export class CommitLedger {
  private readonly pending = new Map<string, CanonicalToolCall>();
  private persistenceFailed = false;
  wrap(input: AgentLoopInput): AgentLoopInput {
    const persistence = input.host?.persistence;
    return { ...input, host: { ...input.host, persistence: { ...persistence,
      onDurableMessage: async message => {
        try { await persistence?.onDurableMessage?.(message); }
        catch (error) { this.persistenceFailed = true; throw error; }
        for (const call of collectToolCalls(message)) this.pending.set(call.id, call);
        for (const block of message.content) if (block.type === "tool_result") this.pending.delete(block.toolCallId);
      },
    } } };
  }
  async close(input: AgentLoopInput, messages: CanonicalMessage[], now: () => Date): Promise<void> {
    if (!this.pending.size || this.persistenceFailed) return;
    const projected = projectToolResults([...this.pending.values()].map(call => createMissingToolResult(call, now, "Execution ended before a result was committed.", { cwd: "", permissionMode: "default" })));
    for (const message of projected) {
      await input.host?.persistence?.onDurableMessage?.(message);
      messages.push(message);
    }
  }
}
