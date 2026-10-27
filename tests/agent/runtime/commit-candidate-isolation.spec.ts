import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import {
  appendLoopContext,
  bindLoopContext,
  commitContextCompaction,
  persistLoopMessage,
  persistProjectedLoopMessage,
  recoverCommittedProjection,
} from "../../../src/agent/runtime/context/loopContext.js";
import { commitTranscript } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { TurnTimeline } from "../../../src/agent/stream/TurnTimeline.js";
import { withTurnTimeline } from "../../../src/agent/stream/withTurnTimeline.js";
import { CommitLedger } from "../../../src/agent/loop/CommitLedger.js";

const createMessage = (): CanonicalMessage => ({
  role: "user",
  content: [{ type: "text", text: "original" }],
});

test("a pending save isolates its candidate from caller mutation", async () => {
  const writer = new InMemoryTranscriptWriter();
  let releaseSave!: () => void;
  const blocked = new Promise<void>(resolve => { releaseSave = resolve; });
  let saves = 0;
  const input: AgentLoopInput = {
    turn: { sessionId: "s", turnId: "t", messages: [] },
    host: { persistence: { commitMessage: async (candidate, operationId) => {
      saves++;
      return commitTranscript(writer, operationId, candidate, async () => {
        await blocked;
        await writer.recordDurableMessage("s", "t", candidate);
      });
    } } },
  };
  const store = new ContextStore([]);
  bindLoopContext(input, store);
  const candidate = createMessage();
  const expected = structuredClone(candidate);
  const saving = persistLoopMessage(input, candidate);
  candidate.content = [{ type: "text", text: "mutated while saving" }];
  releaseSave();
  await saving;
  const entry = writer.entries[0];
  assert.ok("message" in entry);
  assert.deepEqual(entry.message, expected);
  assert.throws(() => appendLoopContext(input, [], [candidate], "test"), /differs/);
  assert.deepEqual(recoverCommittedProjection(input), [expected]);
  assert.equal(saves, 1);
  assert.equal(store.snapshot().revision, 1);
});

test("legacy inputs without a ContextStore consume each pending receipt", async () => {
  const writer = new InMemoryTranscriptWriter();
  const input: AgentLoopInput = {
    turn: { sessionId: "s", turnId: "t", messages: [] },
    host: { persistence: { onDurableMessage: message => writer.recordDurableMessage("s", "t", message) } },
  };
  const first = createMessage();
  await persistLoopMessage(input, first);
  const messages = appendLoopContext(input, [], [first], "legacy");
  const second = createMessage();
  await persistLoopMessage(input, second);
  assert.deepEqual(appendLoopContext(input, messages, [second], "legacy"), [first, second]);
  assert.equal(writer.entries.length, 2);
});

test("an unknown save confirmation never authorizes a Context projection", async () => {
  let saves = 0;
  const input: AgentLoopInput = {
    turn: { sessionId: "s", turnId: "t", messages: [] },
    host: { persistence: { commitMessage: async (_message, operationId) => {
      saves++;
      return { receiptId: "unknown", operationId, owner: "test", confirmation: "unknown", entries: [] };
    } } },
  };
  const store = new ContextStore([]);
  bindLoopContext(input, store);
  await assert.rejects(persistLoopMessage(input, createMessage()), /unknown|unconfirmed/i);
  assert.equal(store.snapshot().revision, 0);
  assert.equal(saves, 1);
  assert.throws(() => appendLoopContext(input, [], [createMessage()], "late"), /unknown|unconfirmed/i);
});

test("a replacement tool projection retains the exact saved timeline and isolated base", async () => {
  const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] };
  const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result", toolCallId: "call", content: [] }] };
  const writer = new InMemoryTranscriptWriter();
  const input: AgentLoopInput = {
    turn: { sessionId: "s", turnId: "t", messages: [call] },
    host: withTurnTimeline({ persistence: {
      onDurableMessage: message => writer.recordDurableMessage("s", "t", message),
    } }, new TurnTimeline("t")),
  };
  const store = new ContextStore([call]);
  bindLoopContext(input, store);
  const base = [structuredClone(call)];
  const saving = persistProjectedLoopMessage(input, base, result, "test");
  base.length = 0;
  const messages = await saving;
  const entry = writer.entries[0];
  assert.equal(entry.type, "tool_result_message");
  if (entry.type !== "tool_result_message") assert.fail("expected original tool result message");
  assert.ok(entry.message.content[0].timeline);
  assert.deepEqual(messages[1], entry.message);
  assert.deepEqual(messages[0], call);
});

test("a durable result reference clears the pending ledger without compensation", async () => {
  const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] };
  const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result_reference", toolCallId: "call",
    path: "/tmp/result.txt", originalBytes: 100, preview: "preview", hasMore: true }] };
  const writer = new InMemoryTranscriptWriter();
  const ledger = new CommitLedger();
  const input = ledger.wrap({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { persistence: {
    onDurableMessage: message => writer.recordDurableMessage("s", "t", message),
  } } });
  await input.host!.persistence!.onDurableMessage!(call);
  await input.host!.persistence!.onDurableMessage!(result);
  assert.equal(ledger.canClose(), false);
  await ledger.close(input, [call, result], () => new Date());
  assert.equal(writer.entries.length, 2);
});

test("compaction saves and applies one isolated candidate including owner enrichment", async () => {
  const initial = createMessage();
  const summary = createMessage();
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [initial] } };
  const store = new ContextStore([initial]);
  bindLoopContext(input, store);
  let saved: CanonicalMessage[] = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const committing = commitContextCompaction(input, [summary], async (_operationId, candidate) => {
    await blocked;
    new TurnTimeline("t").message(candidate[0]);
    candidate[0].metadata = { purpose: "saved summary" };
    saved = structuredClone(candidate);
  }, "test");
  summary.content.length = 0;
  release();
  assert.deepEqual(await committing, saved);
  assert.equal(saved[0].content.length, 1);
  assert.equal(store.snapshot().revision, 1);
});
