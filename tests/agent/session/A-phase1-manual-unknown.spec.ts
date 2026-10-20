import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { ManualCompactionController } from "../../../src/agent/session/ManualCompactionController.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { AgentContextRuntime, AutoCompactResult } from "../../../src/context/index.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

for (const point of ["summary", "replacement"] as const) {
  for (const cancelled of [false, true]) {
    test(`manual ${point} unknown preserves original receipt and native pending facts (cancel: ${cancelled})`, async () => {
      const root = await mkdtemp(join(tmpdir(), "manual-unknown-"));
      const sessionId = "manual-unknown", turnId = "turn";
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      const failure = new CommitResultUnknownError({ receiptId: "original-receipt", operationId: "original-operation",
        owner: "transcript", confirmation: "unknown", entries: [] });
      const signal = new AbortController();
      let replacements = 0, failDeferred = 0, terminals = 0, summaries = 0;
      try {
        await storage.restore();
        const replacement = storage.transcript.recordCompactionReplacement!.bind(storage.transcript);
        storage.transcript.recordCompactionReplacement = async (...args) => {
          replacements++;
          await replacement(...args);
          if (cancelled) signal.abort(new Error("original cancellation"));
          throw failure;
        };
        const recorder = new AgentSessionEventRecorder(storage.transcript);
        const fail = recorder.failDeferredCompaction.bind(recorder);
        recorder.failDeferredCompaction = async (...args) => { failDeferred++; return fail(...args); };
        const terminal = recorder.completeTurn.bind(recorder);
        recorder.completeTurn = async (...args) => { terminals++; return terminal(...args); };
        const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };
        const compacted: AutoCompactResult = { type: "compacted", tier: "full", messages: [summary],
          snapshot: new TokenBudgetManager().snapshotFromTokens(10, 2000),
          result: { compactionId: "compact", trigger: "manual", preTokens: 100, messagesSummarized: 1,
            summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } };
        const context: AgentContextRuntime = {
          prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
          tryAutoCompact: async () => {
            summaries++;
            if (point === "summary") {
              if (cancelled) signal.abort(new Error("original cancellation"));
              throw failure;
            }
            return compacted;
          },
        };
        const controller = new ManualCompactionController({ sessionId, context, recorder, transcript: storage.transcript,
          messages: () => [{ role: "user", content: [{ type: "text", text: "original" }] }] });
        await assert.rejects(controller.compact({ turnId, abortSignal: signal.signal }), error => error === failure);
        assert.equal(failure.receipt.operationId, "original-operation");
        assert.equal(failure.receipt.receiptId, "original-receipt");
        assert.equal(signal.signal.aborted, cancelled);
        assert.equal(failDeferred, 0);
        assert.equal(terminals, 0);
        assert.equal(summaries, 1);
        assert.equal(replacements, point === "replacement" ? 1 : 0);
        await storage.dispose();
        const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
        try {
          await cold.restore();
          const entries = (await cold.persistence.load()).entries;
          assert.equal(entries.filter(entry => entry.type === "compaction_started").length, 1);
          assert.equal(entries.filter(entry => entry.type === "control_boundary").length, point === "replacement" ? 1 : 0);
          assert.deepEqual(entries.filter(entry => ["compaction_failed", "compaction_completed", "turn_result"].includes(entry.type)), []);
        } finally { await cold.dispose(); }
      } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
    });
  }
}
