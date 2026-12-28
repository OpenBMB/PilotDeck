import test from "node:test";
import assert from "node:assert/strict";
import type { CanonicalMessage } from "../../src/model/index.js";
import { CompactionEngine, trimEmergencyHistory } from "../../src/context/compaction/CompactionEngine.js";
import { TokenBudgetManager } from "../../src/context/budget/TokenBudgetManager.js";
import { projectCompletedWrites } from "../../src/context/projection/projectCompletedWrites.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";

const budget = new TokenBudgetManager();
const tokens = (messages: CanonicalMessage[]) => budget.estimateMessagesTokens(messages);
const user: CanonicalMessage = { role: "user", content: [{ type: "text", text: "Keep the task" }] };
const reply = (size: number): CanonicalMessage =>
  ({ role: "assistant", content: [{ type: "text", text: " code".repeat(size) }] });

test("emergency tail follows the explicit percentage even with a 60% post target", async () => {
  const messages = [user, ...Array.from({ length: 80 }, () => reply(600))];
  const engine = new CompactionEngine({
    provider: "local", model_: "test", model: { async *stream() {
      yield { type: "text_delta", text: "## Objective\nKeep task" };
    } },
  });
  const input = { messages, trigger: "reactive" as const, effectiveContextTokens: 60000,
    targetPostTokens: 36000, protectedToolNames: null, maxOutputTokens: 4096 };
  const emergency = await engine.run({ ...input, keepTailRatio: 0.05 });
  const normal = await engine.run({ ...input, trigger: "auto" });
  assert.ok(emergency.summaryGenerated);
  assert.equal(emergency.targetPostTokens, 36000);
  assert.ok(emergency.messagesToKeep.includes(user));
  const tail = emergency.messagesToKeep.filter(message => message !== user);
  assert.ok(tail.length > 0);
  assert.ok(tokens(tail) <= Math.floor(tokens(messages) * 0.05));
  assert.ok(tokens(normal.messagesToKeep) > tokens(messages) * 0.5);
});

test("token trim releases large late groups and keeps the request, anchors and last tool pair", () => {
  const anchor = { ...reply(2), metadata: { taskAnchorSource: { path: "history", line: 1, messageIndex: 0 } } };
  const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "c", name: "bash", input: {} }] };
  const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result", toolCallId: "c", content: [{ type: "text", text: "ok" }] }] };
  for (const atEnd of [true, false]) {
    const body = [...Array.from({ length: 95 }, () => reply(2)), reply(11000)];
    const messages = [user, anchor, ...(atEnd ? body : body.reverse()), call, result];
    const trimmed = trimEmergencyHistory(messages, 9000, tokens);
    assert.ok(tokens(messages) - tokens(trimmed) >= 9000);
    assert.ok(trimmed.includes(user) && trimmed.includes(anchor));
    assert.deepEqual(trimmed.slice(-2), [call, result]);
  }
});

test("only successful writes are projected, preserving paths, diagnostics and untouched originals", () => {
  const messages: CanonicalMessage[] = [];
  for (const id of ["saved", "alias", "failed", "other", "pending"]) {
    messages.push({ role: "assistant", content: [{ type: "tool_call", id,
      name: id === "other" ? "external" : id === "alias" ? "Write" : "write_file",
      input: { file_path: "app.js", content: id + "-source" }, raw: { body: id + "-source" } }] });
    if (id !== "pending") messages.push({ role: "user", content: [{
      type: "tool_result", toolCallId: id, isError: id === "failed", raw: { data: id + "-source" },
      content: [{ type: "text", text: "Syntax diagnostics" }],
    }] });
  }
  const original = structuredClone(messages);
  const projected = projectCompletedWrites(messages);
  const serialized = JSON.stringify(projected);
  assert.doesNotMatch(serialized, /saved-source|alias-source/);
  for (const value of ["app.js", "Syntax diagnostics", "failed-source", "other-source", "pending-source"]) {
    assert.ok(serialized.includes(value));
  }
  assert.deepEqual(messages, original);
  assert.deepEqual(projectCompletedWrites(projected), projected);
});

test("manual compaction can recover during cooldown while automatic attempts report the skip", async () => {
  const events: AgentEvent[] = [];
  let calls = 0;
  const engine = new CompactionEngine({
    provider: "local", model_: "test", eventEmitter: event => { events.push(event); },
    model: { async *stream() {
      if (++calls > 1) yield { type: "text_delta", text: "## Objective\nContinue" };
      yield { type: "message_end", finishReason: "stop" };
    } },
  });
  const messages = [user, reply(500)];
  await engine.run({ trigger: "auto", messages });
  await engine.run({ trigger: "reactive", messages });
  const manual = await engine.run({ trigger: "manual", messages });
  assert.equal(calls, 2);
  assert.ok(manual.summaryGenerated);
  const completed = events.filter(event => event.type === "compact_completed");
  assert.deepEqual(completed.map(e => e.failureReason), ["empty", "cooldown", undefined]);
  assert.ok((completed[1]?.cooldownSeconds ?? 0) > 0);
});

test("manual compaction leaves original messages and budget intact when the summary grows", async () => {
  const { DefaultContextRuntime, AutoCompactionPolicy } = await import("../../src/context/index.js");
  const runtime = new DefaultContextRuntime({
    tokenBudget: budget, maxContextTokens: 100000,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget: budget }),
    compactionEngine: new CompactionEngine({
      provider: "local", model_: "test",
      model: { async *stream() { yield { type: "text_delta", text: "large summary ".repeat(300) }; } },
    }),
  });
  const messages = [user, reply(10)];
  const original = structuredClone(messages);
  const result = await runtime.tryAutoCompact({ manual: true, messages });
  assert.equal(result.type, "skipped");
  assert.equal(result.snapshot.tokens, tokens(messages));
  assert.deepEqual(messages, original);
});

test("manual compaction preserves the final answer without adding an automatic continuation", async () => {
  const { DefaultContextRuntime, AutoCompactionPolicy, SnipEngine } = await import("../../src/context/index.js");
  const runtime = new DefaultContextRuntime({
    tokenBudget: budget, maxContextTokens: 100000,
    autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget: budget }),
    snipEngine: new SnipEngine(),
    compactionEngine: new CompactionEngine({
      provider: "local", model_: "test",
      model: { async *stream() { yield { type: "text_delta", text: "## Objective\nDone" }; } },
    }),
  });
  const final = reply(500);
  const messages = [user, ...Array.from({ length: 15 }, () => reply(500)), final];
  const result = await runtime.tryAutoCompact({
    manual: true, messages, budgetEvaluator: async candidate => budget.snapshotFromTokens(tokens(candidate) + 15000, 100000),
  });
  assert.equal(result.type, "compacted");
  assert.ok(result.result?.summaryGenerated);
  assert.equal(result.messages.at(-1), final);
});
