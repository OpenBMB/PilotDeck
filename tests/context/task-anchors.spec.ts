import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AutoCompactionPolicy, CompactionEngine, DefaultContextRuntime, SnipEngine, TokenBudgetManager,
  buildPostCompactMessages,
} from "../../src/context/index.js";
import { truncateHeadPreservingCheckpoint } from "../../src/context/compaction/CompactionEngine.js";
import { MessageProjector } from "../../src/context/projection/MessageProjector.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../../src/model/index.js";

const summary = "## Objective\nProcess the supplied dataset.\n## Remaining\nVerify the result.";
const requirement = "Do not modify production.";
const huge: CanonicalMessage = {
  role: "user", metadata: { queueItemId: "original-request" },
  content: [{ type: "text", text: `${requirement}\n${"reference data ".repeat(8000)}` }],
};
const history: CanonicalMessage[] = [
  huge,
  { role: "assistant", content: [{ type: "tool_call", id: "read", name: "read_file", input: { path: "data" } }] },
  { role: "user", content: [{ type: "tool_result", toolCallId: "read", content: [{ type: "text", text: "data ready" }] }] },
];

for (const mode of ["valid", "invalid", "missing", "truncated", "not-durable", "incomplete", "oversized"] as const) {
  test(`huge request anchors: ${mode}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-anchors-"));
    try {
      const path = join(root, "transcript.jsonl");
      await writeFile(path, JSON.stringify({ type: "accepted_input", messages: [huge] }) + "\n");
      const original = structuredClone(history);
      const requests: CanonicalModelRequest[] = [];
      const budget = new TokenBudgetManager();
      const engine = new CompactionEngine({
        provider: "test", model_: "test", tokenBudget: budget, maxOutputTokens: 500,
        model: { async *stream(request) {
          requests.push(request);
          assert.deepEqual(request.messages.slice(0, -1), original);
          yield { type: "text_delta", text: summary + (mode === "missing" ? "" :
            `<task-anchors>${JSON.stringify([{
              sourceId: "source-1", objective: "Process dataset",
              hardConstraints: [mode === "invalid" ? "Invented authorization" : requirement],
              remaining: [mode === "oversized" ? "x".repeat(7000) : "Verify result"],
              complete: mode !== "incomplete",
            }])}</task-anchors>`) };
          yield { type: "message_end", finishReason: mode === "truncated" ? "length" : "stop" };
        } },
      });
      const result = await engine.run({
        trigger: "auto", messages: history, targetPostTokens: 3000,
        transcriptPath: mode === "not-durable" ? join(root, "absent") : path,
      });
      assert.equal(requests.length, 1);
      assert.deepEqual(history, original);
      if (mode === "valid") {
        const messages = buildPostCompactMessages(result);
        const anchor = messages.find(message => message.metadata?.taskAnchorSource);
        assert.ok(anchor);
        assert.equal(anchor.metadata?.synthetic, true);
        assert.equal(anchor.metadata?.queueItemId, "original-request");
        assert.equal(anchor.metadata?.taskAnchorSource?.line, 1);
        assert.match(JSON.stringify(anchor.content), /Do not modify production/);
        assert.ok((result.postTokens ?? Infinity) < 3000);
        assert.deepEqual(JSON.parse((await readFile(path, "utf8")).trim()).messages[0], huge);
        const snipped = new SnipEngine().snip(messages, { targetTotalTokens: 1 });
        assert.ok(snipped.messages.some(message => message.metadata?.taskAnchorSource));
        const limited = new MessageProjector().project({ messages, maxMessages: 3 });
        assert.ok(limited.messages.some(message => message.metadata?.taskAnchorSource));
        const emergency = truncateHeadPreservingCheckpoint(messages, 0.05);
        assert.ok(emergency.some(message => message.metadata?.taskAnchorSource));
        const again = await engine.run({ trigger: "auto", messages, targetPostTokens: 3000 });
        assert.ok(again.messagesToKeep.some(message => message.metadata?.taskAnchorSource));
      } else {
        assert.ok(result.messagesToKeep.includes(huge));
        assert.equal(result.messagesToKeep.some(message => message.metadata?.taskAnchorSource), false);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

test("ineffective compaction is deferred for small tool progress, never at emergency budget", async () => {
  const tokenBudget = new TokenBudgetManager();
  let calls = 0;
  const runtime = new DefaultContextRuntime({
    tokenBudget,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
    compactionEngine: new CompactionEngine({
      provider: "test", model_: "test",
      model: { async *stream() { calls++; yield { type: "text_delta", text: summary }; } },
    }),
  });
  const evaluate = async () => tokenBudget.snapshotFromTokens(8500, 10000);
  const first = await runtime.tryAutoCompact({ sessionId: "s", messages: history, budgetEvaluator: evaluate });
  const firstCalls = calls;
  assert.equal(first.type, "compacted");
  if (first.type !== "compacted") return;
  const progress: CanonicalMessage[] = [...first.messages.map(message => ({
    ...message, metadata: { ...message.metadata, compactReplacement: true, compactSnapshotId: "persisted" },
  })),
    { role: "assistant", content: [{ type: "text", text: "Still processing." }] }];
  const second = await runtime.tryAutoCompact({ sessionId: "s", messages: progress, budgetEvaluator: evaluate });
  assert.equal(second.type, "skipped");
  assert.equal(calls, firstCalls);
  await runtime.tryAutoCompact({
    sessionId: "s", messages: progress,
    budgetEvaluator: async () => tokenBudget.snapshotFromTokens(9200, 10000),
  });
  assert.ok(calls > firstCalls);
  const before = calls;
  await runtime.tryAutoCompact({
    sessionId: "s", messages: [...progress, { role: "user", content: [{ type: "text", text: "New requirement." }] }],
    budgetEvaluator: evaluate,
  });
  assert.ok(calls > before);
});
