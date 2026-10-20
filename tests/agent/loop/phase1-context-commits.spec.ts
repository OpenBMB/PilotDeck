import assert from "node:assert/strict";
import test from "node:test";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { bindLoopContext, commitContextCompaction, persistLoopMessage, appendLoopContext,
  persistProjectedLoopMessage, recoverCommittedProjection } from "../../../src/agent/runtime/context/loopContext.js";
import { commitTranscript, CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { classifyDurableMessageEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import { CommitLedger } from "../../../src/agent/loop/CommitLedger.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { JsonlSessionEventStore } from "../../../src/session/events/JsonlSessionEventStore.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";
import { ToolExecution } from "../../../src/agent/loop/tools/toolExecution.js";
import { applyToolResultMessages } from "../../../src/agent/loop/tools/applyToolResultMessages.js";
import type { PilotDeckToolResult, PilotDeckToolRuntimeContext } from "../../../src/tool/index.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";

const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] };
const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result", toolCallId: "call", content: [{ type: "text", text: "real success" }] }] };
const summary: CanonicalMessage = { role: "user", content: [{ type: "text", text: "summary" }] };

test("saved tool result recovery reuses the receipt and never compensates a successful result", async () => {
  const writer = new InMemoryTranscriptWriter();
  const ledger = new CommitLedger();
  let saves = 0;
  const input = ledger.wrap({ turn: { sessionId: "s", turnId: "t", messages: [] }, host: { persistence: {
    commitMessage: (message, operationId) => commitTranscript(writer, operationId, message, async () => {
      saves++;
      await writer.recordDurableMessage("s", "t", message);
    }, { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] }),
  } } });
  const store = new ContextStore([]);
  bindLoopContext(input, store);
  await persistLoopMessage(input, call);
  appendLoopContext(input, [], [call], "test-call");
  failNextApply(store);
  await assert.rejects(persistProjectedLoopMessage(input, [call], result, "test-result"), /apply failed/);
  assert.equal(saves, 2);
  assert.equal(ledger.canClose(), false);
  const recovered = recoverCommittedProjection(input);
  await ledger.close(input, recovered, () => new Date());
  assert.equal(saves, 2);
  assert.deepEqual(recovered, [call, result]);
  assert.equal(store.receipts().at(-1)?.commitReceiptId, writer.entries[1].runtimeCommit?.receiptId);
  assert.equal(store.receipts().at(-1)?.operationId, writer.entries[1].runtimeCommit?.operationId);
});

test("compaction saved before apply failure recovers the complete owner-confirmed replacement", async () => {
  const writer = new InMemoryTranscriptWriter();
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [summary] } };
  const store = new ContextStore([summary]);
  bindLoopContext(input, store);
  let saves = 0;
  failNextApply(store);
  await assert.rejects(commitContextCompaction(input, [summary], async (operationId, messages) => {
    return commitTranscript(writer, operationId, messages, async recovery => {
      const drafts = messages.map(message => ({ type: classifyDurableMessageEntry(message), message }));
      for (const draft of drafts.slice(recovery.nextEntryIndex)) {
        saves++;
        await writer.recordSessionEvent("s", "t", draft);
      }
    }, { sessionId: "s", turnId: "t", expectedEntries: messages.map(message => ({ type: classifyDurableMessageEntry(message), message })) });
  }, "test-compact"), /apply failed/);
  assert.deepEqual(recoverCommittedProjection(input), [summary]);
  assert.equal(saves, 1);
  assert.equal(store.receipts()[0].commitReceiptId, writer.entries[0].runtimeCommit?.receiptId);
  assert.equal(store.receipts()[0].operationId, writer.entries[0].runtimeCommit?.operationId);
});

