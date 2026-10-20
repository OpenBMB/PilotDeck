import assert from "node:assert/strict";
import test from "node:test";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";

for (const callback of ["commitCompaction", "onCompactPersisted"] as const) {
  for (const saved of [false, true]) {
    test(`${callback} preserves original unknown and pending bracket (saved: ${saved})`, async () => {
      const unknown = new CommitResultUnknownError({ receiptId: "receipt", operationId: "operation", owner: "transcript", confirmation: "unknown", entries: [] });
      class Transcript extends InMemoryTranscriptWriter {
        override async recordCompactionReplacement(...args: Parameters<InMemoryTranscriptWriter["recordCompactionReplacement"]>) {
          if (saved) await super.recordCompactionReplacement(...args);
          throw unknown;
        }
      }
      const transcript = new Transcript();
      let runner!: TurnRunner;
      let dispatches = 0;
      const loop: AgentLoopRunner = {
        async *run(input) {
          await runner.sessionEventRecorder.recordCompactionStarted("s", "t", { operationId: "compact", trigger: "auto", messageCount: 1 });
          runner.sessionEventRecorder.deferCompactionCompletion("s", "t", { operationId: "compact", status: "compacted", messageCount: 1 });
          const candidate = { boundary: { kind: "compact" as const, subtype: "compact_boundary" as const,
            compactMetadata: { trigger: "auto" as const, preTokens: 100, postTokens: 10 } },
            messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "summary" }] }] };
          try {
            if (callback === "commitCompaction") await input.host!.persistence!.commitCompaction!(candidate, "operation");
            else await input.host!.persistence!.onCompactPersisted!(candidate);
          } catch (error) {
            assert.equal(input.execution!.abortSignal!.aborted, true);
            throw error;
          }
          dispatches++;
          throw new Error("unreachable dispatch");
        },
        snapshotFileState: () => ({}),
      };
      runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
        { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
      await assert.rejects(async () => {
        for await (const _event of runner.run({ sessionId: "s", turnId: "t", messages: [], input: { type: "text", text: "continue" } })) { /* drain */ }
      }, error => error === unknown);
      assert.equal(dispatches, 0);
      assert.equal(transcript.entries.filter(entry => entry.type === "compaction_started").length, 1);
      assert.equal(transcript.entries.filter(entry => entry.type === "control_boundary").length, saved ? 1 : 0);
      assert.deepEqual(transcript.entries.filter(entry => ["compaction_failed", "compaction_completed", "turn_result"].includes(entry.type)), []);
    });
  }
}
