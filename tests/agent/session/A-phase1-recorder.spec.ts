import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { JsonlSessionEventStore } from "../../../src/session/events/JsonlSessionEventStore.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";

function result(toolCallId: string): PilotDeckToolResult {
  return { type: "success", toolCallId, toolName: "lookup", content: [{ type: "text", text: toolCallId }], startedAt: "now", completedAt: "now" };
}

test("cold recorder verifies the original full batch and appends only the unpersisted suffix", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-recorder-"));
  try {
    const path = join(directory, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const recorder = new AgentSessionEventRecorder(writer);
    await recorder.startTurn("s", "t");
    await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
    await recorder.recordToolCalls("s", "t", [{ id: "a", name: "lookup", input: {} }, { id: "b", name: "lookup", input: {} }]);
    const save = writer.recordSessionEvent.bind(writer);
    writer.recordSessionEvent = async (sessionId, turnId, event) => {
      if (event.type === "tool_result" && event.result.toolCallId === "b") throw new Error("before second save");
      await save(sessionId, turnId, event);
    };
    await assert.rejects(recorder.recordToolResults("s", "t", [result("a"), result("b")]), /before second save/);
    await writer.close();
    const history = await readTranscript(path);
    assert.deepEqual(history.diagnostics, []);
    const store = new JsonlSessionEventStore({ path });
    store.restore(history.entries);
    const reopened = new JsonlTranscriptWriter({ path, eventStore: store });
    const restored = new AgentSessionEventRecorder(reopened, { restoredEntries: history.entries });
    assert.equal(restored.currentStep("t"), 1);
    assert.equal(restored.peekAdmissionStep("t"), 2);
    await restored.recordToolResults("s", "t", [result("a"), result("b")]);
    await reopened.close();
    const final = await readTranscript(path);
    assert.deepEqual(final.entries.filter(entry => entry.type === "tool_result").map(entry => entry.result.toolCallId), ["a", "b"]);
    assert.equal(final.entries.at(-1)?.type, "step_completed");
    const closed = new AgentSessionEventRecorder(reopened, { restoredEntries: final.entries });
    assert.throws(() => closed.currentStep("t"), /no open step/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the recorder deduplicates the same batch and rejects conflicting results", async () => {
  const writer = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  await recorder.startTurn("s", "t");
  await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
  await recorder.recordToolCalls("s", "t", [{ id: "a", name: "lookup", input: {} }]);
  await Promise.all([
    recorder.recordToolResults("s", "t", [result("a")]),
    recorder.recordToolResults("s", "t", [result("a")]),
  ]);
  const count = writer.entries.length;
  await recorder.recordToolResults("s", "t", [result("a")]);
  await assert.rejects(recorder.recordToolResults("s", "t", [{ ...result("a"), content: [] }]), /conflict/);
  assert.equal(writer.entries.length, count);
  assert.equal(writer.entries.filter(entry => entry.type === "tool_result").length, 1);
  assert.equal(writer.entries.filter(entry => entry.type === "step_completed").length, 1);
});

test("post-save acknowledgement loss confirms the full recorder batch live and after reopen", async () => {
  for (const cold of [false, true]) {
    const directory = await mkdtemp(join(tmpdir(), "a-phase1-recorder-ack-"));
    try {
      const path = join(directory, "session.jsonl");
      const writer = new JsonlTranscriptWriter({ path });
      const recorder = new AgentSessionEventRecorder(writer);
      await recorder.startTurn("s", "t");
      await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
      await recorder.recordToolCalls("s", "t", [{ id: "a", name: "lookup", input: {} }]);
      const save = writer.recordSessionEvent.bind(writer);
      writer.recordSessionEvent = async (sessionId, turnId, event) => {
        await save(sessionId, turnId, event);
        if (event.type === "step_completed") throw new Error("final ack lost");
      };
      await assert.rejects(recorder.recordToolResults("s", "t", [result("a")]), /final ack lost/);
      const history = await readTranscript(path);
      assert.deepEqual(history.diagnostics, []);
      let owner = writer;
      let recording = recorder;
      if (cold) {
        await writer.close();
        const store = new JsonlSessionEventStore({ path });
        store.restore(history.entries);
        owner = new JsonlTranscriptWriter({ path, eventStore: store });
        recording = new AgentSessionEventRecorder(owner, { restoredEntries: history.entries });
      }
      owner.recordSessionEvent = async () => { throw new Error("must not append again"); };
      await recording.recordToolResults("s", "t", [result("a")]);
      assert.throws(() => recording.currentStep("t"), /no open step/);
      await owner.close();
      const final = await readTranscript(path);
      assert.deepEqual(final.entries, history.entries);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

test("recovery does not reopen a completed step or completed turn", async () => {
  const writer = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  await recorder.startTurn("s", "t");
  await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
  await recorder.recordToolResults("s", "t", []);
  const restoredStep = new AgentSessionEventRecorder(writer, { restoredEntries: writer.entries });
  assert.throws(() => restoredStep.currentStep("t"), /no open step/);
  assert.equal(restoredStep.peekAdmissionStep("t"), 2);
  await restoredStep.completeTurn({
    type: "success", sessionId: "s", turnId: "t", stopReason: "completed", turns: 1,
    permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now",
  });
  const restoredTurn = new AgentSessionEventRecorder(writer, { restoredEntries: writer.entries });
  assert.throws(() => restoredTurn.peekAdmissionStep("t"), /has not started/);
  const count = writer.entries.length;
  await restoredTurn.completeTurn({
    type: "success", sessionId: "s", turnId: "t", stopReason: "completed", turns: 1,
    permissionDenials: [], usage: {}, startedAt: "now", completedAt: "now",
  });
  assert.equal(writer.entries.length, count);
});