for (const kind of ["message", "tool", "compaction"] as const) {
  test(`an uncertain ${kind} owner save fences subsequent writes and projection`, async () => {
    const writer = new InMemoryTranscriptWriter();
    let saves = 0;
    const save = (message: CanonicalMessage, operationId: string) => commitTranscript(writer, operationId, message, async () => {
      saves++;
      await writer.recordDurableMessage("s", "t", message);
      throw new Error("ack lost");
    }, { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] });
    const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: kind === "tool" ? [call] : [] },
      host: { persistence: { commitMessage: save } } };
    const store = new ContextStore(input.turn.messages);
    bindLoopContext(input, store);
    const operation = kind === "compaction" ? commitContextCompaction(input, [summary], (id, values) => save(values[0], id), "test")
      : kind === "tool" ? persistProjectedLoopMessage(input, [call], result, "test") : persistLoopMessage(input, summary);
    await assert.rejects(operation, CommitResultUnknownError);
    await assert.rejects(persistLoopMessage(input, summary), CommitResultUnknownError);
    assert.throws(() => appendLoopContext(input, [], [summary], "late"), CommitResultUnknownError);
    assert.equal(saves, 1);
    assert.equal(store.snapshot().revision, 0);
  });
}

test("a competing compaction cannot save against the reserved original revision", async () => {
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [summary] } };
  const store = new ContextStore([summary]);
  bindLoopContext(input, store);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const first = commitContextCompaction(input, [summary], async () => { await gate; }, "auto");
  let competingSaves = 0;
  await assert.rejects(commitContextCompaction(input, [summary], async () => { competingSaves++; }, "manual"), /reserved/);
  release();
  await first;
  assert.equal(competingSaves, 0);
  assert.equal(store.snapshot().revision, 1);
});

for (const stage of ["execute", "observer", "projection"] as const) {
  test(`A commit unknown at tool ${stage} cannot become an error result or compensation`, async () => {
    const failure = new CommitResultUnknownError({ receiptId: "original", operationId: "original-op", owner: "transcript", confirmation: "unknown", entries: [] });
    let executions = 0;
    let requests = 0;
    const saved: CanonicalMessage[] = [];
    const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
      ports: { model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
        async *stream() { requests++; yield { type: "tool_call_end", toolCall: { id: "call", name: "tool", input: {} } }; yield { type: "message_end", finishReason: "tool_call" }; } },
        toolExecution: { list: () => [], executeAll: async () => {
          executions++;
          if (stage === "execute") throw failure;
          return [{ type: "success", toolCallId: "call", toolName: "tool", content: [], startedAt: "now", completedAt: "now" }];
        } } },
      toolResultObserver: stage === "observer" ? { onToolResults: async () => { throw failure; } } : undefined,
      context: stage === "projection" ? {
        prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
        applyToolResults: async () => { throw failure; },
      } : undefined,
    }));
    await assert.rejects(async () => {
      for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] },
        host: { persistence: { onDurableMessage: message => { saved.push(structuredClone(message)); } } } })) { /* drain */ }
    }, error => error === failure);
    assert.equal(executions, 1);
    assert.equal(requests, 1);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].content[0].type, "tool_call");
  });
}

for (const stage of ["pre_route", "routed"] as const) {
  test(`unknown compaction owner result at ${stage} stops before stream`, async () => {
    const failure = new CommitResultUnknownError({ receiptId: "compact", operationId: "compact-op", owner: "transcript", confirmation: "unknown", entries: [] });
    let streams = 0;
    const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
      maxContextTokens: 2000, agentLoop: { preset: "legacy" },
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
      ports: {
        model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m", maxContextTokens: 1000 }),
          async *stream() { streams++; } },
        metadata: { getModelMaxContextTokens: () => 2000 },
        toolExecution: { list: () => [], executeAll: async () => [] },
      },
      context: {
        prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
        tryAutoCompact: async input => {
          if (input.budgetStage === stage) throw failure;
          return { type: "skipped", snapshot: new TokenBudgetManager().snapshotFromTokens(1, 2000) };
        },
      },
    }));
    await assert.rejects(async () => {
      for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] } })) { /* drain */ }
    }, error => error === failure);
    assert.equal(streams, 0);
  });
}

