import { logLoopCatch } from "./catchLogging.js";
import { collectToolCalls } from "./tools/collectToolCalls.js";
import { projectToolResults } from "./tools/projectToolResults.js";
import { createMissingToolResult } from "./tools/ensureToolResultPairing.js";
import { appendLoopContext, persistLoopMessage } from "../runtime/context/loopContext.js";
/** Tracks durable calls independently of replaceable model context. */
export class CommitLedger {
    pending = new Map();
    persistenceFailed = false;
    completed = new Map();
    suppressCompensation() { this.persistenceFailed = true; }
    recordResults(results) {
        for (const result of results)
            this.completed.set(result.toolCallId, structuredClone(result));
    }
    canClose() { return this.pending.size > 0 && !this.persistenceFailed; }
    wrap(input) {
        const persistence = input.host?.persistence;
        const track = (message) => {
            for (const call of collectToolCalls(message))
                this.pending.set(call.id, call);
            for (const block of message.content) {
                if (block.type === "tool_result" || block.type === "tool_result_reference") {
                    this.pending.delete(block.toolCallId);
                    this.completed.delete(block.toolCallId);
                }
            }
        };
        return { ...input, host: { ...input.host, persistence: { ...persistence,
                    ...(persistence?.commitMessage ? { commitMessage: async (message, operationId) => {
                            try {
                                const receipt = await persistence.commitMessage(message, operationId);
                                if (receipt.confirmation === "unknown") {
                                    this.persistenceFailed = true;
                                    return receipt;
                                }
                                track(message);
                                return receipt;
                            }
                            catch (error) {
                                this.persistenceFailed = true;
                                logLoopCatch("agent-loop:ledger-commit", error, "error");
                                throw error;
                            }
                        } } : {}),
                    onDurableMessage: async (message) => {
                        try {
                            await persistence?.onDurableMessage?.(message);
                        }
                        catch (error) {
                            this.persistenceFailed = true;
                            logLoopCatch("agent-loop:ledger-message", error, "error");
                            throw error;
                        }
                        track(message);
                    }, } } };
    }
    async close(input, messages, now) {
        if (!this.pending.size || this.persistenceFailed)
            return;
        const projected = projectToolResults([...this.pending.values()].map(call => this.completed.get(call.id)
            ?? createMissingToolResult(call, now, "Execution ended before a result was committed.", { cwd: "", permissionMode: "default" })));
        for (const message of projected) {
            await persistLoopMessage(input, message);
            messages = appendLoopContext(input, messages, [message], "M16.close-pairs");
        }
    }
}
