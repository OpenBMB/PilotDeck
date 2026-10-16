import type { CanonicalMessage, CanonicalToolCall } from "../../model/index.js";
import type { AgentLoopInput } from "./AgentLoopInput.js";
import { collectToolCalls } from "./tools/collectToolCalls.js";
import { projectToolResults } from "./tools/projectToolResults.js";
import { createMissingToolResult } from "./tools/ensureToolResultPairing.js";
import { appendLoopContext, persistLoopMessage } from "../runtime/context/loopContext.js";

/** Tracks durable calls independently of replaceable model context. */
export class CommitLedger {
  private readonly pending = new Map<string, CanonicalToolCall>();
  private persistenceFailed = false;
  canClose(): boolean { return this.pending.size > 0 && !this.persistenceFailed; }
  wrap(input: AgentLoopInput): AgentLoopInput {
    const persistence = input.host?.persistence;
    const track = (message: CanonicalMessage): void => {
      for (const call of collectToolCalls(message)) this.pending.set(call.id, call);
      for (const block of message.content) if (block.type === "tool_result") this.pending.delete(block.toolCallId);
    };
    return { ...input, host: { ...input.host, persistence: { ...persistence,
      ...(persistence?.commitMessage ? { commitMessage: async (message, operationId) => {
        try { const receipt = await persistence.commitMessage!(message, operationId); track(message); return receipt; }
        catch (error) { this.persistenceFailed = true; throw error; }
      } } : {}),
      onDurableMessage: async message => {
        try { await persistence?.onDurableMessage?.(message); }
        catch (error) { this.persistenceFailed = true; throw error; }
        track(message);
      },
    } } };
  }
  async close(input: AgentLoopInput, messages: CanonicalMessage[], now: () => Date): Promise<void> {
    if (!this.pending.size || this.persistenceFailed) return;
    const projected = projectToolResults([...this.pending.values()].map(call => createMissingToolResult(call, now, "Execution ended before a result was committed.", { cwd: "", permissionMode: "default" })));
    for (const message of projected) {
      await persistLoopMessage(input, message);
      messages = appendLoopContext(input, messages, [message], "M16.close-pairs");
    }
  }
}