test("consumer closure still exposes the original late A unknown tool execution", async () => {
  const failure = new CommitResultUnknownError({ receiptId: "late", operationId: "late-op", owner: "transcript", confirmation: "unknown", entries: [] });
  let rejectExecution!: (error: unknown) => void;
  const pending = new Promise<PilotDeckToolResult[]>((_resolve, reject) => { rejectExecution = reject; });
  let emitted = false;
  let completed = 0;
  const tools = new ToolExecution({ executeAll: () => pending }, () => new Date(), { drain: () => {
    if (emitted) return [];
    emitted = true;
    return [{ type: "tool_progress", sessionId: "s", turnId: "t", toolCallId: "call", toolName: "tool", message: "running", createdAt: "now" }];
  } });
  const iterator = tools.executeToolsWithEventPump([{ id: "call", name: "tool", input: {} }], {} as PilotDeckToolRuntimeContext,
    { sessionId: "s", turnId: "t", runId: "r" }, () => { completed++; });
  assert.equal((await iterator.next()).done, false);
  let settled = false;
  const closing = assert.rejects(iterator.return([]), error => error === failure).then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  rejectExecution(failure);
  await closing;
  assert.equal(completed, 0);
});

test("real JSONL partial raw results recover their suffix before B projection without tool replay", async () => {
  const directory = await mkdtemp(join(tmpdir(), "b-phase1-results-"));
  let activeWriter: JsonlTranscriptWriter | undefined;
  try {
    const path = join(directory, "session.jsonl");
    const writer = activeWriter = new JsonlTranscriptWriter({ path });
    const recorder = new AgentSessionEventRecorder(writer);
    await recorder.startTurn("s", "t");
    await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
    const calls = ["a", "b"].map(id => ({ id, name: "tool", input: {} }));
    await recorder.recordToolCalls("s", "t", calls);
    const results: PilotDeckToolResult[] = calls.map(({ id }) => ({ type: "success", toolCallId: id,
      toolName: "tool", content: [{ type: "text", text: id }], startedAt: "now", completedAt: "now" }));
    const append = writer.recordSessionEvent.bind(writer);
    writer.recordSessionEvent = async (sessionId, turnId, draft) => {
      if (draft.type === "tool_result" && draft.result.toolCallId === "b") throw new Error("partial batch");
      await append(sessionId, turnId, draft);
    };
    let executions = 0;
    const tools = new ToolExecution({ executeAll: async () => { executions++; return results; } }, () => new Date(), undefined,
      { onToolResults: input => recorder.recordToolResults(input.sessionId, input.turnId, input.results) });
    await assert.rejects(async () => {
      for await (const _event of tools.executeToolsWithEventPump(calls, {} as PilotDeckToolRuntimeContext,
        { sessionId: "s", turnId: "t", runId: "r" })) { /* drain */ }
    }, CommitResultUnknownError);
    await writer.close();
    const history = await readTranscript(path);
    assert.deepEqual(history.diagnostics, []);
    const events = new JsonlSessionEventStore({ path });
    events.restore(history.entries);
    const reopened = activeWriter = new JsonlTranscriptWriter({ path, eventStore: events });
    const restored = new AgentSessionEventRecorder(reopened, { restoredEntries: history.entries });
    await restored.recordToolResults("s", "t", results);
    const callMessage: CanonicalMessage = { role: "assistant", content: calls.map(value => ({ type: "tool_call", ...value })) };
    const ledger = new CommitLedger();
    const input = ledger.wrap({ turn: { sessionId: "s", turnId: "t", messages: [callMessage] }, host: { persistence: {
      commitMessage: (message, operationId) => commitTranscript(reopened, operationId, message,
        async () => { await reopened.recordDurableMessage("s", "t", message); },
        { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] }),
    } } });
    const context = new ContextStore([callMessage]);
    bindLoopContext(input, context);
    for await (const _event of applyToolResultMessages(input, [callMessage], results, undefined)) { /* drain */ }
    await ledger.close(input, context.messages(), () => new Date());
    await reopened.close();
    const final = await readTranscript(path);
    assert.deepEqual(final.diagnostics, []);
    assert.equal(executions, 1);
    assert.deepEqual(final.entries.filter(entry => entry.type === "tool_result").map(entry => entry.result.toolCallId), ["a", "b"]);
    assert.equal(final.entries.filter(entry => entry.type === "step_completed").length, 1);
    assert.deepEqual(context.messages()[1].content.map(block => block.type === "tool_result" ? block.toolCallId : "invalid"), ["a", "b"]);
  } finally {
    await activeWriter?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

function failNextApply(store: ContextStore) {
  const apply = store.apply.bind(store);
  let failed = false;
  store.apply = (...args) => { if (!failed) { failed = true; throw new Error("apply failed"); } return apply(...args); };
}
