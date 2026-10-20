import assert from "node:assert/strict";
import test from "node:test";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { ManualCompactionController } from "../../../src/agent/session/ManualCompactionController.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { AgentContextRuntime, AutoCompactResult } from "../../../src/context/index.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { readCompactSnapshot } from "../../../src/session/transcript/CompactSnapshot.js";

for (const point of ["summary", "replacement"] as const) {
  for (const cancelled of [false, true]) {
  test(`manual ${point} unknown preserves the original error without a terminal (cancelled=${cancelled})`, async t => {
    const failure = new CommitResultUnknownError({ receiptId: "original-receipt", operationId: "original-operation",
      owner: "transcript", confirmation: "unknown", entries: [] });
    const originalReceipt = failure.receipt;
    const receiptSnapshot = structuredClone(originalReceipt);
    const writer = new InMemoryTranscriptWriter();
    const cancellation = new AbortController();
    let replacements = 0;
    const recordReplacement = writer.recordCompactionReplacement.bind(writer);
    writer.recordCompactionReplacement = async (...args) => {
      replacements++;
      await recordReplacement(...args);
      if (cancelled) cancellation.abort(new Error("cancel races original unknown"));
      throw failure;
    };
    const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };
    const compacted: AutoCompactResult = { type: "compacted", tier: "full", messages: [summary],
      snapshot: new TokenBudgetManager().snapshotFromTokens(10, 2000),
      result: { compactionId: "compact", trigger: "manual", preTokens: 100, messagesSummarized: 1,
        summaryMessage: summary, boundaryMarker: summary, messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } };
    const context: AgentContextRuntime = {
      prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      tryAutoCompact: async () => {
        if (point === "summary") {
          if (cancelled) cancellation.abort(new Error("cancel races original unknown"));
          throw failure;
        }
        return compacted;
      },
    };
    const recorder = new AgentSessionEventRecorder(writer);
    const failDeferred = t.mock.method(recorder, "failDeferredCompaction");
    const terminal = t.mock.method(recorder, "completeTurn");
    const controller = new ManualCompactionController({ sessionId: "manual-unknown", context,
      recorder, transcript: writer,
      messages: () => [{ role: "user", content: [{ type: "text", text: "original" }] }],
    });
    await assert.rejects(controller.compact({ turnId: point, abortSignal: cancellation.signal }), error => error === failure);
    assert.equal(failure.receipt, originalReceipt);
    assert.deepEqual(failure.receipt, receiptSnapshot);
    assert.equal(failDeferred.mock.callCount(), 0);
    assert.equal(terminal.mock.callCount(), 0);
    assert.equal(writer.entries.filter(entry => entry.type === "turn_result").length, 0);
    assert.equal(writer.entries.filter(entry => entry.type === "compaction_started").length, 1);
    assert.equal(writer.entries.filter(entry => entry.type === "compaction_failed" || entry.type === "compaction_completed").length, 0);
    assert.equal(writer.entries.filter(entry => entry.type === "control_boundary").length, point === "replacement" ? 1 : 0);
    assert.equal(replacements, point === "replacement" ? 1 : 0);
    if (point === "replacement") {
      const boundary = writer.entries.find(entry => entry.type === "control_boundary")!;
      assert.deepEqual(readCompactSnapshot(boundary), [{ ...summary,
        metadata: { compactReplacement: true, compactSnapshotId: "compact" } }]);
    }
  });
  }
}
