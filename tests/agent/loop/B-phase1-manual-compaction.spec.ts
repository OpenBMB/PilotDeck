import assert from "node:assert/strict";
import test from "node:test";

import { TokenBudgetManager, createCompactionOrchestrator, type CompactionPort } from "../../../src/context/index.js";
import type { CompactionResult } from "../../../src/context/compaction/CompactionEngine.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

const messages: CanonicalMessage[] = [
  { role: "user", content: [{ type: "text", text: "existing history" }] },
  { role: "assistant", content: [{ type: "text", text: "existing response" }] },
];

test("manual summary failure remains failed with the original summary error", async () => {
  const summaryError = "COMPACTION_EXECUTION_CONTEXT_REQUIRED";
  const summaryCalls: string[] = [];
  const orchestrator = createCompactionOrchestrator(fixturePort(() => {
    summaryCalls.push("manual");
    return failedSummary(summaryError);
  }), { maxContextTokens: 100 });

  await assert.rejects(
    orchestrator({
      sessionId: "session-manual-failure",
      turnId: "turn-manual-failure",
      trigger: "manual",
      manualForce: true,
      messages,
    }),
    error => error instanceof Error && error.message === summaryError,
  );
  assert.deepEqual(summaryCalls, ["manual"]);
});

test("manual compaction with no summary and no summary error remains skipped", async () => {
  const orchestrator = createCompactionOrchestrator(fixturePort(() => noSummary()), { maxContextTokens: 100 });

  const result = await orchestrator({
    sessionId: "session-manual-empty",
    turnId: "turn-manual-empty",
    trigger: "manual",
    manualForce: true,
    messages: [{ role: "user", content: [{ type: "text", text: "only current request" }] }],
  });

  assert.equal(result.type, "skipped");
});

test("automatic summary failure keeps the existing fallback-to-skipped behavior", async () => {
  const tokenBudget = new TokenBudgetManager();
  const orchestrator = createCompactionOrchestrator({
    ...fixturePort(() => failedSummary("automatic summary failed")),
    policy: { evaluateSnapshot: snapshot => ({ type: "trigger", snapshot, reason: "blocking_threshold" }) },
  }, { maxContextTokens: 100 });

  const result = await orchestrator({
    sessionId: "session-auto-failure",
    turnId: "turn-auto-failure",
    trigger: "auto",
    messages,
    budgetEvaluator: Object.assign(
      async () => tokenBudget.snapshotFromTokens(95, 100),
      { getLastObservation: () => undefined },
    ),
  });

  assert.equal(result.type, "skipped");
});

function fixturePort(run: () => CompactionResult): CompactionPort {
  const tokenBudget = new TokenBudgetManager();
  return {
    budget: {
      evaluate: () => tokenBudget.snapshotFromTokens(95, 100),
      estimateMessagesTokens: candidate => tokenBudget.estimateMessagesTokens(candidate),
    },
    summary: { run: async () => run() },
    buildPostCompactMessages: candidate => candidate.messagesToKeep,
    truncateHeadPreservingCheckpoint: candidate => candidate,
  };
}

function failedSummary(error: string): CompactionResult {
  return {
    compactionId: "failed-compaction",
    trigger: "manual",
    preTokens: 95,
    messagesSummarized: messages.length,
    messagesToKeep: messages,
    boundaryMarker: messages[0]!,
    attachments: [],
    hookResults: [],
    diagnostics: [],
    error,
  };
}

function noSummary(): CompactionResult {
  return {
    compactionId: "empty-compaction",
    trigger: "manual",
    preTokens: 10,
    messagesSummarized: 0,
    messagesToKeep: [{ role: "user", content: [{ type: "text", text: "only current request" }] }],
    boundaryMarker: { role: "user", content: [{ type: "text", text: "boundary" }] },
    attachments: [],
    hookResults: [],
    diagnostics: [],
  };
}
