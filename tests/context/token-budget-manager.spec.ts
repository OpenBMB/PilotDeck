import test from "node:test";
import assert from "node:assert/strict";

import { TokenBudgetManager } from "../../src/context/budget/TokenBudgetManager.js";
import { AutoCompactionPolicy } from "../../src/context/compaction/AutoCompactionPolicy.js";

test("automatic compaction starts at 75% of the effective input window", () => {
  const manager = new TokenBudgetManager();
  const policy = new AutoCompactionPolicy({ tokenBudget: manager });
  for (const [tokens, decision, state] of [
    [5999, "skip", "ok"],
    [6000, "trigger", "warning"],
    [7200, "trigger", "blocking"],
  ] as const) {
    const snapshot = manager.snapshotFromTokens(tokens, 10000, { reservedOutputTokens: 2000 });
    assert.equal(policy.evaluateSnapshot(snapshot).type, decision);
    assert.equal(snapshot.state, state);
  }
});

test("budget snapshot uses the raw resolved token count for its ratio", () => {
  const manager = new TokenBudgetManager({ warningRatio: 0.8, blockingRatio: 0.95 });

  const snapshot = manager.snapshotFromTokens(140, 160);

  assert.equal(snapshot.tokens, 140);
  assert.equal(snapshot.totalContextTokens, 160);
  assert.equal(snapshot.effectiveContextTokens, 160);
  assert.equal(snapshot.ratio, 0.875);
  assert.equal(snapshot.state, "warning");
});

test("budget snapshot keeps raw context window separate from explicit output reserve", () => {
  const manager = new TokenBudgetManager();

  const snapshot = manager.snapshotFromTokens(100, 160, { reservedOutputTokens: 40 });

  assert.equal(snapshot.totalContextTokens, 160);
  assert.equal(snapshot.effectiveContextTokens, 120);
  assert.equal(snapshot.maxContextTokens, 120);
  assert.equal(snapshot.reservedOutputTokens, 40);
});

test("thinking budget counts native reasoning content when replayed", () => {
  const manager = new TokenBudgetManager();

  const legacy = manager.estimateBlockTokens({ type: "thinking", text: "short thought" });
  const replayed = manager.estimateBlockTokens({
    type: "thinking",
    text: "short thought",
    reasoningContent: "native reasoning ".repeat(200),
  });

  assert.ok(replayed > legacy);
});
