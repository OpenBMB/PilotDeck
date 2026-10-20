import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentTurnInbox } from "../../../src/agent/session/AgentTurnInbox.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";

const turn = () => ({
  itemId: "item", turnId: "turn", input: { type: "text" as const, text: "original" }, submitOptions: {},
});

test("same admission is replayed once during a save and after claim/cold restore", async () => {
  const writer = new InMemoryTranscriptWriter();
  const save = writer.recordSessionEvent.bind(writer);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  writer.recordSessionEvent = async (...args) => { await gate; await save(...args); };
  const recorder = new AgentSessionEventRecorder(writer);
  const inbox = new AgentTurnInbox({ sessionId: "session", recorder });
  const candidate = turn();
  const first = inbox.enqueue(candidate);
  const replay = inbox.enqueue(turn());
  candidate.input.text = "mutated";
  await assert.rejects(inbox.enqueue({ ...turn(), input: { type: "text", text: "conflict" } }), /conflict/);
  await assert.rejects(inbox.enqueue({ ...turn(), itemId: "different" }), /turnId/);
  release();
  await Promise.all([first, replay]);
  assert.equal(writer.entries.length, 1);
  assert.equal(inbox.size, 1);
  assert.deepEqual(inbox.peek(), turn());
  await recorder.startTurn("session", "turn", "item");
  inbox.markStarted("item", "turn");
  await inbox.enqueue(turn());
  assert.equal(inbox.size, 0);
  const restored = new AgentTurnInbox({ sessionId: "session", recorder, restoredEntries: writer.entries });
  await restored.enqueue(turn());
  assert.equal(restored.size, 0);
  assert.equal(writer.entries.length, 2);
});

test("concurrent distinct admissions keep invocation FIFO and failed admission never becomes pending", async () => {
  const writer = new InMemoryTranscriptWriter();
  const inbox = new AgentTurnInbox({ sessionId: "session", recorder: new AgentSessionEventRecorder(writer) });
  await Promise.all([inbox.enqueue(turn()), inbox.enqueue({ ...turn(), itemId: "second", turnId: "second" })]);
  assert.deepEqual(inbox.snapshot().map(value => value.itemId), ["item", "second"]);
  const failingWriter = new InMemoryTranscriptWriter();
  failingWriter.recordSessionEvent = async () => { throw new Error("save unavailable"); };
  const failing = new AgentTurnInbox({ sessionId: "session", recorder: new AgentSessionEventRecorder(failingWriter) });
  await assert.rejects(failing.enqueue(turn()), /save unavailable/);
  await assert.rejects(failing.enqueue(turn()), /save unavailable/);
  assert.equal(failing.size, 0);
});

test("native inbox replay returns the original admission without appending or requeueing a discarded item", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-inbox-"));
  try {
    const path = join(directory, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const inbox = new AgentTurnInbox({ sessionId: "session", recorder: new AgentSessionEventRecorder(writer) });
    await inbox.enqueue(turn());
    await inbox.discard("item", "cancelled");
    await writer.close();
    const history = await readTranscript(path);
    assert.deepEqual(history.diagnostics, []);
    const reopened = new JsonlTranscriptWriter({ path });
    const restored = new AgentTurnInbox({ sessionId: "session", recorder: new AgentSessionEventRecorder(reopened), restoredEntries: history.entries });
    await restored.enqueue(turn());
    await assert.rejects(restored.enqueue({ ...turn(), submitOptions: { maxTurns: 2 } }), /conflict/);
    assert.equal(restored.size, 0);
    await reopened.close();
    assert.deepEqual((await readTranscript(path)).entries, history.entries);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
